#!/usr/bin/env node
// ============================================================
// scripts/publish.mjs — build the site and upload it.
//
//   npm run publish                    production (or the only target)
//   npm run publish -- staging         another target from publish.config.js
//   npm run publish -- --dry-run       build, then show what rsync would change
//
// Steps, stopping at the first problem:
//   1. publish.config.js says where (see `npm run publish:setup`)
//   2. git: no uncommitted changes; warns if commits aren't pushed
//   3. build (`npm run build`, or `build:staging` for a staging target)
//   4. launch check on the build (production only); failures stop it
//      unless you confirm, or pass --allow-failures
//   5. rsync public/ to the server over SSH, deleting files that aren't
//      in the build (except .well-known/, .htaccess and `exclude`)
//   6. a quick request to the live URL
//
// Other flags: --yes (don't ask; for scripts and the toolbox),
// --allow-failures, --skip-build (upload the existing public/).
// The toolbox's Publish tool (/__tools) runs this same script.
// ============================================================
import fs from 'node:fs'
import path from 'node:path'
import readline from 'node:readline/promises'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { loadConfig, gitState, rsyncArgs, CONFIG_FILE, LOG_FILE } from './publish/config.mjs'

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const args = process.argv.slice(2)
const flag = (f) => args.includes(f)
const DRY = flag('--dry-run'), YES = flag('--yes'), ALLOW = flag('--allow-failures'), SKIP_BUILD = flag('--skip-build')
const UI = process.env.LODESTAR_PUBLISH_UI === '1' // running inside the toolbox
const interactive = process.stdin.isTTY && !YES

const C = process.stdout.isTTY ? { dim: '\x1b[2m', b: '\x1b[1m', g: '\x1b[32m', y: '\x1b[33m', red: '\x1b[31m', r: '\x1b[0m' } : { dim: '', b: '', g: '', y: '', red: '', r: '' }
const log = (s = '') => process.stdout.write(s + '\n')
const step = (s) => log(`\n${C.b}▸ ${s}${C.r}`)
let current = null // the step we're on, for the log when a publish stops
let attempt = null // set once we know the target; stops and failures are logged too
const phase = (p) => { if (!['failed', 'done'].includes(p)) current = p; if (UI) log(`::phase::${p}`) }
const record = (entry) => fs.appendFileSync(path.join(ROOT, LOG_FILE), JSON.stringify({ ...attempt, ...entry, at: new Date().toISOString() }) + '\n')
const warn = (s) => log(`${C.y}! ${s}${C.r}`)
function stop(msg, code = 1) {
  log(`\n${C.red}✕ ${msg}${C.r}`)
  // checks that said no are "stopped"; a build or upload that broke is "failed"
  if (attempt) record({ status: ['build', 'upload'].includes(current) ? 'failed' : 'stopped', step: current, reason: msg.split('\n')[0] })
  phase('failed')
  process.exit(code)
}
async function confirm(q) {
  if (!interactive) return false
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout })
  const a = await rl.question(`${C.y}? ${q} (y/N) ${C.r}`)
  rl.close()
  return /^y(es)?$/i.test(a.trim())
}
const run = (cmd, argv, opts = {}) => new Promise((resolve) => {
  const child = spawn(cmd, argv, { cwd: ROOT, stdio: opts.capture ? ['ignore', 'pipe', 'inherit'] : 'inherit', shell: process.platform === 'win32' && cmd === 'npm' })
  let out = ''
  child.stdout?.on('data', (d) => { out += d })
  child.on('error', (err) => resolve({ code: 127, out, error: err }))
  child.on('close', (code) => resolve({ code, out }))
})

// ---- 1. where
const cfg = await loadConfig(ROOT)
if (!cfg.exists) stop(`No ${CONFIG_FILE} yet. Run \`npm run publish:setup\` to create it (see deploy/PUBLISHING.md).`)
if (cfg.errors.length) stop(`${CONFIG_FILE} has problems:\n  ${cfg.errors.join('\n  ')}`)
const names = Object.keys(cfg.targets)
const asked = args.find((a) => !a.startsWith('--'))
const name = asked || (cfg.targets.production ? 'production' : names.length === 1 ? names[0] : null)
if (!name) stop(`Say which target: ${names.join(', ')}  (npm run publish -- ${names[0]})`)
const target = cfg.targets[name]
if (!target) stop(`No "${name}" target in ${CONFIG_FILE}. It has: ${names.join(', ')}`)

log(`${C.b}✶ Lodestar publish${C.r} → ${C.b}${name}${C.r}${DRY ? ' (dry run)' : ''}  ${C.dim}${target.host}:${target.path}${C.r}`)

