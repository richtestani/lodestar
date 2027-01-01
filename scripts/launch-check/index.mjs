// ============================================================
// launch-check/index.mjs — the checks that read config and files
// (Node only), plus reading the prerendered HTML for the page checks
// at build time. Used by scripts/launch-check.mjs (`npm run build`)
// and the toolbox's Launch check tool.
// ============================================================
import fs from 'node:fs'
import path from 'node:path'
import { row, stockPlaceholders, imagePath, srcsetUrls, styleUrls } from './rules.mjs'
import { rootTokens, checkPairs } from './contrast.mjs'
import { themeFile as findTheme } from '../theme-files.mjs'

const PLACEHOLDER_HOST = /(^|\.)example\.(com|org|net)$/i
const SAMPLE_PHONE = /\(555\)|\b555[-. ]\d{4}\b/ // (555) area code or 555-xxxx exchange
const SAMPLE_EMAIL = /@(example\.(com|org|net)|dovetail\.co)\b/i
// the template's sample posts, for sites made before `sample: true` existed
const KNOWN_SAMPLES = { 'welcome.md': 'Why we started writing things down', 'scheduled-example.md': 'A post scheduled for later' }

const pageFile = (p) => (p.slug ? `src/config/pages/${p.slug}.js` : 'src/config/home.js')

// every section entry on the site, with where it lives
function* sections(site) {
  function* walk(list, where) {
    for (const s of Array.isArray(list) ? list : list ? [list] : []) {
      if (!s || typeof s !== 'object') continue
      yield [s, where]
      yield* walk(s.before, where)
      yield* walk(s.after, where)
    }
  }
  yield* walk(site.homeSections, 'src/config/home.js')
  for (const p of site.pages || []) {
    for (const key of ['sections', 'indexSections', 'itemSections']) yield* walk(p[key], pageFile(p))
    for (const r of p.rows || []) for (const c of r.columns || [{ modules: r.modules || [] }]) yield* walk(c.modules, pageFile(p))
  }
}

