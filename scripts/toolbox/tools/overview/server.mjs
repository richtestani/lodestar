// ============================================================
// Overview — the toolbox's landing page: what state is this site in?
//
//   • LodeStar version (package.json "lodestar") and the latest
//     CHANGELOG entry
//   • publishing: last publish, how the last attempt ended, commits
//     since, uncommitted / unpushed work
//   • live site (fetched separately, so the page loads instantly):
//     status, response time, SSL expiry, which commit it's running
//   • content totals, theme, the last launch check run, recent commits
//
// Everything here is read from files and git; nothing is crawled. Page
// totals and health come from the last Launch check run (saved by it).
// ============================================================
import fs from 'node:fs'
import path from 'node:path'
import tls from 'node:tls'
import { spawnSync } from 'node:child_process'
import { siteAddress, loadConfig, gitState, lastPublishes, lastAttempts, CONFIG_FILE } from '../../../publish/config.mjs'
import { readBlog } from '../../../launch-check/index.mjs'
import { rootTokens } from '../../../launch-check/contrast.mjs'
import { siteRoutes } from '../../routes.mjs'
import { savedRun } from '../launch/server.mjs'

function git(root, args) {
  const r = spawnSync('git', args, { cwd: root, encoding: 'utf8' })
  return r.status === 0 ? r.stdout.trim() : null
}
const lines = (s) => (s ? s.split('\n').filter(Boolean) : [])
const readJson = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')) } catch { return null } }

