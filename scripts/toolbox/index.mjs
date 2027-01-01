// ============================================================
// toolbox/index.mjs — the dev-only toolbox at /__tools.
//
//   npm run dev, then open  http://localhost:5173/__tools
//
// One page with a sidebar of tools; each tool is a folder in
// toolbox/tools/ with a server.mjs (its API) and an index.html (its UI,
// shown in a frame). Registering a tool = one import in TOOLS below.
//
// An installed package can bring tools too: every
// src/modules/pro*/tools/<name>/server.mjs is picked up, and listed while
// its `when(ctx)` says so (the podcast tab only shows on a site with a
// podcast). They go through the same checks as the built-in ones.
//
// It exists only under `npm run dev`:
//   • apply() keeps it out of `vite build` and `vite preview`
//   • it switches itself off if NODE_ENV is production
//   • nothing in src/ imports it, so it can't end up in a bundle
// Off switch: `export const tools = false` in src/config/site.js
// (or LODESTAR_TOOLS=0 npm run dev). Off means /__tools doesn't exist.
//
// Who may use it: see security.mjs.
// ============================================================
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { checkRequest } from './security.mjs'
import { configEditor } from './config-edit.mjs'
import overview from './tools/overview/server.mjs'
import theme from './tools/theme/server.mjs'
import seo from './tools/seo/server.mjs'
import launch from './tools/launch/server.mjs'
import addons from './tools/addons/server.mjs'
import publish from './tools/publish/server.mjs'

const ROUTE = '/__tools'
const TOOLS = [overview, theme, addons, seo, launch, publish] // the first one is the landing page
const MAX_BODY = 1024 * 1024

const CORE_IDS = new Set(TOOLS.map((t) => t.id))
const read = (url) => fs.readFileSync(url, 'utf8')

