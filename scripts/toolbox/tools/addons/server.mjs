// ============================================================
// Add-ons tool — install or update the pro packages from the toolbox.
//
// Install clones the package from GitHub with your own git sign-in (the
// repos can be private), then runs the package's own install.mjs, so the
// button and the terminal do the same thing. The clone is kept in
// node_modules/.cache/lodestar-tools/addons/.
//
// Only the packages listed in PACKS can be installed; the page sends an
// id, never an address.
// ============================================================
import fs from 'node:fs'
import path from 'node:path'
import { spawn, spawnSync } from 'node:child_process'

const PACKS = [
  {
    id: 'modules',
    title: 'Pro modules',
    repo: 'richtestani/lodestar-pro-modules',
    text: 'Parallax, charts, tour dates, podcast and more, plus the mega nav and section motion.',
    folders: ['src/modules/pro', 'src/components/pro'],
    next: 'Use a module by name in src/config/home.js.',
  },
  {
    id: 'themes',
    title: 'Pro themes',
    repo: 'richtestani/lodestar-pro-themes',
    text: 'Themes that restyle every module, including two for podcasts, and the modules built for them.',
    folders: ['src/modules/pro-themes', 'src/themes/pro-themes'],
    next: 'Set theme in src/config/site.js to use one.',
  },
]

const fail = (status, msg) => Object.assign(new Error(msg), { status })
const packOf = (id) => PACKS.find((p) => p.id === id) || (() => { throw fail(400, 'No such add-on.') })()
const urls = (p) => [`https://github.com/${p.repo}.git`, `git@github.com:${p.repo}.git`]
let busy = null // id of the pack being installed

// Never wait for a password nobody can type: fail and say so instead.
const ENV = () => ({ ...process.env, GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'never', GIT_SSH_COMMAND: 'ssh -o BatchMode=yes -o ConnectTimeout=10' })

function exec(cmd, args, { cwd, timeout = 120000 } = {}) {
  return new Promise((resolve) => {
    let out = ''
    const child = spawn(cmd, args, { cwd, env: ENV(), timeout, stdio: ['ignore', 'pipe', 'pipe'] })
    child.stdout.on('data', (d) => { out += d })
    child.stderr.on('data', (d) => { out += d })
    child.on('error', (err) => resolve({ ok: false, out: err.code === 'ENOENT' ? `${cmd} isn't installed.` : err.message }))
    child.on('close', (code) => resolve({ ok: code === 0, out: out.trim() }))
  })
}

// Try https (saved GitHub sign-in), then SSH (key).
async function remote(p, run) {
  let first
  for (const url of urls(p)) {
    const r = await run(url)
    if (r.ok) return r
    first ??= r
  }
  return first
}