// The first released section of CHANGELOG.md: version, date, intro, entry titles
function latestChangelog(root) {
  const file = path.join(root, 'CHANGELOG.md')
  if (!fs.existsSync(file)) return null
  const text = fs.readFileSync(file, 'utf8')
  const heads = [...text.matchAll(/^## \[([^\]]+)\][^\S\n]*(?:[—–-][^\S\n]*(.+))?$/gm)]
  const unreleased = heads.find((h) => /unreleased/i.test(h[1]))
  const sectionOf = (h) => {
    const next = heads[heads.indexOf(h) + 1]
    return text.slice(h.index + h[0].length, next ? next.index : undefined)
  }
  const titles = (body) => [...body.matchAll(/^- \*\*(.+?)\*\*/gm)].map((m) => m[1].replace(/[.:]$/, '').replace(/`/g, ''))
  const rel = heads.find((h) => !/unreleased/i.test(h[1]))
  if (!rel) return null
  const body = sectionOf(rel)
  const intro = body.split(/^### /m)[0].trim().replace(/\s*\n\s*/g, ' ')
  return {
    version: rel[1], date: (rel[2] || '').trim(), intro,
    titles: titles(body),
    unreleased: unreleased ? titles(sectionOf(unreleased)).length : 0,
  }
}

async function state(ctx) {
  const root = ctx.root
  const pkg = readJson(path.join(root, 'package.json')) || {}
  const { site, core, routes } = await siteRoutes(ctx)

  // ---- publishing
  const cfg = await loadConfig(root)
  const g = gitState(root)
  const last = lastPublishes(root)
  const attempts = lastAttempts(root)
  const targets = Object.values(cfg.targets).map((t) => {
    const done = last[t.name]
    let since = null
    if (done?.commit && g.repo) {
      const n = git(root, ['rev-list', '--count', `${done.commit}..HEAD`])
      since = n == null ? null : { count: Number(n), commits: lines(git(root, ['log', '--format=%h%x09%s', '-8', `${done.commit}..HEAD`])).map((l) => l.split('\t')) }
    }
    return { name: t.name, host: t.host, url: t.url, last: done || null, attempt: attempts[t.name] || null, since }
  })

  // ---- content
  const blog = readBlog({ root, site, core })
  const scheduled = blog.all.filter((b) => b.hidden === 'scheduled').map((b) => ({ title: b.post.title, date: b.post.date }))
    .sort((a, b) => (core.parseDate(a.date) - core.parseDate(b.date)))
  const pages = site.pages || []
  const counts = {
    pages: pages.length,
    items: pages.filter((p) => p.view === 'collection').reduce((n, p) => n + (p.items || []).filter((i) => i.slug).length, 0),
    docs: routes.filter((r) => r.path.startsWith('/docs/')).length,
    posts: blog.pages ? { published: blog.published.length, drafts: blog.all.filter((b) => b.hidden === 'draft').length, scheduled: scheduled.length, next: scheduled[0] || null } : null,
    routes: routes.filter((r) => !r.hidden).length,
  }

  // ---- last launch check run (page totals come from it too)
  const run = savedRun(ctx)
  const launch = run && {
    at: run.at,
    summary: run.summary,
    rows: run.rows.filter((r) => r.status === 'fail' || r.status === 'warn').map(({ id, label, status, detail }) => ({ id, label, status, detail })),
    pages: run.pages.length,
    words: run.pages.reduce((n, p) => n + (p.words || 0), 0),
    images: new Set(run.pages.flatMap((p) => p.images || [])).size,
  }

  // ---- theme
  const overrides = path.join(root, 'src/themes/overrides.css')
  const theme = { name: site.theme, overrides: fs.existsSync(overrides) ? Object.keys(rootTokens(fs.readFileSync(overrides, 'utf8'))).length : 0 }

  return {
    site: { name: site.brand?.name || pkg.name || '', version: pkg.version || null, address: siteAddress(root) },
    lodestar: { version: pkg.lodestar || null, template: fs.existsSync(path.join(root, '.lodestar-template')), changelog: latestChangelog(root) },
    git: g.repo ? { ...g, dirty: g.dirty.length, recent: lines(git(root, ['log', '--format=%h%x09%aI%x09%s', '-6'])).map((l) => l.split('\t')) } : { repo: false },
    publish: { configured: cfg.exists && !cfg.errors.length, file: CONFIG_FILE, errors: cfg.errors, targets },
    counts, launch, theme,
  }
}

// ---- live site: one request per target, with SSL expiry and version.json
function certExpiry(host) {
  return new Promise((resolve) => {
    const sock = tls.connect({ host, port: 443, servername: host, timeout: 8000 }, () => {
      const cert = sock.getPeerCertificate()
      sock.end()
      resolve(cert?.valid_to ? new Date(cert.valid_to).toISOString() : null)
    })
    sock.on('timeout', () => { sock.destroy(); resolve(null) })
    sock.on('error', () => resolve(null))
  })
}

async function checkUrl(url) {
  const out = { url }
  let u
  try { u = new URL(url) } catch { return { ...out, error: 'not a URL' } }
  const t0 = Date.now()
  try {
    const res = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(10000), headers: { 'cache-control': 'no-cache' } })
    out.status = res.status
    out.ms = Date.now() - t0
    await res.arrayBuffer().catch(() => {})
  } catch (err) {
    return { ...out, error: err.cause?.code || err.name || err.message }
  }
  try {
    const res = await fetch(new URL('/version.json', url), { signal: AbortSignal.timeout(8000), headers: { 'cache-control': 'no-cache' } })
    if (res.ok) out.version = await res.json()
  } catch {}
  if (u.protocol === 'https:') out.certExpires = await certExpiry(u.hostname)
  return out
}

async function live(ctx) {
  const cfg = await loadConfig(ctx.root)
  const targets = Object.values(cfg.targets).filter((t) => t.url)
  return { sites: await Promise.all(targets.map(async (t) => ({ target: t.name, ...(await checkUrl(t.url)) }))) }
}

export default {
  id: 'overview',
  title: 'Overview',
  description: 'Where this site stands: publishing, live site, content, health and LodeStar version',
  icon: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="6" height="7" rx="1.2"/><rect x="11" y="3" width="6" height="4" rx="1.2"/><rect x="11" y="9" width="6" height="8" rx="1.2"/><rect x="3" y="12" width="6" height="5" rx="1.2"/></svg>',
  page: new URL('./index.html', import.meta.url),
  api: {
    'GET state': (ctx) => state(ctx),
    'GET live': (ctx) => live(ctx),
  },
}
