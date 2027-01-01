// ============================================================
// Update a site to a newer LodeStar release.
//
//   npm run update                     in a site: update this site
//   npm run update -- ~/Sites/acme     in the LodeStar folder: update that site
//   npm run update -- --check          only show what would change
//
//   --yes            don't ask; keep the site's file wherever both changed
//   --to <tag>       a release other than the newest, e.g. v0.7.0
//   --from <commit>  what the site was made from, if it can't be worked out
//   --repo <path>    get LodeStar from here instead of GitHub (testing)
//
// Every LodeStar file is compared three ways: as it was in the version the
// site was made from, as it is in the site, and as it is in the release.
//   only LodeStar changed it  → replaced
//   only the site changed it  → kept
//   both, in different places → merged
//   both, on the same lines   → you choose; both copies go in lodestar-update/
// Files under YOURS are never read, changed or added to.
//
// The update is one git commit, made only after the site builds.
//
// It downloads LodeStar first, then hands over to the release's own copy of
// this script, so a site always gets the newest rules. That hand-over
// (site, --repo, --to, --handoff + the flags above) has to keep working.
// ============================================================
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { createInterface } from 'node:readline/promises'
import { fileURLToPath } from 'node:url'

const REPO = 'richtestani/lodestar'
const OLDEST = [0, 6, 0] // the first release that recorded its version in a site

