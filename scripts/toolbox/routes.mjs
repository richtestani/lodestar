// ============================================================
// toolbox/routes.mjs — every route the site has, for tools that
// visit pages (SEO review's page picker, Launch check's crawl).
// Same rules as scripts/prerender.mjs: every page, one route per
// collection category and item, blog post and Markdown doc. Drafts and scheduled
// posts render in dev, so they're listed too, with `hidden` set.
// ============================================================
import fs from 'node:fs'
import path from 'node:path'
import { servedLater } from '../launch-check/index.mjs'
import { categoriesOf } from '../../src/collections/core.js'

export async function siteRoutes(ctx) {
  const { site, moduleDefaults } = await ctx.server.ssrLoadModule('/src/site.config.js')
  const routes = []
  const add = (p, title, hidden = '') => { if (!routes.some((r) => r.path === p)) routes.push({ path: p, title, hidden }) }
  for (const p of site.pages || []) {
    add(p.slug ? '/' + p.slug : '/', p.name || p.slug || 'Home')
    if (p.view === 'collection') {
      for (const c of categoriesOf(p)) add(c.path, `${p.name} › ${c.name}`)
      for (const item of p.items || []) if (item.slug) add(`/${p.slug}/${item.slug}`, `${p.name} › ${item.name || item.slug}`)
    }
  }
  let core = null
  const blogPages = (site.pages || []).filter((p) => p.view === 'blog')
  if (blogPages.length && fs.existsSync(path.join(ctx.root, 'src/blog/core.js'))) {
    core = await ctx.server.ssrLoadModule('/src/blog/core.js')
    for (const p of blogPages) {
      const dir = path.join(ctx.root, 'src/content', core.folderFor(p))
      if (!fs.existsSync(dir)) continue
      const posts = fs.readdirSync(dir).filter((f) => f.endsWith('.md'))
        .map((f) => core.postFromFile(f, fs.readFileSync(path.join(dir, f), 'utf8')))
      for (const post of core.sortPosts(posts)) {
        const hidden = core.hiddenReason(post)
        add(`/${p.slug}/${post.slug}`, `${p.name} › ${post.title}${hidden ? ` (${hidden})` : ''}`, hidden)
      }
    }
  }
  const docsDir = path.join(ctx.root, 'src/content/docs')
  if (fs.existsSync(docsDir)) {
    for (const f of fs.readdirSync(docsDir).sort()) if (f.endsWith('.md')) add(`/docs/${f.slice(0, -3)}`, `Docs › ${f.slice(0, -3)}`)
  }
  // files the build writes that don't exist in dev
  const generated = ['/robots.txt', '/sitemap.xml', '/404.html', ...blogPages.map((p) => `/${p.slug}/feed.xml`), ...servedLater(ctx.root, moduleDefaults)]
  return { site, core, routes, generated }
}
