// ============================================================
// SEO tool — reviews any page as the browser actually rendered it.
//
// The page itself is read in the browser (the tool loads it in a
// frame and inspects the live DOM after the app has mounted and
// useSeo.js has run). This file only supplies what the browser can't
// know: the list of routes, and the values the build will use from
// .env.production / .env.staging (VITE_SITE_URL, VITE_ROBOTS), which
// dev mode doesn't load.
// ============================================================
import fs from 'node:fs'
import path from 'node:path'
import { loadEnv } from 'vite'

// Same route rules as scripts/prerender.mjs: every page, one route per
// collection item, blog post and Markdown doc.
async function routes(ctx) {
  const { site } = await ctx.server.ssrLoadModule('/src/site.config.js')
  const list = []
  const add = (p, title) => { if (!list.some((r) => r.path === p)) list.push({ path: p, title }) }
  for (const p of site.pages || []) {
    add(p.slug ? '/' + p.slug : '/', p.name || p.slug || 'Home')
    if (p.view === 'collection') {
      for (const item of p.items || []) if (item.slug) add(`/${p.slug}/${item.slug}`, `${p.name} › ${item.name || item.slug}`)
    }
  }
  // Blog posts: every .md in the blog's folder. Drafts and scheduled posts
  // render in dev, so they're listed too, marked.
  const blogPages = (site.pages || []).filter((p) => p.view === 'blog')
  if (blogPages.length) {
    const core = await ctx.server.ssrLoadModule('/src/blog/core.js')
    for (const p of blogPages) {
      const dir = path.join(ctx.root, 'src/content', core.folderFor(p))
      if (!fs.existsSync(dir)) continue
      const posts = fs.readdirSync(dir).filter((f) => f.endsWith('.md'))
        .map((f) => core.postFromFile(f, fs.readFileSync(path.join(dir, f), 'utf8')))
      for (const post of core.sortPosts(posts)) {
        const hidden = core.hiddenReason(post)
        add(`/${p.slug}/${post.slug}`, `${p.name} › ${post.title}${hidden ? ` (${hidden})` : ''}`)
      }
    }
  }
  const docsDir = path.join(ctx.root, 'src/content/docs')
  if (fs.existsSync(docsDir)) {
    for (const f of fs.readdirSync(docsDir).sort()) if (f.endsWith('.md')) add(`/docs/${f.slice(0, -3)}`, `Docs › ${f.slice(0, -3)}`)
  }
  return { routes: list, seo: site.seo || {}, brand: site.brand?.name || '' }
}

function buildEnv(ctx, mode) {
  const e = loadEnv(mode, ctx.root, 'VITE_')
  return { siteUrl: (e.VITE_SITE_URL || '').trim().replace(/\/+$/, ''), robots: (e.VITE_ROBOTS || '').trim() }
}

export default {
  id: 'seo',
  title: 'SEO review',
  description: 'Title, description, social tags, headings and alt text for any page, read from the rendered page',
  icon: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="8.5" cy="8.5" r="5.5"/><path d="m12.6 12.6 4.4 4.4"/><path d="M6.3 8.6h4.4M6.3 6.6h3"/></svg>',
  page: new URL('./index.html', import.meta.url),
  api: {
    'GET context': async (ctx) => ({
      ...(await routes(ctx)),
      env: { production: buildEnv(ctx, 'production'), staging: buildEnv(ctx, 'staging') },
    }),
  },
}