export default function lodestarToolbox() {
  let root, logger, siteFile
  let enabled = true

  // src/config/site.js, re-imported only when the file changes (each
  // import of a new URL stays in Node's module cache for good)
  let siteCache = { mtime: 0, mod: null }
  async function site() {
    const mtime = fs.statSync(siteFile).mtimeMs
    if (!siteCache.mod || mtime !== siteCache.mtime) {
      siteCache = { mtime, mod: await import(pathToFileURL(siteFile).href + `?t=${mtime}`) }
    }
    return siteCache.mod
  }

  async function readSwitch() {
    if (/^(0|false|off|no)$/i.test(process.env.LODESTAR_TOOLS || '')) return false
    try { return (await site()).tools !== false } catch { return true }
  }

  const log = (msg) => logger.info(`\x1b[2m[tools]\x1b[0m ${msg}`, { timestamp: true })
  // what every tool handler gets; server is Vite's dev server
  const ctx = { get root() { return root }, server: null, site, log }
  ctx.config = configEditor(ctx)

  // ---- tools that came with an installed package
  const packCache = new Map() // server.mjs -> { mtime, tool, shown }
  const validTool = (t) => t && /^[a-z0-9-]+$/.test(t.id || '') && !CORE_IDS.has(t.id) && t.title && t.icon && t.page instanceof URL && t.api
  async function packTools() {
    const modules = path.join(root, 'src/modules')
    const dirs = (d) => { try { return fs.readdirSync(d, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name).sort() } catch { return [] } }
    const files = dirs(modules).filter((d) => d === 'pro' || d.startsWith('pro-'))
      .flatMap((d) => dirs(path.join(modules, d, 'tools')).map((t) => path.join(modules, d, 'tools', t, 'server.mjs')))
      .filter((f) => fs.existsSync(f))
    const out = []
    for (const file of files) {
      const mtime = fs.statSync(file).mtimeMs
      let entry = packCache.get(file)
      if (entry?.mtime !== mtime) {
        entry = { mtime, tool: null, shown: true }
        packCache.set(file, entry)
        try {
          const tool = (await import(pathToFileURL(file).href + `?t=${mtime}`)).default
          if (validTool(tool)) entry.tool = tool
          else log(`skipped ${path.relative(root, file)}: it needs an id of its own, title, icon, page and api`)
        } catch (err) { log(`couldn't load ${path.relative(root, file)}: ${err.message}`) }
      }
      if (entry.tool && !out.some((e) => e.tool.id === entry.tool.id)) out.push(entry)
    }
    return out
  }
  async function findTool(id) {
    return TOOLS.find((t) => t.id === id) || (await packTools()).find((e) => e.tool.id === id)?.tool
  }
  // the sidebar: Overview, the packages' tools, then the rest
  async function listedTools() {
    const extra = []
    for (const entry of await packTools()) {
      // a config that can't be read right now (half-typed) keeps the last answer
      if (entry.tool.when) try { entry.shown = !!(await entry.tool.when(ctx)) } catch {}
      if (entry.shown) extra.push(entry.tool)
    }
    return [TOOLS[0], ...extra, ...TOOLS.slice(1)]
  }

  const send = (res, code, body, type = 'application/json') => {
    head(res, code, type)
    res.end(type === 'application/json' ? JSON.stringify(body) : body)
  }
  function head(res, code, type) {
    res.statusCode = code
    res.setHeader('Content-Type', type)
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    // no other site may frame a toolbox page (clickjacking Save / Publish)
    res.setHeader('Content-Security-Policy', "frame-ancestors 'self'")
    res.setHeader('X-Frame-Options', 'SAMEORIGIN')
    res.setHeader('Referrer-Policy', 'same-origin')
  }

  async function readJson(req) {
    let size = 0
    const chunks = []
    for await (const chunk of req) {
      size += chunk.length
      if (size > MAX_BODY) throw Object.assign(new Error('request body too large'), { status: 413 })
      chunks.push(chunk)
    }
    const text = Buffer.concat(chunks).toString('utf8')
    try { return text ? JSON.parse(text) : {} } catch { throw Object.assign(new Error('body is not valid JSON'), { status: 400 }) }
  }

  async function shellHtml() {
    let brand = ''
    try { brand = (await site()).brand?.name || '' } catch {}
    const data = {
      brand,
      tools: (await listedTools()).map(({ id, title, description, icon }) => ({ id, title, description, icon })),
    }
    // JSON inside <script>: escape < so no value can close the tag
    const json = JSON.stringify(data).replace(/</g, '\\u003c')
    return read(new URL('./shell.html', import.meta.url))
      .replace('<!--TOOLS-DATA-->', `<script id="tools-data" type="application/json">${json}</script>`)
  }

  return {
    name: 'lodestar-toolbox',
    // dev server only: never `vite build`, never `vite preview`
    apply: (_config, env) => env.command === 'serve' && !env.isPreview,

    async configResolved(config) {
      root = config.root
      logger = config.logger
      siteFile = path.join(root, 'src/config/site.js')
      if (config.isProduction) {
        enabled = false
        logger.warn('[tools] NODE_ENV is production, so the toolbox is off.')
        return
      }
      enabled = await readSwitch()
    },

    configureServer(server) {
      ctx.server = server
      // flip the off switch without restarting
      server.watcher.on('change', async (file) => {
        if (path.resolve(file) !== siteFile || server.config.isProduction) return
        const next = await readSwitch()
        if (next !== enabled) log(next ? `on at ${ROUTE}` : 'off (tools: false in src/config/site.js)')
        enabled = next
      })

      server.middlewares.use(async (req, res, next) => {
        if (!enabled) return next()
        const [url, query = ''] = (req.url || '').split('?')

        // old address of the theme editor
        if (url === '/__theme' || url === '/__theme/') {
          const p = new URLSearchParams(query).get('path')
          res.statusCode = 302
          res.setHeader('Location', `${ROUTE}/${p ? `?path=${encodeURIComponent(p)}` : ''}#theme`)
          return res.end()
        }
        if (url !== ROUTE && !url.startsWith(ROUTE + '/')) return next()

        const apiMatch = url.match(/^\/__tools\/api\/([a-z0-9-]+)\/([a-z0-9-]+)$/)
        const mutating = !['GET', 'HEAD'].includes(req.method)
        const denied = req.method === 'OPTIONS'
          ? { status: 403, error: 'The toolbox does not answer cross-origin requests.' }
          : checkRequest(req, { route: ROUTE, api: !!apiMatch, mutating })
        if (denied) {
          log(`refused ${req.method} ${url} from ${req.socket?.remoteAddress}: ${denied.error}`)
          return send(res, denied.status, { error: denied.error })
        }

        try {
          if (url === ROUTE || url === ROUTE + '/') return send(res, 200, await shellHtml(), 'text/html; charset=utf-8')
          if (url === ROUTE + '/client.js') return send(res, 200, read(new URL('./client.js', import.meta.url)), 'text/javascript; charset=utf-8')
          if (url === ROUTE + '/ui.css') return send(res, 200, read(new URL('./ui.css', import.meta.url)), 'text/css; charset=utf-8')

          if (apiMatch) {
            const handler = (await findTool(apiMatch[1]))?.api[`${req.method} ${apiMatch[2]}`]
            if (!handler) return send(res, 404, { error: 'no such tool action' })
            const body = mutating ? await readJson(req) : undefined
            const result = await handler(ctx, body)
            // a handler can stream text instead (Publish's live output)
            if (typeof result?.stream === 'function') {
              head(res, 200, 'text/plain; charset=utf-8')
              res.setHeader('X-Accel-Buffering', 'no')
              res.flushHeaders?.()
              await result.stream((chunk) => { if (!res.writableEnded && !res.destroyed) res.write(chunk) })
              return res.end()
            }
            return send(res, 200, result)
          }

          const pageMatch = url.match(/^\/__tools\/([a-z0-9-]+)\/?$/)
          const tool = pageMatch && await findTool(pageMatch[1])
          if (tool && !mutating) return send(res, 200, read(tool.page), 'text/html; charset=utf-8')

          // a tool's own static files (only the ones it lists in `assets`)
          const assetMatch = url.match(/^\/__tools\/([a-z0-9-]+)\/([\w.-]+)$/)
          const asset = assetMatch && !mutating && (await findTool(assetMatch[1]))?.assets?.[assetMatch[2]]
          if (asset) {
            const type = /\.m?js$/.test(assetMatch[2]) ? 'text/javascript' : /\.css$/.test(assetMatch[2]) ? 'text/css' : 'text/plain'
            return send(res, 200, read(asset), `${type}; charset=utf-8`)
          }

          return send(res, 404, { error: 'not found' })
        } catch (err) {
          return send(res, err.status || 500, { error: err.message })
        }
      })
      // Run ahead of Vite's own middleware, so Vite's CORS handler (which
      // approves preflights from any localhost port) never answers for
      // /__tools; the toolbox refuses those preflights itself.
      const stack = server.middlewares.stack
      stack.unshift(stack.pop())

      // add the toolbox address under Vite's own "Local:" line
      const printUrls = server.printUrls.bind(server)
      server.printUrls = () => {
        printUrls()
        const local = server.resolvedUrls?.local?.[0]
        if (enabled && local) {
          logger.info(`  \x1b[32m➜\x1b[0m  \x1b[1mTools\x1b[0m:   \x1b[36m${local.replace(/\/$/, '')}${ROUTE}\x1b[0m \x1b[2m(this computer only)\x1b[0m`)
        }
      }
    },
  }
}
