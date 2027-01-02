#!/usr/bin/env node
// ============================================================
// scripts/prerender.mjs — runs after `vite build`.
//
//   node scripts/prerender.mjs [mode]     mode: production | staging (default production)
//
// What it does:
//   1. Reads VITE_ROBOTS / VITE_SITE_URL from .env.<mode> and writes
//      public/robots.txt (+ public/sitemap.xml when indexable and a
//      site URL is set).
//   2. Serves the built /public folder locally, visits every route in
//      site.config.js's `pages` list with a real (headless) browser,
//      and writes the fully-rendered HTML to public/<slug>/index.html
//      (public/index.html for the home route). This is what actually
//      makes each page a real crawlable document instead of one empty
//      shell that only fills in after JS runs.
//
// Existing .htaccess / nginx try_files rules already serve a matching
// directory's index.html before falling back to the SPA shell, so
// nothing in /deploy needs to change for this to work. Real visitors
// still get the normal Vue app — it mounts over the prerendered markup
// exactly like it always did.
// ============================================================
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { proDirs } from './theme-files.mjs'
import { categoriesOf, categoryProblems } from '../src/collections/core.js'

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const OUT_DIR = path.join(ROOT, 'public')
const mode = process.argv[2] || 'production'

const C = { dim: '\x1b[2m', b: '\x1b[1m', g: '\x1b[32m', y: '\x1b[33m', r: '\x1b[0m' }
const log = (s = '') => process.stdout.write(s + '\n')

// ── tiny .env parser (no dependency — matches Vite's own file names) ──
function readEnv(mode) {
  const file = path.join(ROOT, `.env.${mode}`)
  const out = {}
  if (!fs.existsSync(file)) return out
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/i)
    if (m) out[m[1]] = m[2].trim()
  }
  return out
}

// ── robots.txt + sitemap.xml ───────────────────────────────
function writeSeoFiles(routes) {
  const env = readEnv(mode)
  const robots = (env.VITE_ROBOTS || 'index, follow').toLowerCase()
  const indexable = !robots.includes('noindex')
  const siteUrl = (env.VITE_SITE_URL || '').replace(/\/+$/, '')

  let robotsTxt = indexable ? 'User-agent: *\nAllow: /\n' : 'User-agent: *\nDisallow: /\n'
  if (indexable && siteUrl) robotsTxt += `\nSitemap: ${siteUrl}/sitemap.xml\n`
  fs.writeFileSync(path.join(OUT_DIR, 'robots.txt'), robotsTxt)
  log(`${C.g}✓${C.r} public/robots.txt ${C.dim}(${indexable ? 'index, follow' : 'noindex, nofollow'})${C.r}`)

  if (indexable && siteUrl) {
    const today = new Date().toISOString().slice(0, 10)
    const urls = routes.map(r =>
      `  <url>\n    <loc>${siteUrl}${r === '/' ? '/' : r}</loc>\n    <lastmod>${today}</lastmod>\n  </url>`
    ).join('\n')
    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`
    fs.writeFileSync(path.join(OUT_DIR, 'sitemap.xml'), xml)
    log(`${C.g}✓${C.r} public/sitemap.xml ${C.dim}(${routes.length} routes)${C.r}`)
  } else if (indexable && !siteUrl) {
    log(`${C.y}!${C.r} Skipping sitemap.xml — set VITE_SITE_URL in .env.${mode} to enable it.`)
  } else {
    log(`${C.dim}– sitemap.xml skipped (${mode} is set to noindex)${C.r}`)
  }
}

// ── RSS feed per blog: public/<slug>/feed.xml ──────────────
// Feed readers need absolute links, so this needs VITE_SITE_URL. Every
// prerendered page also gets a <link rel="alternate"> pointing at it, so
// browsers and readers can find the feed from any page.
let HEAD_EXTRA = ''
function writeFeeds(blogs, site) {
  const siteUrl = (readEnv(mode).VITE_SITE_URL || '').replace(/\/+$/, '')
  const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
  for (const { page, posts, held } of blogs) {
    const note = held ? ` ${C.dim}(${held} draft/scheduled post${held === 1 ? '' : 's'} held back)${C.r}` : ''
    if (!siteUrl) {
      log(`${C.y}!${C.r} Skipping /${page.slug}/feed.xml — set VITE_SITE_URL in .env.${mode} to enable it.${note}`)
      continue
    }
    const title = `${page.name}${site.brand?.name ? ' — ' + site.brand.name : ''}`
    const items = posts.map(p => {
      const url = `${siteUrl}/${page.slug}/${p.slug}`
      const date = p.date ? new Date(String(p.date).length === 10 ? p.date + 'T12:00:00' : p.date) : null
      return `    <item>\n      <title>${esc(p.title)}</title>\n      <link>${url}</link>\n      <guid>${url}</guid>\n` +
        (date && !isNaN(date) ? `      <pubDate>${date.toUTCString()}</pubDate>\n` : '') +
        (p.description ? `      <description>${esc(p.description)}</description>\n` : '') + `    </item>`
    }).join('\n')
    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">\n  <channel>\n` +
      `    <title>${esc(title)}</title>\n    <link>${siteUrl}/${page.slug}</link>\n` +
      `    <description>${esc(page.seo?.description || page.intro || title)}</description>\n` +
      `    <atom:link href="${siteUrl}/${page.slug}/feed.xml" rel="self" type="application/rss+xml" />\n` +
      (items ? items + '\n' : '') + `  </channel>\n</rss>\n`
    fs.mkdirSync(path.join(OUT_DIR, page.slug), { recursive: true })
    fs.writeFileSync(path.join(OUT_DIR, page.slug, 'feed.xml'), xml)
    HEAD_EXTRA += `<link rel="alternate" type="application/rss+xml" title="${esc(title)}" href="/${page.slug}/feed.xml">`
    log(`${C.g}✓${C.r} public/${page.slug}/feed.xml ${C.dim}(${posts.length} post${posts.length === 1 ? '' : 's'})${C.r}${note}`)
  }
}

