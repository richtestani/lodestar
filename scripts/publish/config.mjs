// ============================================================
// publish/config.mjs — reading publish.config.js, the git state, and
// building the rsync command. Shared by scripts/publish.mjs (the
// command), scripts/publish-setup.mjs and the toolbox's Publish tool.
// ============================================================
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { spawnSync } from 'node:child_process'
import { loadEnv } from 'vite'

export const CONFIG_FILE = 'publish.config.js'
export const LOG_FILE = 'publish.log' // one JSON line per publish (ignored by git via *.log)

// Never touched by --delete: Let's Encrypt challenges, and the .htaccess
// that Apache/Bluehost sites copy into the web root by hand.
export const DEFAULT_EXCLUDE = ['.well-known/', '.htaccess']

const SAFE_HOST = /^(?:[\w.-]+@)?[\w.-]+$/ // ssh alias, host, or user@host
const SAFE_PATH = /^\/[\w.\/~+-]+$/
const SAFE_NAME = /^[a-z][\w-]*$/i

// The site's own address, from setup: VITE_SITE_URL in .env.production.
// '' when it's missing, not a full URL, or still example.com.
export function siteAddress(root) {
  const url = (loadEnv('production', root, 'VITE_').VITE_SITE_URL || '').trim().replace(/\/+$/, '')
  try {
    const u = new URL(url)
    return /^https?:$/.test(u.protocol) && !/(^|\.)example\.(com|org|net)$/i.test(u.hostname) ? url : ''
  } catch { return '' }
}

// -> { file, exists, targets: { name: target }, errors: [] }
export async function loadConfig(root) {
  const file = path.join(root, CONFIG_FILE)
  const out = { file, exists: fs.existsSync(file), targets: {}, errors: [] }
  if (!out.exists) return out
  let raw
  try {
    raw = (await import(pathToFileURL(file).href + `?t=${fs.statSync(file).mtimeMs}`)).default
  } catch (err) {
    out.errors.push(`${CONFIG_FILE} couldn't be read: ${err.message}`)
    return out
  }
  if (!raw || typeof raw !== 'object') { out.errors.push(`${CONFIG_FILE} should \`export default { production: { … } }\`.`); return out }
  for (const [name, t] of Object.entries(raw)) {
    const err = (m) => out.errors.push(`${name}: ${m}`)
    if (!SAFE_NAME.test(name)) { err('target names are letters, digits, - and _'); continue }
    if (!t || typeof t !== 'object') { err('should be an object with host and path'); continue }
    const host = String(t.host || '').trim()
    let dir = String(t.path || '').trim()
    if (!SAFE_HOST.test(host)) { err(`host "${host}" should be an ssh alias (djj-server) or user@host`); continue }
    if (!SAFE_PATH.test(dir) || dir.includes('..')) { err(`path "${dir}" should be an absolute folder path like /home/forge/example.com/public/`); continue }
    // --delete empties whatever this points at, so refuse shallow paths like / or /home/forge
    if (dir.split('/').filter(Boolean).length < 3) { err(`path "${dir}" is too close to the top of the server; point it at the site's own public folder`); continue }
    if (!dir.endsWith('/')) dir += '/'
    const port = t.port == null ? null : Number(t.port)
    if (port != null && !(Number.isInteger(port) && port > 0 && port < 65536)) { err('port should be a number'); continue }
    const exclude = [...DEFAULT_EXCLUDE, ...[].concat(t.exclude || []).map(String)]
    if (exclude.some((e) => !e || /[\n\r]/.test(e) || e.startsWith('-'))) { err('exclude entries should be plain paths'); continue }
    const mode = t.build || (name === 'staging' ? 'staging' : 'production')
    if (!['production', 'staging'].includes(mode)) { err('build should be "production" or "staging"'); continue }
    out.targets[name] = { name, host, path: dir, port, url: String(t.url || '').trim().replace(/\/+$/, '') || (name === 'production' ? siteAddress(root) : ''), exclude: [...new Set(exclude)], mode }
  }
  if (!Object.keys(out.targets).length && !out.errors.length) out.errors.push(`${CONFIG_FILE} has no targets.`)
  return out
}