// ---- 2. git
phase('git')
step('Checking git')
const g = gitState(ROOT)
if (!DRY) attempt = { target: name, commit: g.commit, subject: g.subject, host: target.host, path: target.path }
if (!g.repo) stop('This folder isn\'t a git repository. Publish only deploys committed work.')
if (g.dirty.length) {
  const list = g.dirty.slice(0, 12).map((l) => '    ' + l).join('\n') + (g.dirty.length > 12 ? `\n    …and ${g.dirty.length - 12} more` : '')
  if (!DRY) stop(`Uncommitted changes. Commit (and push) before publishing:\n${list}`)
  warn(`Uncommitted changes (fine for a dry run):\n${list}`)
}
log(`  ${g.commit} ${C.dim}${g.subject} (${g.branch})${C.r}`)
const pushWarning = !g.upstream ? `Branch "${g.branch}" has no upstream on GitHub, so this commit isn't backed up there.`
  : g.ahead > 0 ? `${g.ahead} commit${g.ahead === 1 ? ' isn\'t' : 's aren\'t'} pushed to ${g.upstream} yet.` : null
if (pushWarning) {
  warn(pushWarning)
  if (!DRY && !YES && !(await confirm('Publish anyway?'))) stop(interactive ? 'Stopped. Push, then publish.' : `${pushWarning} Push first, or run with --yes.`)
} else log(`  ${C.g}✓${C.r} pushed to ${g.upstream}`)

// ---- 3. build
if (SKIP_BUILD) {
  if (!fs.existsSync(path.join(ROOT, 'public/index.html'))) stop('--skip-build, but there\'s no public/index.html. Build first.')
  step('Using the existing build in public/')
} else {
  phase('build')
  const script = target.mode === 'staging' ? 'build:staging' : 'build'
  step(`Building (npm run ${script})`)
  const b = await run('npm', ['run', script])
  if (b.code !== 0) stop(`The build failed (exit ${b.code}). Nothing was uploaded.`)
}

// never rsync --delete an empty or broken build over a live site
const files = fs.existsSync(path.join(ROOT, 'public')) ? fs.readdirSync(path.join(ROOT, 'public')) : []
if (!files.includes('index.html') || files.length < 3) stop('public/ doesn\'t look like a finished build (no index.html). Nothing was uploaded.')

// ---- 4. launch check (production builds only)
if (target.mode === 'production') {
  phase('check')
  step('Launch check')
  const lc = await run(process.execPath, ['scripts/launch-check.mjs', 'production', '--json'], { capture: true })
  let report = null
  try { report = JSON.parse(lc.out) } catch {}
  if (!report) warn('Couldn\'t read the launch check result; continuing.')
  else if (report.summary.fail) {
    const failing = report.rows.filter((r) => r.status === 'fail').map((r) => `    ✕ ${r.label}: ${r.detail}`).join('\n')
    warn(`${report.summary.fail} launch-check item${report.summary.fail === 1 ? '' : 's'} fail:\n${failing}`)
    if (DRY) log(`  ${C.dim}(a real publish would stop here unless you confirm)${C.r}`)
    else if (!ALLOW && !(await confirm('Publish anyway?'))) stop(interactive ? 'Stopped. Nothing was uploaded.' : 'Nothing was uploaded. Fix those items, or publish with --allow-failures.')
  } else log(`  ${C.g}✓${C.r} all clear (${report.summary.pass} passed)`)
}

// ---- 5. upload
// version.json tells the toolbox overview which commit the live site runs
if (!DRY) {
  let lodestar = null
  try { lodestar = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).lodestar || null } catch {}
  fs.writeFileSync(path.join(ROOT, 'public/version.json'), JSON.stringify({ commit: g.commit, published: new Date().toISOString(), target: name, lodestar }, null, 2) + '\n')
}
phase('upload')
step(`${DRY ? 'Dry run: what rsync would change' : 'Uploading'} → ${target.host}:${target.path}`)
log(`  ${C.dim}left alone on the server: ${target.exclude.join(', ')}${C.r}`)
const r = await run('rsync', rsyncArgs(target, { dryRun: DRY, batch: !process.stdin.isTTY }))
if (r.error?.code === 'ENOENT') stop('rsync isn\'t installed on this computer.')
if (r.code !== 0) {
  const hint = r.code === 255 ? '\n  Couldn\'t connect over SSH. Run `npm run publish:setup` to test the connection.' : ''
  stop(`rsync failed (exit ${r.code}).${hint}${DRY ? '' : ' The server may have only part of the new files; publish again once it\'s fixed.'}`)
}

// ---- 6. done
if (DRY) {
  phase('done')
  log(`\n${C.g}✓ Dry run finished.${C.r} Nothing was changed on the server. Run without --dry-run to publish.`)
  process.exit(0)
}
let live = ''
if (target.url) {
  try {
    const res = await fetch(target.url, { method: 'HEAD', redirect: 'follow', signal: AbortSignal.timeout(10000) })
    live = `${target.url} responded ${res.status}`
  } catch (err) { live = `couldn't reach ${target.url} (${err.cause?.code || err.message})` }
}
record({ status: 'published', live })
phase('done')
log(`\n${C.g}✓ Published ${g.commit} to ${name}.${C.r}${live ? ` ${C.dim}${live}${C.r}` : ''}`)