// ── minimal static file server for the built /public dir ──
const MIME = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.ico': 'image/x-icon',
  '.json': 'application/json', '.txt': 'text/plain', '.xml': 'application/xml',
}
function startServer() {
  return new Promise(resolve => {
    const server = http.createServer((req, res) => {
      const urlPath = decodeURIComponent(req.url.split('?')[0])
      let filePath = path.join(OUT_DIR, urlPath)
      if (urlPath.endsWith('/')) filePath = path.join(filePath, 'index.html')
      if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        // SPA fallback — same behavior as the .htaccess / nginx rules
        filePath = path.join(OUT_DIR, 'index.html')
      }
      const ext = path.extname(filePath)
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' })
      fs.createReadStream(filePath).pipe(res)
    })
    server.listen(0, '127.0.0.1', () => resolve(server))
  })
}

// ── find a Chromium-based browser already on this machine ──
// puppeteer.launch() honors PUPPETEER_EXECUTABLE_PATH itself, so a
// custom path always wins. Below that, check common install spots —
// Brave included, since it's Chromium underneath and works exactly
// the same way for headless rendering as Chrome does.
function findLocalBrowser() {
  if (process.env.PUPPETEER_EXECUTABLE_PATH) return process.env.PUPPETEER_EXECUTABLE_PATH
  const home = process.env.HOME || process.env.USERPROFILE || ''
  const candidates = [
    // macOS
    '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    // Linux
    '/usr/bin/brave-browser', '/usr/bin/brave',
    '/snap/bin/brave',
    '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium', '/usr/bin/chromium-browser',
    '/usr/bin/microsoft-edge', '/usr/bin/microsoft-edge-stable',
    // Windows
    'C:\\Program Files\\BraveSoftware\\Brave-Browser\\Application\\brave.exe',
    'C:\\Program Files (x86)\\BraveSoftware\\Brave-Browser\\Application\\brave.exe',
    home && path.join(home, 'AppData\\Local\\BraveSoftware\\Brave-Browser\\Application\\brave.exe'),
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  ].filter(Boolean)
  return candidates.find(p => fs.existsSync(p)) || null
}