export function configSource(targets) {
  const body = Object.values(targets).map((t) => {
    const lines = [
      `    host: ${JSON.stringify(t.host)},${t.hostNote ? ` // ${t.hostNote}` : ''}`,
      `    path: ${JSON.stringify(t.path)},`,
      t.url ? `    url: ${JSON.stringify(t.url)},` : null,
      t.port ? `    port: ${t.port},` : null,
      t.exclude?.length ? `    exclude: ${JSON.stringify(t.exclude)},` : null,
    ].filter(Boolean)
    return `  ${t.name}: {\n${lines.join('\n')}\n  },`
  })
  return `// Where \`npm run publish\` uploads the site (rsync over SSH).
// No passwords or keys here: access comes from your SSH key, so this file
// is safe to commit. Set up or change it with \`npm run publish:setup\`.
//
//   host     an alias from ~/.ssh/config, or user@host
//   path     the site's web root on the server (gets an exact copy of public/)
//   url      optional, the live address, checked after each publish
//            (production uses VITE_SITE_URL in .env.production without it)
//   port     optional, if SSH isn't on 22
//   exclude  optional, more server paths --delete must leave alone
//            (.well-known/ and .htaccess are always left alone)
//   build    optional, "production" or "staging" (defaults to the target name)
export default {
${body.join('\n')}
}
`
}

function git(root, args, { keepIndent = false } = {}) {
  const r = spawnSync('git', args, { cwd: root, encoding: 'utf8' })
  if (r.status !== 0) return null
  return keepIndent ? r.stdout.trimEnd() : r.stdout.trim()
}

// -> { repo, branch, commit, subject, dirty: [lines], upstream, ahead }
export function gitState(root) {
  if (git(root, ['rev-parse', '--is-inside-work-tree']) !== 'true') return { repo: false, dirty: [] }
  const upstream = git(root, ['rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{u}'])
  return {
    repo: true,
    branch: git(root, ['rev-parse', '--abbrev-ref', 'HEAD']),
    commit: git(root, ['rev-parse', '--short', 'HEAD']),
    subject: git(root, ['log', '-1', '--format=%s']),
    dirty: (git(root, ['status', '--porcelain'], { keepIndent: true }) || '').split('\n').filter(Boolean), // ' M file' keeps its column
    upstream,
    ahead: upstream ? Number(git(root, ['rev-list', '--count', '@{u}..HEAD']) || 0) : null,
  }
}

// ssh options as one string for rsync -e (values are validated above)
export function sshCommand(target, { batch = false } = {}) {
  return ['ssh', target.port ? `-p ${target.port}` : '', batch ? '-o BatchMode=yes -o ConnectTimeout=15' : ''].filter(Boolean).join(' ')
}

// works with GNU rsync, macOS's rsync 2.6.9 and openrsync
export function rsyncArgs(target, { dryRun = false, batch = false } = {}) {
  return [
    '-avz', '--delete',
    ...target.exclude.map((e) => `--exclude=${e}`),
    ...(dryRun ? ['--dry-run'] : []),
    '-e', sshCommand(target, { batch }),
    'public/', `${target.host}:${target.path}`,
  ]
}

function readLog(root) {
  const file = path.join(root, LOG_FILE)
  if (!fs.existsSync(file)) return []
  return fs.readFileSync(file, 'utf8').split('\n').flatMap((line) => {
    try { const e = JSON.parse(line); return e.target ? [{ status: 'published', ...e }] : [] } catch { return [] }
  })
}

// target -> the last successful publish (older entries have no status: they were all successes)
export function lastPublishes(root) {
  const out = {}
  for (const e of readLog(root)) if (e.status === 'published') out[e.target] = e
  return out
}

// target -> the last attempt, whatever happened (published, stopped or failed)
export function lastAttempts(root) {
  const out = {}
  for (const e of readLog(root)) out[e.target] = e
  return out
}
