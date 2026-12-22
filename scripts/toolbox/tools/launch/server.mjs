// ============================================================
// Launch check tool — the same checks `npm run build` prints at the
// end (scripts/launch-check.mjs), run live against the dev server.
//
// This file runs the config and file checks (scripts/launch-check/
// index.mjs) and lists the routes. The page checks (placeholders, alt
// text, internal links) run in the browser: the tool visits each page
// in a hidden frame and feeds what it finds to scripts/launch-check/
// rules.mjs, the same rules the build uses on the prerendered HTML.
// ============================================================
import fs from 'node:fs'
import path from 'node:path'
import { staticRows, readBlog } from '../../../launch-check/index.mjs'
import { siteRoutes } from '../../routes.mjs'
import { buildEnv } from '../seo/server.mjs'

// The last full run, kept between dev-server restarts (node_modules/.cache
// is never committed). The Overview reads it instead of crawling again.
const cacheFile = (ctx) => path.join(ctx.root, 'node_modules/.cache/lodestar-tools/launch-check.json')
export function savedRun(ctx) {
  try { return JSON.parse(fs.readFileSync(cacheFile(ctx), 'utf8')) } catch { return null }
}
function saveRun(ctx, body) {
  const { rows, summary, pages } = body || {}
  if (!Array.isArray(rows) || !summary || !Array.isArray(pages)) throw Object.assign(new Error('expected { rows, summary, pages }'), { status: 400 })
  fs.mkdirSync(path.dirname(cacheFile(ctx)), { recursive: true })
  fs.writeFileSync(cacheFile(ctx), JSON.stringify({ at: new Date().toISOString(), rows, summary, pages }))
  return { ok: true }
}

// In dev, vite-imagetools serves images at hashed URLs (/@imagetools/3319…),
// so a placeholder's file name isn't in the page. Ask Vite what URL each
// placeholder gets, so the browser side can recognize them.
async function placeholderUrls(ctx) {
  const dir = path.join(ctx.root, 'src/assets/placeholders')
  if (!fs.existsSync(dir)) return {}
  const out = {}
  for (const f of fs.readdirSync(dir).filter((x) => /^ph-[a-z]+-\d{2}\.(webp|png|jpe?g|svg)$/.test(x))) {
    try {
      const r = await ctx.server.transformRequest(`/src/assets/placeholders/${f}?import&url&no-inline`)
      const url = r?.code?.match(/export default "([^"]+)"/)?.[1]
      if (url) out[url] = f.replace(/\.\w+$/, '')
    } catch {}
  }
  return out
}

export default {
  id: 'launch',
  title: 'Launch check',
  description: 'Pass/warn/fail for everything to fix before a site goes live',
  icon: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5.5 5.5 7 8 4.5"/><path d="M4 10.5 5.5 12 8 9.5"/><path d="M4 15.5 5.5 17 8 14.5"/><path d="M10.5 6h6M10.5 11h6M10.5 16h6"/></svg>',
  page: new URL('./index.html', import.meta.url),
  // served at /__tools/launch/<name>, so the browser runs the build's own rules
  assets: {
    'rules.mjs': new URL('../../../launch-check/rules.mjs', import.meta.url),
    'crawl.mjs': new URL('./crawl.mjs', import.meta.url), // also used by Publish
  },
  api: {
    'GET saved': (ctx) => ({ run: savedRun(ctx) }),
    'POST save': (ctx, body) => saveRun(ctx, body),
    'GET static': async (ctx) => {
      const { site, core, routes, generated } = await siteRoutes(ctx)
      const blog = readBlog({ root: ctx.root, site, core })
      return {
        rows: staticRows({ root: ctx.root, site, env: buildEnv(ctx, 'production'), blog }),
        routes, generated, placeholders: await placeholderUrls(ctx),
      }
    },
  },
}