// ── crawl each route with a real headless browser ──────────
async function prerenderRoutes(routes, baseUrl) {
  let puppeteer
  try {
    puppeteer = (await import('puppeteer')).default
  } catch {
    log(`${C.y}! puppeteer isn't installed — skipping page prerendering (robots.txt / sitemap.xml were still written).${C.r}`)
    log(`${C.dim}  Run: npm install -D puppeteer${C.r}`)
    return 0
  }

  let browser
  let firstError
  const LAUNCH_ARGS = ['--no-sandbox', '--disable-setuid-sandbox']
  try {
    browser = await puppeteer.launch({ headless: true, args: LAUNCH_ARGS })
  } catch (e) {
    firstError = e
    // Most common real-world failure: puppeteer's own Chrome download
    // got blocked, or the downloaded binary can't run on this machine
    // (macOS Gatekeeper quarantine is a frequent cause). Fall back to
    // whatever Chromium-based browser is already installed — Brave,
    // Chrome, Edge, whatever's found first.
    const localPath = findLocalBrowser()
    if (localPath) {
      try {
        browser = await puppeteer.launch({ headless: true, executablePath: localPath, args: LAUNCH_ARGS })
        log(`${C.dim}(using ${localPath} — puppeteer's own Chrome was unavailable)${C.r}`)
      } catch (e2) {
        firstError = e2
      }
    }
  }
  if (!browser) {
    log(`${C.y}! Couldn't launch a headless browser — skipping page prerendering (robots.txt / sitemap.xml were still written).${C.r}`)
    log(`${C.dim}  ${firstError.message.split('\n')[0]}${C.r}`)
    log(`${C.dim}  No local Chrome/Brave/Chromium/Edge found in the usual install locations.${C.r}`)
    log(`${C.dim}  Point at yours directly (e.g. Brave) and re-run:${C.r}`)
    log(`${C.dim}    macOS:   PUPPETEER_EXECUTABLE_PATH="/Applications/Brave Browser.app/Contents/MacOS/Brave Browser" npm run build${C.r}`)
    log(`${C.dim}    Linux:   PUPPETEER_EXECUTABLE_PATH="$(which brave-browser)" npm run build${C.r}`)
    log(`${C.dim}    Windows: set PUPPETEER_EXECUTABLE_PATH="C:\\Program Files\\BraveSoftware\\Brave-Browser\\Application\\brave.exe" && npm run build${C.r}`)
    return 0
  }
  // Load a route and return its rendered HTML.
  //
  // This used to be a single goto(…, { waitUntil: 'networkidle0' }), which
  // waits for zero open requests and throws after 30s if any request never
  // settles (a third-party embed, an analytics beacon, a streaming video, a
  // browser that holds a connection open). One such page killed the whole
  // build with no hint of which request was to blame.
  //
  // Now: wait for the HTML to parse and the app to mount, then give the
  // network a bounded chance to go quiet (so data the page fetches still
  // lands in the HTML). If it doesn't go quiet, name the stuck requests
  // once and save the page anyway. A page only fails if it never renders.
  const reported = new Set()
  async function renderPage(url, label) {
    const page = await browser.newPage()
    const pending = new Map()
    page.on('request', req => pending.set(req, req.url()))
    page.on('requestfinished', req => pending.delete(req))
    page.on('requestfailed', req => pending.delete(req))
    const errors = []
    page.on('pageerror', e => errors.push(e.message))

    try {
      await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 })
      // The app has rendered once #app has children (index.html ships it empty).
      const mounted = await page
        .waitForFunction(() => document.querySelector('#app')?.children.length > 0, { timeout: 15000 })
        .then(() => true, () => false)
      if (!mounted) {
        throw new Error(`${label}: the app never rendered.` + (errors.length ? ` JavaScript error: ${errors[0]}` : ''))
      }

      await page.waitForNetworkIdle({ idleTime: 500, timeout: 5000 }).catch(() => {
        const stuck = [...new Set(pending.values())]
          .map(u => u.startsWith(baseUrl) ? u.slice(baseUrl.length) || '/' : u)
        const fresh = stuck.filter(u => !reported.has(u))
        fresh.forEach(u => reported.add(u))
        if (fresh.length) {
          log(`${C.y}! ${label}: these requests never finished — saved the page anyway:${C.r}`)
          for (const u of fresh.slice(0, 8)) log(`${C.y}    ${u}${C.r}`)
        }
      })
      return await page.content()
    } finally {
      await page.close().catch(() => {})
    }
  }

  // Bundled placeholder images (src/assets/placeholders/) still on a page.
  // Built assets keep their name before the hash: /assets/ph-wide-01-a1B2c3.webp
  const placeholdersByPage = []
  const PLACEHOLDER = /\/assets\/(ph-[a-z]+-\d{2})-[\w-]+\.(?:webp|png|jpe?g|svg)/g

  const order = new Map(routes.map((r, i) => [r === '/' ? '/' : r + '/', i]))
  async function save(route) {
    const label = route === '/' ? '/' : route + '/'
    const html = await renderPage(baseUrl + route, label)
    const used = [...new Set([...html.matchAll(PLACEHOLDER)].map(m => m[1]))].sort()
    if (used.length) placeholdersByPage.push([label, used])
    const outPath = route === '/'
      ? path.join(OUT_DIR, 'index.html')
      : path.join(OUT_DIR, route.replace(/^\//, ''), 'index.html')
    fs.mkdirSync(path.dirname(outPath), { recursive: true })
    fs.writeFileSync(outPath, HEAD_EXTRA && !html.includes(HEAD_EXTRA) ? html.replace('</head>', HEAD_EXTRA + '</head>') : html)
    log(`${C.g}✓${C.r} ${label} ${C.dim}→ ${path.relative(ROOT, outPath)}${C.r}`)
  }

  try {
    // Several pages at once: most of a page's time is spent waiting for it.
    // A page that fails stops the rest, and the build.
    const todo = [...routes]
    let failed = null
    const work = async () => {
      while (todo.length && !failed) {
        try { await save(todo.shift()) } catch (err) { failed ??= err }
      }
    }
    await Promise.all(Array.from({ length: Math.min(AT_ONCE, routes.length) }, work))
    if (failed) throw failed
    placeholdersByPage.sort((a, b) => order.get(a[0]) - order.get(b[0]))

    // 404.html: the app's Not Found page, rendered for a path no page
    // uses. Servers return it, with a 404 status, for any URL that isn't
    // a file (see deploy/). Overwrites the app-shell copy main() wrote.
    fs.writeFileSync(path.join(OUT_DIR, '404.html'), await renderPage(baseUrl + '/__lodestar-not-found__', 'Not Found page'))
    log(`${C.g}✓${C.r} Not Found page ${C.dim}→ public/404.html${C.r}`)

    if (placeholdersByPage.length) {
      const n = new Set(placeholdersByPage.flatMap(([, u]) => u)).size
      log(`\n${C.y}! ${n} placeholder image${n === 1 ? '' : 's'} still in use — replace before launch:${C.r}`)
      const width = Math.max(...placeholdersByPage.map(([l]) => l.length))
      for (const [label, used] of placeholdersByPage) log(`${C.y}    ${label.padEnd(width)}  ${used.join(', ')}${C.r}`)
      log(`${C.dim}  Put real images in src/assets/images/ and reference them by filename instead.${C.r}`)
    }
  } finally {
    await browser.close()
  }
  return routes.length
}

// How many pages to write at a time: LODESTAR_PAGES_AT_ONCE=1 npm run build, if a
// small server runs out of memory
const AT_ONCE = Math.max(1, Number(process.env.LODESTAR_PAGES_AT_ONCE) || 6)

// ── catch config/install mismatches before they ship ────────
// A module or nav style referenced in site.config.js that isn't
// actually installed would otherwise silently render nothing (module)
// or silently fall back (nav) — the console.warn in the app only shows
// up if someone happens to open devtools. Fail the build instead.
async function validateModules(site, baseManifest) {
  const { BASE_MODULES, BASE_NAV_STYLES, BASE_FOOTER_STYLES } = baseManifest
  const errors = []

  const proManifests = proDirs(path.join(ROOT, 'src/modules'))
    .map((d) => path.join(d, 'manifest.js')).filter((f) => fs.existsSync(f))
  const PRO_MODULES = []
  const packHeaders = [], packFooters = []
  for (const f of proManifests) {
    const m = await import(pathToFileURL(f))
    PRO_MODULES.push(...(m.PRO_MODULES || []))
    packHeaders.push(...(m.PRO_HEADERS || []))
    packFooters.push(...(m.PRO_FOOTERS || []))
  }

  const usedModules = new Set()
  // a section's before/after slots hold section entries too
  const add = (s) => {
    usedModules.add(s.module)
    for (const slot of ['before', 'after']) {
      const items = s[slot]
      for (const t of Array.isArray(items) ? items : items ? [items] : []) add(t)
    }
  }
  for (const s of site.homeSections || []) add(s)
  for (const p of site.pages || []) {
    for (const s of p.sections || []) add(s)
    for (const s of p.indexSections || []) add(s)
    for (const s of p.itemSections || []) add(s)
    for (const row of p.rows || []) {
      for (const col of row.columns || [{ modules: row.modules || [] }]) {
        for (const s of col.modules || []) add(s)
      }
    }
  }

  for (const name of usedModules) {
    if (BASE_MODULES.includes(name) || PRO_MODULES.includes(name)) continue
    errors.push(`module "${name}" isn't a base module or in an installed pro package — check the name, or install lodestar-pro-modules or lodestar-pro-themes (see README)`)
  }

  const navStyle = site.nav?.style
  if (navStyle && ![...BASE_NAV_STYLES, 'mega', ...packHeaders].includes(navStyle)) {
    errors.push(`nav.style "${navStyle}" isn't recognized — expected one of: ${[...BASE_NAV_STYLES, 'mega', ...packHeaders].join(', ')}`)
  }
  const footerStyle = site.footer?.style
  if (footerStyle && ![...BASE_FOOTER_STYLES, ...packFooters].includes(footerStyle)) {
    errors.push(`footer.style "${footerStyle}" isn't recognized — expected one of: ${[...BASE_FOOTER_STYLES, ...packFooters].join(', ')}`)
  }
  if (navStyle === 'mega' && !fs.existsSync(path.join(ROOT, 'src/components/pro/MegaNav.vue'))) {
    errors.push(`nav.style is "mega" but components/pro/MegaNav.vue isn't installed — install lodestar-pro-modules (see README), or use classic/centered/minimal`)
  }

  for (const p of site.pages || []) {
    if (p.view !== 'docs') continue
    if (p.slug !== 'docs') errors.push(`the docs page's slug is "${p.slug}" — it has to be "docs" (change \`name\` for the menu label)`)
    const dir = path.join(ROOT, 'src/content/docs')
    if (!fs.existsSync(dir) || !fs.readdirSync(dir).some((f) => f.endsWith('.md'))) {
      errors.push(`there's a docs page in config/index.js but no .md files in src/content/docs/ — add one, or remove the page`)
    }
  }

  for (const p of site.pages || []) {
    if (p.view !== 'collection') continue
    const items = p.items || []
    if (!items.length) log(`${C.y}! collection "${p.slug}" has no items yet, so /${p.slug} is an empty list${C.r}`)
    errors.push(...categoryProblems(p))
    for (const c of categoriesOf(p)) if (!c.items.length) log(`${C.y}! ${c.path} has nothing in it yet${C.r}`)
    const slugs = new Set()
    for (const item of items) {
      if (!item.slug) { errors.push(`collection "${p.slug}" has an item with no slug ("${item.name || '?'}") — every item needs a unique slug`); continue }
      if (slugs.has(item.slug)) errors.push(`collection "${p.slug}" has two items with slug "${item.slug}" — /${p.slug}/${item.slug} would only ever show one of them`)
      slugs.add(item.slug)
    }
  }

  // images and media in prose pages / content + media modules — bad layout
  // names, missing alt text or titles, and media files that don't exist
  const { checkImages } = await import(pathToFileURL(path.join(ROOT, 'src/components/prose/layouts.js')))
  const { checkMedia, checkHeroVideo, checkGallery } = await import(pathToFileURL(path.join(ROOT, 'src/components/media/media.js')))
  const assetDirs = ['src/assets/media', 'src/assets/images', 'src/assets/placeholders'].map((d) => path.join(ROOT, d))
  const localExists = (name) => assetDirs.some((d) => fs.existsSync(path.join(d, name)))
  const contentModules = (list, where) => (list || []).forEach((s, i) => {
    if (s.module === 'content') {
      errors.push(...checkImages(s.props?.images, `${where} → content module #${i + 1}`))
      errors.push(...checkMedia(s.props?.media, `${where} → content module #${i + 1}`, localExists))
    }
    if (s.module === 'media') errors.push(...checkMedia(s.props?.media, `${where} → media module #${i + 1}`, localExists))
    if (s.module === 'hero') errors.push(...checkHeroVideo(s.props, `${where} → hero #${i + 1}`, localExists))
    if (s.module === 'gallery') errors.push(...checkGallery(s.props?.images, `${where} → gallery #${i + 1}`, localExists))
  })
  contentModules(site.homeSections, 'home')
  for (const p of site.pages || []) {
    if (p.view === 'page') {
      errors.push(...checkImages(p.content?.images, `page "${p.slug}"`))
      errors.push(...checkMedia(p.content?.media, `page "${p.slug}"`, localExists))
    }
    contentModules(p.sections, `page "${p.slug}"`)
    for (const row of p.rows || []) {
      for (const col of row.columns || [{ modules: row.modules || [] }]) contentModules(col.modules, `page "${p.slug}"`)
    }
  }

  if (errors.length) {
    log(`\n${C.y}${C.b}Config check failed:${C.r}`)
    for (const e of errors) log(`${C.y}  ✗ ${e}${C.r}`)
    log()
    process.exit(1)
  }
}

// ── main ─────────────────────────────────────────────────────
async function main() {
  if (fs.existsSync(path.join(ROOT, '.lodestar-template'))) {
    log(`\n${C.b}✶ Lodestar${C.r} — this is the template repo itself, not a generated project.`)
    log(`${C.dim}Skipping robots.txt / sitemap.xml / page prerendering — that's meaningless here`)
    log(`and only runs for projects setup.mjs creates. \`vite build\` still ran, for a quick`)
    log(`local check of the base scaffold.${C.r}\n`)
    return
  }

  if (!fs.existsSync(OUT_DIR)) {
    log(`${C.y}public/ not found — run "vite build" first.${C.r}`)
    process.exit(1)
  }

  const { site } = await import(pathToFileURL(path.join(ROOT, 'src/site.config.js')))
  const manifest = await import(pathToFileURL(path.join(ROOT, 'src/modules/manifest.js')))
  // Collections expand into one route per page + one per item — this is
  // the one thing that has to happen here rather than in the router:
  // vue-router's :itemSlug stays a genuine pattern (fast to add items,
  // no route-list to maintain by hand), but the crawl/sitemap need real,
  // concrete URLs, not a pattern.
  const rawRoutes = []
  for (const p of site.pages) {
    if (p.view === 'docs') continue // added below, from the .md files
    rawRoutes.push(p.slug ? '/' + p.slug : '/')
    if (p.view !== 'collection') continue
    for (const c of categoriesOf(p)) rawRoutes.push(c.path)
    for (const item of p.items || []) if (item.slug) rawRoutes.push(`/${p.slug}/${item.slug}`)
  }
  // Docs: one page per .md in src/content/docs/ (same rule the router's
  // src/docs/registry.js uses; that file needs Vite's import.meta.glob,
  // so read the folder directly here)
  const docsDir = path.join(ROOT, 'src/content/docs')
  const docFiles = fs.existsSync(docsDir) ? fs.readdirSync(docsDir).filter(f => f.endsWith('.md')).sort() : []
  for (const f of docFiles) rawRoutes.push(`/docs/${f.slice(0, -3)}`)
  // Blogs: one page per published post in src/content/<folder>/. Drafts and
  // future-dated posts were left out of the bundle by vite-plugin-blog.mjs,
  // and the same rules (src/blog/core.js) leave them out here.
  const blog = await import(pathToFileURL(path.join(ROOT, 'src/blog/core.js')))
  const blogs = []
  for (const p of site.pages) {
    if (p.view !== 'blog') continue
    const dir = path.join(ROOT, 'src/content', blog.folderFor(p))
    const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => f.endsWith('.md')) : []
    const all = files.map(f => blog.postFromFile(f, fs.readFileSync(path.join(dir, f), 'utf8')))
    const posts = blog.sortPosts(all.filter(x => !blog.hiddenReason(x)))
    blogs.push({ page: p, posts, held: all.length - posts.length })
    for (const post of posts) rawRoutes.push(`/${p.slug}/${post.slug}`)
  }
  const routes = [...new Set(rawRoutes)]

  log(`\n${C.b}✶ Lodestar${C.r} — prerender ${C.dim}(${mode})${C.r}\n`)

  await validateModules(site, manifest)
  writeSeoFiles(routes)
  // /docs shows the first doc. It needs a file of its own, or a server
  // answers 404, but it isn't a separate page, so it's not in the sitemap.
  if (docFiles.length) routes.push('/docs')
  writeFeeds(blogs, site)

  // Fallback 404.html: a copy of the plain app shell, written before any
  // prerendering so it's always there. Real routes then still load if
  // prerendering is skipped (no browser), just with a 404 status; when
  // prerendering runs, it's replaced with the rendered Not Found page.
  fs.copyFileSync(path.join(OUT_DIR, 'index.html'), path.join(OUT_DIR, '404.html'))

  const server = await startServer()
  const port = server.address().port
  const prerendered = await prerenderRoutes(routes, `http://127.0.0.1:${port}`)
  server.close()

  log(`\n${C.g}Done.${C.r} ${prerendered} of ${routes.length} route(s) prerendered.\n`)
  if (!prerendered) {
    log(`${C.y}! Without prerendering, every page except / is only reachable through public/404.html,`)
    log(`  so those pages load fine but are served with a 404 status. Fix the browser issue above`)
    log(`  before deploying a live site.${C.r}\n`)
  }
}

main().catch(e => { console.error(e); process.exit(1) })
