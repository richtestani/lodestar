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
import { loadEnv } from 'vite'
import { siteRoutes } from '../../routes.mjs'

export function buildEnv(ctx, mode) {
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
    'GET context': async (ctx) => {
      const { site, routes } = await siteRoutes(ctx)
      return {
        routes: routes.map(({ path, title }) => ({ path, title })),
        seo: site.seo || {},
        brand: site.brand?.name || '',
        env: { production: buildEnv(ctx, 'production'), staging: buildEnv(ctx, 'staging') },
      }
    },
  },
}
