// ============================================================
// Served at /__tools/launch/crawl.mjs — runs the full launch check
// from a toolbox page: config checks from the server, then every page
// visited in a hidden frame and judged by the build's own rules.
// Used by the Launch check tool and by Publish (before you confirm).
// Needs /__tools/client.js on the page.
// ============================================================
import { pageRows, sortRows, summarize, normPath, PLACEHOLDER_RE, stockPlaceholders, imagePath, srcsetUrls, styleUrls } from './rules.mjs'

function extract(f, route, placeholderMap) {
  const doc = f.contentDocument, win = f.contentWindow
  const images = [...doc.body.querySelectorAll('img')].map((img) => ({
    src: img.currentSrc || img.getAttribute('src') || '', alt: img.getAttribute('alt'),
    decorative: img.getAttribute('aria-hidden') === 'true' || /^(presentation|none)$/i.test(img.getAttribute('role') || ''),
  }))
  const all = (sel) => [...doc.body.querySelectorAll(sel)]
  const imageFiles = [
    ...all('img[src]').map((el) => el.getAttribute('src')),
    ...all('img[srcset], source[srcset]').flatMap((el) => srcsetUrls(el.getAttribute('srcset'))),
    ...all('video[poster]').map((el) => el.getAttribute('poster')),
    ...all('[style*="url("]').flatMap((el) => styleUrls(el.getAttribute('style'))),
  ].map((s) => imagePath(s, win.location.href, [location.origin])).filter(Boolean)
  const links = []
  for (const a of doc.body.querySelectorAll('a[href]')) {
    let u
    try { u = new URL(a.getAttribute('href'), win.location.href) } catch { continue }
    if (u.origin === location.origin && !u.pathname.startsWith('/__tools')) links.push(u.pathname + u.search)
  }
  // In dev, imagetools serves placeholders at hashed URLs; the server maps them back
  const html = doc.body.innerHTML
  const found = new Set([...html.matchAll(PLACEHOLDER_RE)].map((m) => m[1]))
  for (const [url, name] of Object.entries(placeholderMap)) if (html.includes(url)) found.add(name)
  const main = doc.querySelector('main') || doc.body
  const words = ((main.innerText || '').match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) || []).length
  return { route, title: doc.title, words, images, imageFiles, links, placeholders: [...[...found].sort(), ...stockPlaceholders(html)] }
}

function visit(f, route, placeholderMap) {
  return new Promise((resolve) => {
    let done = false, quiet, hard, obs
    const finish = () => {
      if (done) return
      done = true
      clearTimeout(quiet); clearTimeout(hard); obs?.disconnect()
      try { resolve(extract(f, route, placeholderMap)) } catch (e) { resolve({ route, images: [], imageFiles: [], links: [], placeholders: [], error: e.message }) }
    }
    f.onload = () => {
      // wait until the app has rendered: no DOM changes for 400ms (6s at most)
      obs = new MutationObserver(() => { clearTimeout(quiet); quiet = setTimeout(finish, 400) })
      obs.observe(f.contentDocument.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ['src', 'alt', 'href'] })
      quiet = setTimeout(finish, 700)
      hard = setTimeout(finish, 6000)
    }
    f.src = route
  })
}

// a link to a file (has an extension) that isn't a known route: ask the dev server
async function fileExists(p) {
  try {
    const res = await fetch(p, { method: 'HEAD', cache: 'no-store' })
    return res.ok && !/text\/html/.test(res.headers.get('content-type') || '')
  } catch { return false }
}

// onStatic(serverResult) once config checks are in; onProgress(i, total, path) per page
export async function runLaunchCheck({ onStatic, onProgress } = {}) {
  const S = await window.LodestarTools.get('launch', 'static')
  onStatic?.(S)
  const live = S.routes.filter((r) => !r.hidden)
  const f = document.createElement('iframe')
  f.setAttribute('aria-hidden', 'true')
  f.tabIndex = -1
  f.title = 'Launch check crawler'
  f.style.cssText = 'position:fixed;left:-20000px;top:0;width:1280px;height:900px;border:0'
  document.body.append(f)
  const pages = []
  try {
    for (const [i, r] of live.entries()) {
      onProgress?.(i, live.length, r.path)
      pages.push(await visit(f, r.path, S.placeholders || {}))
    }
  } finally { f.remove() }

  // Drafts and scheduled posts count as existing: in dev the blog lists and
  // links them, and the build drops those links along with the posts.
  const known = new Set([...S.routes.map((r) => normPath(r.path)), ...S.generated.map(normPath)])
  const unknownFiles = [...new Set(pages.flatMap((p) => p.links).map(normPath))]
    .filter((p) => !known.has(p) && /\.[a-z0-9]{2,5}$/i.test(p))
  for (const p of unknownFiles) if (await fileExists(p)) known.add(p)

  // images: the dev server answers a missing file with the app's HTML, not a 404
  const imageFiles = [...new Map(pages.flatMap((p) => p.imageFiles).map((u) => [normPath(u), u]))].filter(([p]) => !known.has(p))
  await Promise.all(imageFiles.map(async ([p, url]) => { if (await fileExists(url)) known.add(p) }))

  const rows = sortRows([...S.rows, ...pageRows(pages, { known })])
  const summary = summarize(rows)
  parent.postMessage({ type: 'lodestar-tools:badge', tool: 'launch', count: summary.fail }, location.origin)
  // saved for the Overview (and the site map): totals without crawling again
  const perPage = pages.map((p) => ({ route: p.route, title: p.title, words: p.words || 0, images: [...new Set((p.images || []).map((i) => i.src.split('?')[0]))] }))
  window.LodestarTools.post('launch', 'save', { rows, summary, pages: perPage }).catch(() => {})
  return { rows, summary, pages: live.length }
}
