// ============================================================
// blog/core.js — the rules for blog posts, shared by the browser
// (views), the Vite plugin (scripts/vite-plugin-blog.mjs) and the
// build's prerender step (scripts/prerender.mjs). Plain ESM with no
// imports and no Vite features, so plain Node can load it too.
// ============================================================

// Frontmatter is simple `key: value` lines (same parser idea as docs).
// true/false become booleans, whole numbers become numbers.
export function parseFrontmatter(raw) {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/)
  if (!match) return { data: {}, content: raw }
  const [, block, content] = match
  const data = {}
  for (const line of block.split(/\r?\n/)) {
    const m = line.match(/^(\w+):\s*(.*)$/)
    if (!m) continue
    const value = m[2].trim().replace(/^["']|["']$/g, '')
    data[m[1]] = value === 'true' ? true : value === 'false' ? false : /^\d+$/.test(value) ? Number(value) : value
  }
  return { data, content }
}

// `date: 2026-12-20` means that day in the local time zone, not UTC
// (new Date('2026-12-20') is UTC midnight, which shows as Dec 19 in
// the Americas). A time (`2026-12-20 09:00`) or a full ISO string with
// an offset (`2026-12-20T09:00-05:00`) works too.
export function parseDate(value) {
  if (!value) return null
  const s = String(value).trim()
  const d = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{1,2}):(\d{2}))?$/)
  const date = d ? new Date(+d[1], +d[2] - 1, +d[3], +(d[4] || 0), +(d[5] || 0)) : new Date(s)
  return isNaN(date) ? null : date
}

// Why a post isn't public yet: 'draft', 'scheduled', or '' (it's live).
export function hiddenReason(post, now = new Date()) {
  if (post.draft === true) return 'draft'
  const date = parseDate(post.date)
  if (date && date > now) return 'scheduled'
  return ''
}

export function readingMinutes(markdown) {
  const words = markdown.replace(/```[\s\S]*?```/g, ' ').split(/\s+/).filter(Boolean).length
  return Math.max(1, Math.round(words / 225))
}

// One post's metadata from its file name and raw contents.
export function postFromFile(fileName, raw) {
  const { data, content } = parseFrontmatter(raw)
  const slug = fileName.replace(/\.md$/, '')
  return {
    slug,
    title: data.title || slug.replace(/-/g, ' '),
    date: data.date ? String(data.date) : '',
    description: data.description || '',
    image: data.image || '',
    imageAlt: data.imageAlt || '',
    draft: data.draft === true,
    minutes: readingMinutes(content),
  }
}

// Newest first; undated posts sink to the bottom.
export function sortPosts(posts) {
  return posts.sort((a, b) => (parseDate(b.date)?.getTime() || 0) - (parseDate(a.date)?.getTime() || 0))
}

// The blog's content folder: `folder` on the page, else its slug.
export const folderFor = (page) => page.folder || page.slug

export function formatDate(value, locale = 'en-US') {
  const date = parseDate(value)
  return date ? date.toLocaleDateString(locale, { year: 'numeric', month: 'long', day: 'numeric' }) : ''
}