// Names from an installed package, read as text so nothing is imported
// into (and cached by) the dev server.
function names(root, p) {
  const read = (f) => { try { return fs.readFileSync(path.join(root, f), 'utf8') } catch { return '' } }
  const list = read(`${p.folders[0]}/manifest.js`).match(/PRO_MODULES\s*=\s*\[([^\]]*)\]/)?.[1] || ''
  const themes = p.folders.filter((f) => f.startsWith('src/themes/')).flatMap((f) => {
    try { return fs.readdirSync(path.join(root, f)) } catch { return [] }
  })
  return {
    modules: [...list.matchAll(/['"]([\w-]+)['"]/g)].map((m) => m[1]),
    tools: fs.existsSync(path.join(root, p.folders[0], 'tools'))
      ? fs.readdirSync(path.join(root, p.folders[0], 'tools'), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name) : [],
    themes: themes.filter((f) => f.endsWith('.css') && !f.endsWith('.rules.css')).map((f) => f.slice(0, -4)),
  }
}

const cacheDir = (root, p) => path.join(root, 'node_modules/.cache/lodestar-tools/addons', p.id)

// Files edited in the site since the install. An install replaces the
// package's folders, so the page asks first. Compared with the kept
// download when that's the installed version, otherwise with the last commit.
function changed(root, p, commit) {
  const dir = cacheDir(root, p)
  const git = (cwd, args) => spawnSync('git', args, { cwd, encoding: 'utf8' })
  if (commit && fs.existsSync(path.join(dir, '.git')) && git(dir, ['rev-parse', 'HEAD']).stdout?.trim() === commit) {
    const list = (base) => (fs.existsSync(base) ? fs.readdirSync(base, { recursive: true, withFileTypes: true }) : [])
      .filter((d) => d.isFile() && !['pack.json', '.DS_Store'].includes(d.name)).map((d) => path.relative(base, path.join(d.parentPath, d.name)))
    return p.folders.flatMap((f) => {
      const ours = path.join(root, f), theirs = path.join(dir, f.replace(/^src\//, ''))
      return [...new Set([...list(ours), ...list(theirs)])].filter((n) => {
        const [x, y] = [path.join(ours, n), path.join(theirs, n)]
        return !fs.existsSync(x) || !fs.existsSync(y) || !fs.readFileSync(x).equals(fs.readFileSync(y))
      }).map((n) => `${f}/${n}`)
    })
  }
  const r = git(root, ['status', '--porcelain', '--untracked-files=all', '--', ...p.folders])
  return r.status === 0 ? r.stdout.split('\n').filter(Boolean).map((l) => l.slice(3)) : []
}

const isTemplate = (root) => fs.existsSync(path.join(root, '.lodestar-template'))

function state(ctx) {
  const { root } = ctx
  return {
    template: isTemplate(root),
    busy,
    packs: PACKS.map((p) => {
      const installed = fs.existsSync(path.join(root, p.folders[0], 'registry.js'))
      let info = null
      try { info = JSON.parse(fs.readFileSync(path.join(root, p.folders[0], 'pack.json'), 'utf8')) } catch {}
      return {
        id: p.id, title: p.title, text: p.text, next: p.next, folders: p.folders,
        url: `https://github.com/${p.repo}`,
        installed, version: info?.version || null, commit: info?.commit || null, at: info?.installed || null,
        changed: installed ? changed(root, p, info?.commit) : [],
        ...(installed ? names(root, p) : { modules: [], themes: [], tools: [] }),
      }
    }),
  }
}

// Newest commit of each package on GitHub. Separate from `state`, so the
// page doesn't wait for the network.
async function latest() {
  const all = await Promise.all(PACKS.map(async (p) => {
    const r = await remote(p, (url) => exec('git', ['ls-remote', url, 'HEAD'], { timeout: 20000 }))
    const commit = r.ok ? r.out.match(/^([0-9a-f]{40})\s+HEAD/m)?.[1] : null
    return [p.id, commit ? { commit } : { error: `Can't reach ${p.repo} on GitHub.` }]
  }))
  return Object.fromEntries(all)
}

async function install(ctx, { id } = {}) {
  const p = packOf(id)
  if (isTemplate(ctx.root)) throw fail(400, 'This is the LodeStar template. Install add-ons into a site made from it.')
  if (busy) throw fail(409, 'Another add-on is being installed.')
  busy = p.id
  try {
    const dir = cacheDir(ctx.root, p)
    fs.rmSync(dir, { recursive: true, force: true })
    fs.mkdirSync(path.dirname(dir), { recursive: true })
    ctx.log(`add-ons: getting ${p.repo}`)
    const got = await remote(p, (url) => {
      fs.rmSync(dir, { recursive: true, force: true })
      return exec('git', ['clone', '--quiet', '--depth', '1', url, dir])
    })
    if (!got.ok) throw fail(502, `Couldn't download ${p.repo}. Check that this computer's git can open it: git ls-remote ${urls(p)[0]}`)
    if (!fs.existsSync(path.join(dir, 'install.mjs'))) throw fail(502, `${p.repo} has no install.mjs yet.`)

    const ran = await exec(process.execPath, [path.join(dir, 'install.mjs'), ctx.root])
    ctx.log(`add-ons: ${p.repo} ${ran.ok ? 'installed' : 'not installed'}`)
    if (!ran.ok) throw fail(422, ran.out.split('\n').slice(1).join('\n').trim() || 'The installer stopped.')

    // Vite cached "no such package", and the old files' code
    const { server } = ctx
    ;(server.environments?.client?.moduleGraph || server.moduleGraph).invalidateAll()
    ;(server.environments?.client?.hot || server.ws).send({ type: 'full-reload' })
    return { ok: true, log: ran.out }
  } finally { busy = null }
}

export default {
  id: 'addons',
  title: 'Add-ons',
  description: 'Install or update pro modules and pro themes',
  icon: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="6" height="6" rx="1.2"/><rect x="3" y="11" width="6" height="6" rx="1.2"/><rect x="11" y="11" width="6" height="6" rx="1.2"/><path d="M14 3v6M11 6h6"/></svg>',
  page: new URL('./index.html', import.meta.url),
  api: {
    'GET state': (ctx) => state(ctx),
    'GET latest': () => latest(),
    'POST install': (ctx, body) => install(ctx, body),
  },
}