export function staticRows({ root, site, env, blog }) {
  const rows = []

  // ---- site URL
  {
    const u = env.siteUrl
    let host = ''
    try { host = new URL(u).hostname } catch {}
    if (!u) rows.push(row('site-url', 'Site URL', 'fail', 'VITE_SITE_URL is empty in .env.production, so the build writes no canonical links, sitemap, og:url or RSS links.', [{ text: 'VITE_SITE_URL=', where: '.env.production' }]))
    else if (!host) rows.push(row('site-url', 'Site URL', 'fail', `VITE_SITE_URL isn't a full URL: ${u}`, [{ text: u, where: '.env.production' }]))
    else if (PLACEHOLDER_HOST.test(host)) rows.push(row('site-url', 'Site URL', 'fail', `VITE_SITE_URL is still ${u}. Canonicals, the sitemap and share links would all point there.`, [{ text: `VITE_SITE_URL=${u}`, where: '.env.production' }]))
    else if (!u.startsWith('https://')) rows.push(row('site-url', 'Site URL', 'warn', `${u} isn't https.`, [{ text: u, where: '.env.production' }]))
    else rows.push(row('site-url', 'Site URL', 'pass', u))
  }

  // ---- robots
  {
    const r = env.robots || 'index, follow'
    rows.push(/noindex/i.test(r)
      ? row('robots', 'Search engines', 'fail', `Production is set to "${r}", so search engines will drop the site.`, [{ text: `VITE_ROBOTS=${r}`, where: '.env.production' }])
      : row('robots', 'Search engines', 'pass', `Production allows indexing (${r}).`))
  }

  // ---- descriptions
  {
    const fallback = (site.seo?.defaultDescription || '').trim()
    const missing = (site.pages || []).filter((p) => p.view !== 'docs' && !p.seo?.description?.trim())
      .map((p) => ({ text: `${p.name || p.slug || 'Home'}${fallback ? ' uses the site-wide default' : ' has none'}`, where: pageFile(p), route: p.slug ? '/' + p.slug : '/' }))
    for (const b of blog.published) if (!b.post.description?.trim()) missing.push({ text: `Post "${b.post.title}" has no description`, where: b.file, route: b.route })
    const noneAtAll = !fallback && missing.some((m) => !m.where.startsWith('src/content'))
    rows.push(!missing.length
      ? row('descriptions', 'SEO descriptions', 'pass', 'Every page and post has its own description.')
      : row('descriptions', 'SEO descriptions', noneAtAll ? 'fail' : 'warn',
        noneAtAll ? 'Some pages have no description and there is no seo.defaultDescription to fall back on.'
          : `${missing.length} page${missing.length === 1 ? '' : 's'} or post${missing.length === 1 ? '' : 's'} without a description of their own. Add seo.description.`, missing))
  }

  // ---- contact forms
  {
    const forms = []
    for (const p of site.pages || []) if (p.view === 'contact') forms.push({ form: p.form || {}, where: pageFile(p), route: '/' + p.slug, name: `${p.name || p.slug} page` })
    for (const [s, where] of sections(site)) if (s.module === 'contact') forms.push({ form: s.props?.form || {}, where, name: 'contact section' })
    const global = (site.contact?.formspree || '').trim()
    const unset = forms.filter(({ form }) => !(form.endpoint || global || form.calendar?.endpoint))
    const notHttps = forms.map(({ form, where }) => ({ url: form.endpoint || global, where: form.endpoint ? where : 'src/config/site.js' }))
      .filter((f) => f.url && !/^https:\/\//.test(f.url))
    if (!forms.length) rows.push(row('contact-form', 'Contact form', 'info', 'No forms on the site.'))
    else if (unset.length) rows.push(row('contact-form', 'Contact form', 'fail',
      `${unset.length} form${unset.length === 1 ? ' has' : 's have'} nowhere to send messages. Set contact.formspree in src/config/site.js, or the form's own endpoint.`,
      unset.map((f) => ({ text: f.name, where: f.where, route: f.route }))))
    else if (notHttps.length) rows.push(row('contact-form', 'Contact form', 'warn', 'A form endpoint isn\'t an https URL.', notHttps.map((f) => ({ text: f.url, where: f.where }))))
    else rows.push(row('contact-form', 'Contact form', 'pass', `${forms.length} form${forms.length === 1 ? '' : 's'}, all with an endpoint.`))
  }

  // ---- sample blog posts
  {
    const samples = blog.all.filter((b) => b.data.sample === true || KNOWN_SAMPLES[b.fileName] === b.post.title)
    const live = samples.filter((b) => !b.hidden)
    if (!blog.pages) rows.push(row('sample-posts', 'Sample blog posts', 'info', 'No blog on the site.'))
    else if (live.length) rows.push(row('sample-posts', 'Sample blog posts', 'fail',
      `${live.length} sample post${live.length === 1 ? '' : 's'} would be published. Delete or rewrite ${live.length === 1 ? 'it' : 'them'}.`,
      samples.map((b) => ({ text: `"${b.post.title}"${b.hidden ? ` (${b.hidden}, not built)` : ''}`, where: b.file, route: b.hidden ? null : b.route }))))
    else if (samples.length) rows.push(row('sample-posts', 'Sample blog posts', 'warn',
      `${samples.length} sample post${samples.length === 1 ? '' : 's'} left in the folder (not published yet).`,
      samples.map((b) => ({ text: `"${b.post.title}" (${b.hidden})`, where: b.file }))))
    else rows.push(row('sample-posts', 'Sample blog posts', 'pass', 'None left.'))
  }

  // ---- sample contact details
  {
    const c = site.contact || {}
    const hits = []
    if (SAMPLE_PHONE.test(c.phone || '')) hits.push({ text: `Phone ${c.phone} is a 555 sample number`, where: 'src/config/site.js' })
    if (SAMPLE_EMAIL.test(c.email || '')) hits.push({ text: `Email ${c.email} is a sample address`, where: 'src/config/site.js' })
    rows.push(hits.length
      ? row('sample-contact', 'Sample contact details', 'warn', 'The contact details still look like sample data.', hits)
      : row('sample-contact', 'Sample contact details', 'pass', 'No sample phone numbers or addresses.'))
  }

  // ---- contrast
  {
    const themesDir = path.join(root, 'src/themes')
    const read = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '')
    const themeFile = findTheme(root, site.theme)
    if (!themeFile) {
      rows.push(row('contrast', 'Color contrast', 'info', `Couldn't find the theme file for "${site.theme}".`))
    } else {
      const tokens = rootTokens(read(themeFile), read(path.join(themesDir, 'overrides.css')))
      const pairs = checkPairs(tokens)
      const bad = pairs.filter((p) => p.status === 'fail' || p.status === 'warn')
      const unknown = pairs.filter((p) => p.ratio == null)
      const worst = bad.some((p) => p.status === 'fail') ? 'fail' : bad.length ? 'warn' : 'pass'
      const items = [
        ...bad.map((p) => ({ text: `${p.label}: ${p.ratio.toFixed(2)}:1 (needs 4.5)`, where: 'Theme tool', tool: 'theme' })),
        ...unknown.map((p) => ({ text: `${p.label}: couldn't work out the colors`, where: 'Theme tool', tool: 'theme' })),
      ]
      rows.push(row('contrast', 'Color contrast', worst,
        worst === 'pass' ? `All ${pairs.length - unknown.length} color pairs reach 4.5:1 (${site.theme}${fs.existsSync(path.join(themesDir, 'overrides.css')) ? ' + overrides' : ''}).`
          : `${bad.length} color pair${bad.length === 1 ? '' : 's'} below 4.5:1, the minimum for normal-size text.${worst === 'warn' ? ' Readable only as large text.' : ''}`, items))
    }
  }
  return rows
}

