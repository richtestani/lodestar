// ============================================================
// router/index.js — builds routes from site.config.pages.
// Each page declares a `view`:
//   'home'    → HomeView (renders site.homeSections)
//   'page'    → PageView (prose: eyebrow/title/body/cta)
//   'contact' → ContactView (a form page — contact, booking, quotes…)
//   'rows'    → RowsPageView (an ordered list of rows, each row with
//               1-3 columns of modules — replaces the old 'sections'
//               view / ModuleView.vue)
//   'collection' → CollectionView (index, e.g. /shop) +
//                  CollectionItemView (one item, e.g. /shop/:itemSlug) —
//                  two routes from one page entry. See config/pages/
//                  for the shape (indexSections/itemSections/items).
//                  With `categories`, one more per category
//                  (/shop/shirts) — see collections/core.js.
//   'blog'       → BlogView (index, e.g. /blog) + BlogPostView (one post,
//                  e.g. /blog/:postSlug). Posts are .md files in
//                  src/content/<folder>/ — see config/pages/blog.js.
//   'docs'       → only the menu entry (config/pages/docs.js). The /docs/*
//                  routes come from src/docs/registry.js — see docRoutes below.
// History mode needs the .htaccess (Apache) or Nginx try_files
// rule from /deploy when you go live.
// Also applies each page's title/meta/OG tags on navigation — see
// composables/useSeo.js and the `seo` field on each page (and each
// collection item) in site.config.js.
// ============================================================
import { createRouter, createWebHistory } from 'vue-router'
import { site } from '@/site.config.js'
import { applySeo, applyNotFoundSeo } from '@/composables/useSeo.js'
import HomeView           from '@/views/HomeView.vue'
import ContactView        from '@/views/ContactView.vue'
import PageView           from '@/views/PageView.vue'
import RowsPageView       from '@/views/RowsPageView.vue'
import CollectionView     from '@/views/CollectionView.vue'
import CollectionItemView from '@/views/CollectionItemView.vue'
import BlogView           from '@/views/BlogView.vue'
import BlogPostView       from '@/views/BlogPostView.vue'
import { posts as blogPosts } from 'virtual:lodestar-blog'
import { folderFor } from '@/blog/core.js'
import { categoriesOf, categorySeo } from '@/collections/core.js'
import NotFoundView       from '@/views/NotFoundView.vue'
import { docsRegistry } from '@/docs/registry'
import DocLayout from '@/layouts/DocLayout.vue'

const viewMap = { home: HomeView, contact: ContactView, page: PageView, rows: RowsPageView }

function propsFor(page) {
  if (page.view === 'page') return { content: page.content } // prose page
  if (page.view === 'rows') return { rows: page.rows }        // row/column page
  if (page.view === 'contact') return { page }                // form page — copy + form config
  return false
}

const docRoutes = docsRegistry.map((doc) => ({
  path: doc.path,
  name: `doc-${doc.slug}`,
  component: doc.component,
  meta: { title: doc.title },
}))

const routes = []
for (const page of site.pages) {
  if (page.view === 'docs') continue // routed below, from the .md files
  const name = page.slug || 'home'
  if (page.view === 'collection') {
    routes.push({ path: '/' + page.slug, name, component: CollectionView, props: { page } })
    // ahead of :itemSlug, and matched first because they're exact
    for (const category of categoriesOf(page)) {
      routes.push({ path: category.path, name: `${name}-category-${category.slug}`, component: CollectionView, props: { page, category }, meta: { seo: categorySeo(page, category) } })
    }
    routes.push({
      path: '/' + page.slug + '/:itemSlug',
      name: name + '-item',
      component: CollectionItemView,
      props: route => ({ page, itemSlug: route.params.itemSlug }),
    })
  } else if (page.view === 'blog') {
    routes.push({ path: '/' + page.slug, name, component: BlogView, props: { page } })
    routes.push({
      path: '/' + page.slug + '/:postSlug',
      name: name + '-post',
      component: BlogPostView,
      props: route => ({ page, postSlug: route.params.postSlug }),
    })
  } else {
    routes.push({ path: '/' + page.slug, name, component: viewMap[page.view] || PageView, props: propsFor(page) })
  }
}

