// ============================================================
// launch-check/rules.mjs — the page checks, shared by the toolbox
// (runs in the browser on the live dev pages) and `npm run build`
// (runs in Node on the prerendered HTML). Plain ESM, no imports.
//
// A page, however it was read:
//   { route, title, images: [{ src, alt, decorative }],
//     imageFiles: ['/assets/team-a1B2c3.webp', …],   // on this site only (see imagePath)
//     links: ['/about', '/shop/mug#reviews', …],   // internal only
//     placeholders: ['ph-wide-01', 'picsum.photos/seed/x/400/400', …] }
// alt is null when the attribute is missing; decorative means
// aria-hidden / role="presentation" / role="none".
// ============================================================

// The order rows appear in, wherever they're shown
export const ORDER = [
  'site-url', 'robots', 'placeholders', 'missing-images', 'descriptions', 'alt-text', 'links',
  'contact-form', 'sample-posts', 'sample-contact', 'contrast',
]
export const STATUS_RANK = { fail: 3, warn: 2, info: 1, pass: 0 }

export const row = (id, label, status, detail, items = []) => ({ id, label, status, detail, items })

// Bundled placeholder file names, in dev URLs (/src/assets/placeholders/ph-wide-01.webp)
// and built ones (/assets/ph-wide-01-a1B2c3.webp)
export const PLACEHOLDER_RE = /\/(ph-[a-z]+-\d{2})(?:-[\w-]+)?\.(?:webp|png|jpe?g|svg)/g

// Placeholder photo services (picsum.photos/seed/team-1/400/400 and the like)
export const STOCK_PLACEHOLDER_RE = /https?:\/\/(?:[\w-]+\.)?(?:picsum\.photos|placehold\.co|placehold\.it|via\.placeholder\.com|placekitten\.com|dummyimage\.com|loremflickr\.com|source\.unsplash\.com|fakeimg\.pl|placeimg\.com)\/[^\s"'()<>]*/gi
// -> ['picsum.photos/seed/team-1/400/400', …] found anywhere in the page's HTML
export function stockPlaceholders(html) {
  return [...new Set([...String(html).matchAll(STOCK_PLACEHOLDER_RE)].map((m) => m[0].replace(/^https?:\/\//, '').replace(/&amp;/g, '&')))]
}

// '/about/', '/about?x#y' and '/about' are the same page
export function normPath(p) {
  let s = String(p || '').split('#')[0].split('?')[0]
  try { s = decodeURI(s) } catch {}
  if (s.length > 1) s = s.replace(/\/+$/, '')
  return s || '/'
}

// Every image a page loads: <img> src and srcset, <picture> sources, video
// posters and inline CSS backgrounds. These two pull the URLs out of a
// srcset and a style attribute.
export const srcsetUrls = (v) => String(v || '').split(/,\s+/).map((c) => c.trim().split(/\s+/)[0]).filter(Boolean)
export const styleUrls = (v) => [...String(v || '').matchAll(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^)'"]*))\s*\)/gi)].map((m) => (m[1] ?? m[2] ?? m[3] ?? '').trim()).filter(Boolean)

// An image URL as a path on this site, resolved the way a browser would from
// the page it's on. null for data: URIs and images on other sites, which
// aren't ours to check. origins: the addresses that count as this site.
export function imagePath(src, pageUrl, origins) {
  const s = String(src || '').trim()
  if (!s || s.startsWith('#')) return null
  let u
  try { u = new URL(s, pageUrl) } catch { return null }
  return /^https?:$/.test(u.protocol) && origins.includes(u.origin) ? u.pathname + u.search : null
}

const fileName = (src) => {
  const s = String(src || '').split('?')[0].split('#')[0]
  try { return decodeURIComponent(s.split('/').pop()) || s } catch { return s.split('/').pop() || s }
}

// pages: as above. known: Set of normalized paths that exist (pages and files).
export function pageRows(pages, { known }) {
  const rows = []

  // placeholders
  const ph = pages.filter((p) => p.placeholders?.length)
  const phNames = new Set(ph.flatMap((p) => p.placeholders))
  rows.push(ph.length
    ? row('placeholders', 'Placeholder images', 'fail',
      `${phNames.size} placeholder image${phNames.size === 1 ? '' : 's'} on ${ph.length} page${ph.length === 1 ? '' : 's'}. Replace them with real images.`,
      ph.map((p) => ({ text: p.placeholders.join(', '), route: p.route })))
    // (bundled ph-… files and photos from placeholder services like picsum.photos)
    : row('placeholders', 'Placeholder images', 'pass', 'None in use.'))

  // missing images (a file name with no match in src/assets/images/ goes
  // into the page as is, and 404s)
  const gone = []
  const files = new Set()
  for (const p of pages) {
    for (const target of new Set((p.imageFiles || []).map(normPath))) {
      files.add(target)
      if (!known.has(target)) gone.push({ text: fileName(target), route: p.route })
    }
  }
  const goneCount = new Set(gone.map((g) => g.text)).size
  rows.push(gone.length
    ? row('missing-images', 'Missing images', 'fail',
      `${goneCount} image${goneCount === 1 ? " isn't" : "s aren't"} on the site, so visitors see a broken or blank image. Add the file to src/assets/images/, or fix its name (capitals count).`, gone)
    : row('missing-images', 'Missing images', 'pass', files.size ? `${files.size} image file${files.size === 1 ? '' : 's'} in use, all found.` : 'No image files in use.'))

  // alt text
  const noAlt = []
  let total = 0
  for (const p of pages) {
    for (const img of p.images || []) {
      if (img.decorative) continue
      total++
      if (img.alt == null) noAlt.push({ text: fileName(img.src), route: p.route })
    }
  }
  rows.push(noAlt.length
    ? row('alt-text', 'Image alt text', 'fail',
      `${noAlt.length} image${noAlt.length === 1 ? ' has' : 's have'} no alt attribute. Describe the image, or use alt="" if it's decorative.`, noAlt)
    : row('alt-text', 'Image alt text', 'pass', total ? `All ${total} images have alt.` : 'No images found.'))

  // internal links
  const broken = []
  const seen = new Set()
  for (const p of pages) {
    for (const href of p.links || []) {
      const target = normPath(href)
      const key = p.route + ' ' + target
      if (seen.has(key)) continue
      seen.add(key)
      if (!known.has(target)) broken.push({ text: `→ ${target}`, route: p.route })
    }
  }
  const linkCount = new Set(pages.flatMap((p) => (p.links || []).map(normPath))).size
  if (broken.length) {
    rows.push(row('links', 'Internal links', 'fail',
      `${broken.length} link${broken.length === 1 ? ' goes' : 's go'} to a page or file that doesn't exist.`, broken))
  } else {
    rows.push(row('links', 'Internal links', 'pass', `${linkCount} internal link target${linkCount === 1 ? '' : 's'} across ${pages.length} page${pages.length === 1 ? '' : 's'}, all found.`))
  }
  return rows
}

// When pages couldn't be read at all (e.g. no prerendered HTML)
export function skippedPageRows(reason) {
  return [
    row('placeholders', 'Placeholder images', 'info', reason),
    row('missing-images', 'Missing images', 'info', reason),
    row('alt-text', 'Image alt text', 'info', reason),
    row('links', 'Internal links', 'info', reason),
  ]
}

export function sortRows(rows) {
  return [...rows].sort((a, b) => ORDER.indexOf(a.id) - ORDER.indexOf(b.id))
}

export function summarize(rows) {
  const n = (s) => rows.filter((r) => r.status === s).length
  return { fail: n('fail'), warn: n('warn'), pass: n('pass'), info: n('info') }
}