// Blog posts on disk, with the same rules the build uses (src/blog/core.js)
export function readBlog({ root, site, core, now = new Date() }) {
  const out = { pages: 0, all: [], published: [] }
  if (!core) return out
  for (const p of site.pages || []) {
    if (p.view !== 'blog') continue
    out.pages++
    const folder = core.folderFor(p)
    const dir = path.join(root, 'src/content', folder)
    if (!fs.existsSync(dir)) continue
    for (const fileName of fs.readdirSync(dir).filter((f) => f.endsWith('.md')).sort()) {
      const raw = fs.readFileSync(path.join(dir, fileName), 'utf8')
      const post = core.postFromFile(fileName, raw)
      const hidden = core.hiddenReason(post, now)
      const b = { post, data: core.parseFrontmatter(raw).data, hidden, fileName, file: `src/content/${folder}/${fileName}`, route: `/${p.slug}/${post.slug}` }
      out.all.push(b)
      if (!hidden) out.published.push(b)
    }
  }
  return out
}

// ---- prerendered HTML (build) ----
const decode = (s) => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>')
const attr = (tag, name) => {
  const m = tag.match(new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i'))
  return m ? decode(m[1] ?? m[2] ?? m[3] ?? '') : null
}

// Addresses made after the build and served by the web server, so they aren't
// pages or files while the check runs: a module's own feed (the podcast
// module's `publish: { path }`). Only when package.json really makes it;
// otherwise a link to it is broken, and should say so.
export function servedLater(root, moduleDefaults = {}) {
  let scripts = ''
  try { scripts = Object.values(JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).scripts || {}).join('\n') } catch { /* no package.json */ }
  return Object.entries(moduleDefaults)
    .filter(([name, d]) => typeof d?.publish?.path === 'string' && scripts.includes(`${name}/publish.mjs`))
    .map(([, d]) => '/' + d.publish.path.replace(/^\/+|\/+$/g, ''))
}

export function readBuiltPages(outDir, { siteUrl = '' } = {}) {
  const known = new Set(['/'])
  const htmlFiles = []
  const walk = (dir, rel) => {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const r = rel + '/' + ent.name
      if (ent.isDirectory()) walk(path.join(dir, ent.name), r)
      else {
        known.add(r)
        if (ent.name === 'index.html') { known.add(rel || '/'); htmlFiles.push([rel || '/', path.join(dir, ent.name)]) }
      }
    }
  }
  if (!fs.existsSync(outDir)) return null
  walk(outDir, '')
  let origin = ''
  try { origin = new URL(siteUrl).origin } catch {}

  const pages = []
  for (const [route, file] of htmlFiles) {
    const html = fs.readFileSync(file, 'utf8')
    // the bare app shell (an empty #app) isn't a prerendered page
    if (!/<div id="app"/i.test(html) || /<div id="app"[^>]*>\s*<\/div>/i.test(html)) continue
    const body = html.slice(html.search(/<body/i))
    const images = [...body.matchAll(/<img\b[^>]*>/gi)].map(([tag]) => ({
      src: attr(tag, 'src') || '', alt: attr(tag, 'alt'),
      decorative: attr(tag, 'aria-hidden') === 'true' || /^(presentation|none)$/i.test(attr(tag, 'role') || ''),
    }))
    // resolved against a stand-in address when the site URL isn't set
    const here = origin || 'http://site.invalid'
    const imageFiles = [
      ...images.map((i) => i.src),
      ...[...body.matchAll(/<(?:img|source)\b[^>]*>/gi)].flatMap(([tag]) => srcsetUrls(attr(tag, 'srcset'))),
      ...[...body.matchAll(/<video\b[^>]*>/gi)].map(([tag]) => attr(tag, 'poster')),
      ...[...body.matchAll(/<[a-z][^>]*\sstyle\s*=[^>]*>/gi)].flatMap(([tag]) => styleUrls(attr(tag, 'style'))),
    ].map((s) => imagePath(s, here + route.replace(/\/*$/, '/'), [here])).filter(Boolean)
    const links = []
    for (const [tag] of body.matchAll(/<a\b[^>]*>/gi)) {
      let href = attr(tag, 'href')
      if (!href) continue
      if (origin && href.startsWith(origin)) href = href.slice(origin.length) || '/'
      if (href.startsWith('/') && !href.startsWith('//')) links.push(href)
    }
    const placeholders = [...new Set([...html.matchAll(/\/assets\/(ph-[a-z]+-\d{2})-[\w-]+\.(?:webp|png|jpe?g|svg)/g)].map((m) => m[1]))].sort()
    placeholders.push(...stockPlaceholders(body))
    pages.push({ route, title: decode(html.match(/<title>([^<]*)/i)?.[1] || ''), images, imageFiles, links, placeholders })
  }
  return { pages, known }
}