// docs section — one route per markdown file in src/content/docs/.
// Only registered when there's at least one doc, so a site without docs
// has no /docs at all (it falls through to the catch-all below).
if (docsRegistry.length) {
  routes.push({
    path: '/docs',
    component: DocLayout,
    redirect: docsRegistry[0].path,
    children: docRoutes,
  })
}

// Catch-all → Not Found page (must stay last, after all real routes).
// The build also saves it as public/404.html; see scripts/prerender.mjs.
routes.push({ path: '/:pathMatch(.*)*', name: 'not-found', component: NotFoundView })

// In-page links (`/#services`) scroll to the element with that id, smoothly
// unless the visitor prefers reduced motion, landing below the fixed header.
// Back/forward restores the previous position; anything else starts at top.
// A change to the query alone (a list's filters) stays where it is.
// Coming from another page, the target may not be rendered yet, so this
// waits up to ~1.5s for it before giving up and scrolling to the top.
function scrollBehavior(to, from, savedPosition) {
  if (savedPosition) return savedPosition
  if (!to.hash) return to.path === from.path && to.fullPath !== from.fullPath && !from.hash ? false : { top: 0 }

  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  const behavior = reduce ? 'auto' : 'smooth'
  const offset = () => (document.getElementById('main-nav')?.offsetHeight || 0) + 16

  return new Promise((resolve) => {
    const started = performance.now()
    const look = () => {
      let el = null
      try { el = document.querySelector(to.hash) } catch { /* not a valid selector */ }
      if (el) return resolve({ el: to.hash, top: offset(), behavior })
      if (performance.now() - started > 1500) return resolve({ top: 0 })
      requestAnimationFrame(look)
    }
    look()
  })
}

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes,
  scrollBehavior,
})

// Dev-only hint: a nav link or page that lands on Not Found is usually a
// slug mismatch in config/, not a missing page.
router.beforeEach((to) => {
  if (import.meta.env.DEV && to.name === 'not-found') {
    console.warn(`[router] No page matches "${to.fullPath}", showing Not Found. If it should exist, check the slugs in src/config/.`)
  }
})

// Keep <title>, meta description, and OG/Twitter tags in sync with
// the page navigated to — see composables/useSeo.js.
router.afterEach(to => {
  if (to.name === 'not-found') {
    applyNotFoundSeo()
    return
  }
  if (to.meta.seo) return applySeo(to.meta.seo) // a collection's category
  const routeName = String(to.name || '')
  const doc = docsRegistry.find(d => `doc-${d.slug}` === routeName)
  if (doc) {
    applySeo({ slug: doc.path.slice(1), name: doc.title, seo: { description: doc.description } })
    return
  }
  if (routeName.endsWith('-post')) {
    const blog = site.pages.find(p => (p.slug || 'home') === routeName.slice(0, -5) && p.view === 'blog')
    const post = blog && (blogPosts[folderFor(blog)] || []).find(p => p.slug === to.params.postSlug)
    // no post → BlogPostView shows Not Found and sets its SEO
    if (post) applySeo({ slug: `${blog.slug}/${post.slug}`, name: post.title, seo: { description: post.description } })
    return
  }
  if (routeName.endsWith('-item')) {
    const collection = site.pages.find(p => (p.slug || 'home') === routeName.slice(0, -5) && p.view === 'collection')
    const item = collection?.items?.find(i => i.slug === to.params.itemSlug)
    if (collection && item) {
      applySeo({
        slug: `${collection.slug}/${item.slug}`,
        name: item.name,
        seo: item.seo || { description: item.description },
      })
      return
    }
  }
  applySeo(site.pages.find(p => (p.slug || 'home') === to.name))
})

export default router