// The site's own. Never touched.
const YOURS = [/^src\/config\//, /^src\/content\//, /^src\/assets\//, /^src\/themes\/(custom|overrides)\.css$/, /^\.env/, /^README\.md$/]
// Only in the template, or handled on their own below.
const SKIP = [/^setup\.mjs$/, /^templates\//, /^\.lodestar-template$/, /^package(-lock)?\.json$/]
const isCore = (f) => ![...YOURS, ...SKIP].some((r) => r.test(f))

const ASIDE = 'lodestar-update' // where both copies of a clash are kept

// ---- arguments
const VALUED = ['to', 'from', 'repo']
const opt = {}, rest = []
for (let i = 2, a = process.argv; i < a.length; i++) {
  const m = a[i].match(/^--([a-z]+)(?:=(.*))?$/)
  if (!m) rest.push(a[i])
  else if (VALUED.includes(m[1])) opt[m[1]] = m[2] ?? a[++i]
  else if (['yes', 'check', 'handoff'].includes(m[1])) opt[m[1]] = true
  else { console.error(`Unknown option ${a[i]}`); process.exit(1) }
}

const tty = process.stdout.isTTY && !process.env.NO_COLOR
const paint = (n) => (s) => (tty ? `\x1b[${n}m${s}\x1b[0m` : String(s))
const bold = paint(1), dim = paint(2), green = paint(32), yellow = paint(33), red = paint(31)
const log = (s = '') => console.log(s)

let tmp = null
const cleanup = () => { if (tmp) fs.rmSync(tmp, { recursive: true, force: true }); tmp = null }
process.on('exit', cleanup)
process.on('SIGINT', () => process.exit(130))
const stop = (msg) => { log(`\n${red('✕')} ${msg}\n`); process.exit(1) }

async function ask(question, fallback) {
  if (!process.stdin.isTTY) return fallback
  const rl = createInterface({ input: process.stdin, output: process.stdout })
  rl.on('SIGINT', () => process.exit(130))
  try { return (await rl.question(`${question} `)).trim().toLowerCase() || fallback } finally { rl.close() }
}

// ---- git
const ENV = { ...process.env, GIT_TERMINAL_PROMPT: '0', GIT_SSH_COMMAND: process.env.GIT_SSH_COMMAND || 'ssh -o BatchMode=yes -o ConnectTimeout=10' }
const git = (cwd, args, input) => spawnSync('git', args, { cwd, env: ENV, input, maxBuffer: 1 << 28 })
const text = (cwd, args) => { const r = git(cwd, args); return r.status === 0 ? r.stdout.toString().trim() : null }

// path → blob id, for every file in a commit
const tree = (repo, commit) => new Map((text(repo, ['ls-tree', '-r', commit]) || '').split('\n').filter(Boolean).map((l) => {
  const [meta, file] = l.split('\t')
  return [file, meta.split(' ')[2]]
}))

const semver = (v) => String(v || '').match(/^v?(\d+)\.(\d+)\.(\d+)$/)?.slice(1).map(Number) || null
const compare = (a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]

// ---- finding the site
function findSite() {
  const here = process.cwd()
  const given = rest[0] && path.resolve(rest[0].replace(/^~(?=$|\/)/, os.homedir()))
  const site = given || here
  if (!fs.existsSync(path.join(site, 'package.json'))) stop(`There's no site at ${site}.`)
  if (fs.existsSync(path.join(site, '.lodestar-template'))) {
    stop(given ? 'That folder is LodeStar itself, not a site made from it.'
      : 'This is LodeStar itself. Say which site to update:\n  npm run update -- ~/Sites/your-site')
  }
  return fs.realpathSync(site)
}

function checkGit(site) {
  const top = text(site, ['rev-parse', '--show-toplevel'])
  if (top == null || text(site, ['rev-parse', 'HEAD']) == null) {
    stop(`This site has no git history, so an update couldn't be undone. Save it once first:\n\n  cd "${site}"\n  git init\n  git add -A\n  git commit -m "Before LodeStar update"`)
  }
  if (fs.realpathSync(top) !== site) stop(`This site is inside a bigger git repo (${top}). It needs one of its own to be updated.`)
  if (text(site, ['status', '--porcelain']) !== '') {
    if (!opt.check) stop(`This site has work that isn't committed. Commit it first, so the update can be undone on its own:\n\n  cd "${site}"\n  git add -A\n  git commit -m "Before LodeStar update"`)
    log(yellow('! This site has uncommitted work. Commit it before updating for real.'))
  }
}

// ---- getting LodeStar
function download() {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lodestar-'))
  const dir = path.join(tmp, 'lodestar')
  const urls = opt.repo ? [path.resolve(opt.repo)] : [`https://github.com/${REPO}.git`, `git@github.com:${REPO}.git`]
  let first
  for (const url of urls) {
    const r = git(tmp, ['clone', '--quiet', url, dir])
    if (r.status === 0) return dir
    first ??= r.stderr?.toString().trim() || r.error?.message
  }
  stop(`Couldn't download LodeStar.\n  ${first}`)
}

function pickRelease(repo) {
  if (opt.to) {
    if (text(repo, ['rev-parse', '--verify', '--quiet', `${opt.to}^{commit}`]) == null) stop(`LodeStar has no release called ${opt.to}.`)
    return opt.to
  }
  const tags = (text(repo, ['tag', '--list', 'v*']) || '').split('\n').filter(semver)
  if (!tags.length) stop('LodeStar has no releases yet.')
  return tags.sort((a, b) => compare(semver(a), semver(b))).at(-1)
}

// ---- which commit the site was made from
// Recorded from 0.7.0 on ("lodestarCommit"). Before that only "0.6.0" was,
// even for sites made from newer, unreleased code. For those, use the commit
// whose files are most like the site's.
function findBase(repo, site, pkg) {
  const known = opt.from || pkg.lodestarCommit
  const commit = known && text(repo, ['rev-parse', '--verify', '--quiet', `${known}^{commit}`])
  if (commit) return { commit }
  if (opt.from) stop(`LodeStar has no commit ${opt.from}.`)

  const version = semver(pkg.lodestar)
  if (!version || compare(version, OLDEST) < 0) stop("This site doesn't say which LodeStar it was made from (0.6.0 and newer do), so it can't be updated.")
  const start = text(repo, ['rev-parse', `v${version.join('.')}^{commit}`])
  if (!start) stop(`LodeStar has no release v${version.join('.')}.`)
  const commits = [start, ...(text(repo, ['rev-list', '--reverse', `${start}..origin/HEAD`]) || '').split('\n').filter(Boolean)]
  const trees = commits.map((c) => tree(repo, c))
  const all = [...new Set(trees.flatMap((t) => [...t.keys()]))].filter(isCore).filter((f) => f !== 'index.html')
  const here = hashes(site, all)
  let best = null
  commits.forEach((c, i) => {
    const off = all.filter((f) => (trees[i].get(f) || null) !== here.get(f)).length
    if (!best || off < best.off) best = { commit: c, off }
  })
  return { ...best, guessed: true }
}

function hashes(site, files) {
  const there = files.filter((f) => fs.existsSync(path.join(site, f)))
  const r = git(site, ['hash-object', '--no-filters', '--stdin-paths'], there.join('\n') + '\n')
  const ids = there.length ? r.stdout.toString().trim().split('\n') : []
  return new Map(files.map((f) => [f, ids[there.indexOf(f)] || null]))
}

// ---- merging
function merge(ours, base, theirs) {
  if ([ours, base, theirs].some((b) => b.includes(0))) return null // not text
  const at = (n, b) => { const f = path.join(tmp, n); fs.writeFileSync(f, b); return f }
  const r = git(tmp, ['merge-file', '-p', at('ours', ours), at('base', base), at('theirs', theirs)])
  return r.status === 0 ? r.stdout : null
}

// Setup writes the site's own title and description into index.html. Put
// them in LodeStar's copies too, so they don't count as an edit.
function withSiteHead(html, siteHtml) {
  for (const re of [/<title>[\s\S]*?<\/title>/, /<meta name="description" content="[^"]*">/]) {
    const mine = siteHtml.match(re)
    if (mine) html = html.replace(re, () => mine[0])
  }
  return html
}

// scripts and packages: the same three-way rule, one entry at a time
function mergePackage(site, base, next, notes) {
  const out = structuredClone(site)
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
  for (const group of ['scripts', 'dependencies', 'devDependencies']) {
    const [s, b, n] = [site[group] || {}, base[group] || {}, next[group] || {}]
    const res = { ...s }
    for (const k of new Set([...Object.keys(b), ...Object.keys(n)])) {
      if (same(b[k], n[k]) || same(s[k], n[k])) continue
      if (!same(s[k], b[k])) { notes.push(`${group}: kept your "${k}" (${s[k] ?? 'removed'}). LodeStar now has ${n[k] ?? 'none'}`); continue }
      if (n[k] === undefined) { delete res[k]; notes.push(`${group}: "${k}" removed, LodeStar no longer uses it. Add it back if your own code does`) }
      else { res[k] = n[k]; notes.push(`${group}: "${k}" ${b[k] === undefined ? 'added' : `${b[k]} → ${n[k]}`}`) }
    }
    if (Object.keys(res).length || site[group]) out[group] = res
  }
  return out
}

// ---- working out the whole update, without writing anything
function plan(repo, site, from, to) {
  const B = tree(repo, from), T = tree(repo, to)
  const files = [...new Set([...B.keys(), ...T.keys()])].filter(isCore).sort()
  const H = hashes(site, files)
  const blob = (id) => git(repo, ['cat-file', 'blob', id]).stdout
  const p = { write: new Map(), remove: [], added: [], replaced: [], merged: [], kept: [], clashes: [], gone: [] }
  for (const f of files) {
    const b = B.get(f) || null, t = T.get(f) || null, mine = H.get(f)
    if (mine === t) continue
    if (b === t) {
      if (f === 'index.html' && mine) {
        const ours = fs.readFileSync(path.join(site, f), 'utf8')
        if (withSiteHead(blob(b).toString(), ours) === ours) continue // only setup's edits
      }
      (mine ? p.kept : p.gone).push(f); continue
    }
    if (mine === b) {
      if (!t) { p.remove.push(f); continue }
      p[b ? 'replaced' : 'added'].push(f); p.write.set(f, blob(t)); continue
    }
    if (!mine) { p.gone.push(f); continue } // you deleted it; leave it deleted
    if (!t) { p.kept.push(f); continue }
    const ours = fs.readFileSync(path.join(site, f))
    let base = b ? blob(b) : Buffer.alloc(0), theirs = blob(t)
    if (f === 'index.html') {
      base = Buffer.from(withSiteHead(base.toString(), ours.toString()))
      theirs = Buffer.from(withSiteHead(theirs.toString(), ours.toString()))
      if (base.equals(theirs)) continue
    }
    const both = b && merge(ours, base, theirs)
    if (both) { if (!both.equals(ours)) { p.merged.push(f); p.write.set(f, both) } }
    else p.clashes.push({ file: f, ours, theirs })
  }
  return p
}

const list = (title, files, max = 12) => {
  if (!files.length) return
  log(`\n  ${bold(title)} ${dim(`(${files.length})`)}`)
  for (const f of files.slice(0, max)) log(`    ${f}`)
  if (files.length > max) log(dim(`    … and ${files.length - max} more`))
}

// "### For existing sites" from every changelog entry newer than the site
function siteNotes(repo, from, to) {
  const read = (c) => git(repo, ['show', `${c}:CHANGELOG.md`]).stdout.toString()
  const split = (s) => s.split(/^## /m).slice(1)
  const old = new Set(split(read(from)).map((s) => s.match(/^\[([^\]]+)\]/)?.[1]).filter((v) => v && v !== 'Unreleased'))
  return split(read(to)).filter((s) => !old.has(s.match(/^\[([^\]]+)\]/)?.[1]))
    .map((s) => s.match(/^### For existing sites\n([\s\S]*?)(?=^### |$(?![\s\S]))/m)?.[1].trim()).filter(Boolean)
}

// ---- main
const site = opt.handoff ? rest[0] : findSite()
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm'
const run = (args) => spawnSync(npm, args, { cwd: site, stdio: 'inherit', shell: process.platform === 'win32' }).status === 0

if (!opt.handoff) {
  checkGit(site)
  log(dim('Getting LodeStar…'))
  const repo = download()
  const to = pickRelease(repo)
  if (git(repo, ['checkout', '--quiet', '--detach', to]).status !== 0) stop(`Couldn't open LodeStar ${to}.`)
  const theirs = path.join(repo, 'scripts/update.mjs')
  const script = fs.existsSync(theirs) ? theirs : fileURLToPath(import.meta.url)
  const pass = [site, '--handoff', `--repo=${repo}`, `--to=${to}`, ...(opt.from ? [`--from=${opt.from}`] : []), ...['yes', 'check'].filter((k) => opt[k]).map((k) => `--${k}`)]
  process.exit(spawnSync(process.execPath, [script, ...pass], { stdio: 'inherit' }).status ?? 1)
}

tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lodestar-merge-'))
const repo = opt.repo
const pkgFile = path.join(site, 'package.json')
const pkgText = fs.readFileSync(pkgFile, 'utf8')
const pkg = JSON.parse(pkgText)
const target = text(repo, ['rev-parse', `${opt.to}^{commit}`])
const nextPkg = JSON.parse(text(repo, ['show', `${target}:package.json`]))
const base = findBase(repo, site, pkg)
const basePkg = JSON.parse(text(repo, ['show', `${base.commit}:package.json`]))

log(`\n${bold('LodeStar update')}  ${path.basename(site)}: ${pkg.lodestar} → ${nextPkg.lodestar}`)
if (base.commit === target) { log(`${green('✓')} Already up to date.\n`); process.exit(0) }
if (git(repo, ['merge-base', '--is-ancestor', base.commit, target]).status !== 0) {
  log(`${green('✓')} Nothing to do: this site was made from newer code than ${opt.to}, the latest release.\n`); process.exit(0)
}
if (base.guessed) {
  log(dim(`  Made from ${base.commit.slice(0, 7)} "${text(repo, ['log', '-1', '--format=%s', base.commit])}", going by its files` +
    (base.off ? ` (${base.off} differ: your edits)` : '')))
}

const p = plan(repo, site, base.commit, target)
const pkgNotes = []
const newPkg = mergePackage(pkg, basePkg, nextPkg, pkgNotes)
newPkg.lodestar = nextPkg.lodestar
newPkg.lodestarCommit = target

list('New files', p.added)
list("Updated (you hadn't changed them)", p.replaced)
list('Removed from LodeStar', p.remove)
list('package.json', pkgNotes, 50)
list('You deleted these, they stay deleted', p.gone)
if (p.kept.length || p.merged.length || p.clashes.length) log(`\n  ${yellow('LodeStar files you have edited')}`)
list('Your edits stay, nothing new from LodeStar', p.kept, 50)
list("Your edits and LodeStar's fit together", p.merged, 50)
list('Both changed the same lines', p.clashes.map((c) => c.file), 50)
log(`\n  ${dim('Never touched: src/config, src/content, src/assets, custom.css, overrides.css, .env files, README.md, pro add-ons')}`)
const notes = siteNotes(repo, base.commit, target)
if (notes.length) log(`\n  ${bold('Good to know')}\n${notes.join('\n').replace(/^/gm, '    ')}`)

// Clashes from an earlier update nobody has settled. Those files still miss
// LodeStar's changes, and nothing else would say so.
const waiting = (fs.existsSync(path.join(site, ASIDE)) ? fs.readdirSync(path.join(site, ASIDE), { withFileTypes: true }) : []).filter((d) => d.isDirectory())
for (const d of waiting) {
  const dir = path.join(site, ASIDE, d.name, 'lodestar')
  const files = fs.existsSync(dir) ? fs.readdirSync(dir, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => path.relative(dir, path.join(f.parentPath, f.name))) : []
  list(yellow(`Still to settle from the ${d.name} update (delete ${ASIDE}/${d.name} when done)`), files, 50)
}

if (opt.check) { log(`\n${dim('Only a check: nothing was changed.')}\n`); process.exit(0) }
if (!opt.yes) {
  if (!process.stdin.isTTY) stop('Nothing was changed. Run it in a terminal to answer questions, or add --yes.')
  if (!/^y/.test(await ask(`\nUpdate ${path.basename(site)}? [y/N]`, 'n'))) { log('Nothing was changed.\n'); process.exit(0) }
}

// Clashes: decide them all before the first write
for (const c of p.clashes) {
  const a = opt.yes ? 'm' : await ask(`\n${yellow(c.file)}: you and LodeStar both changed the same lines.\n  [m] keep mine for now (default)   [l] use LodeStar's   Both copies are saved.`, 'm')
  c.use = a.startsWith('l') ? 'lodestar' : 'mine'
}

// ---- write
const put = (f, data) => { const to = path.join(site, f); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.writeFileSync(to, data) }
const fresh = [] // files that weren't there, for undoing
const write = (f, data) => { if (!fs.existsSync(path.join(site, f))) fresh.push(f); put(f, data) }
for (const [f, data] of p.write) write(f, data)
for (const f of p.remove) fs.rmSync(path.join(site, f))
for (const c of p.clashes) {
  const dir = `${ASIDE}/${nextPkg.lodestar}`
  write(`${dir}/mine/${c.file}`, c.ours)
  write(`${dir}/lodestar/${c.file}`, c.theirs)
  if (c.use === 'lodestar') put(c.file, c.theirs)
}
const indent = pkgText.match(/^[\t ]+(?=")/m)?.[0] || '  '
fs.writeFileSync(pkgFile, JSON.stringify(newPkg, null, indent) + '\n')

const undo = () => {
  git(site, ['reset', '--quiet', '--hard', 'HEAD'])
  for (const f of fresh) {
    fs.rmSync(path.join(site, f), { force: true })
    // and any folder that leaves empty
    for (let d = path.dirname(f); d !== '.'; d = path.dirname(d)) { try { fs.rmdirSync(path.join(site, d)) } catch { break } }
  }
}

// ---- install, build, commit
const hadLock = fs.existsSync(path.join(site, 'package-lock.json'))
log(`\n${bold('Installing packages…')}`)
let failed = run(['install', '--no-audit', '--no-fund']) ? null : 'npm install'
if (!failed) {
  log(`\n${bold('Checking that the site builds…')}`)
  failed = run(['run', 'build']) ? null : 'The build'
}
if (!hadLock && fs.existsSync(path.join(site, 'package-lock.json'))) fresh.push('package-lock.json')

if (failed) {
  log(`\n${red('✕')} ${failed} failed, so the update isn't committed. The reason is above.`)
  if (/^n/.test(opt.yes ? 'y' : await ask('Put the site back as it was? [Y/n]', 'y'))) {
    log(`\nLeft as it is. Once it builds: git add -A && git commit -m "Update LodeStar to ${nextPkg.lodestar}"\n`)
  } else {
    undo()
    log('Putting the old packages back…')
    run(['install', '--no-audit', '--no-fund'])
    git(site, ['checkout', '--quiet', '--', '.'])
    if (!hadLock) fs.rmSync(path.join(site, 'package-lock.json'), { force: true })
    log(`${green('✓')} The site is back as it was.\n`)
  }
  process.exit(1)
}

const added = git(site, ['add', '-A'])
const done = added.status === 0 && git(site, ['commit', '--quiet', '-m', `Update LodeStar ${pkg.lodestar} → ${nextPkg.lodestar}`])
if (!done || done.status !== 0) {
  stop(`The update worked and the site builds, but git couldn't commit it:\n  ${(done || added).stderr.toString().trim()}`)
}
log(`\n${green('✓')} ${bold(path.basename(site))} is on LodeStar ${nextPkg.lodestar}.`)
if (p.clashes.length) {
  log(`\n${yellow('!')} ${p.clashes.length} file${p.clashes.length > 1 ? 's' : ''} to look at. Both copies are in ${ASIDE}/${nextPkg.lodestar}/:`)
  for (const c of p.clashes) log(`    ${c.file}  ${dim(c.use === 'mine' ? "using yours, without LodeStar's changes" : "using LodeStar's, without your edits")}`)
  log('  Delete the folder when you’ve settled them.')
}
log(`\nLook it over with ${bold('npm run dev')}, then publish. To undo the update: ${bold(`git revert ${text(site, ['rev-parse', '--short', 'HEAD'])}`)}, then npm install.\n`)
