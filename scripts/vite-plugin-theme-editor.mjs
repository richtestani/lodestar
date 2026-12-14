// ============================================================
// vite-plugin-theme-editor.mjs — a live color editor for the
// active theme's :root tokens. Dev server only; never in a build.
//
//   npm run dev, then open  http://localhost:5173/__theme
//
//   • left: every color token in the theme contract (_tokens.css),
//     plus any other color tokens the theme or overrides.css define
//   • right: the site itself in a frame; edits show instantly
//   • Save writes only what differs from the theme into a marked
//     block at the end of src/themes/overrides.css, so the theme
//     file is never touched and switching themes keeps your brand
//     colors (same as hand-editing overrides.css)
// ============================================================
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const ROUTE = '/__theme'
const BLOCK_START = '/* LODESTAR:THEME-EDITOR'
const BLOCK_END = '/* LODESTAR:THEME-EDITOR:END */'

// --name: value pairs inside :root { } blocks (comments stripped)
function rootTokens(css) {
  const out = {}
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, '')
  for (const block of clean.matchAll(/:root\s*\{([^}]*)\}/g)) {
    for (const m of block[1].matchAll(/--([\w-]+)\s*:\s*([^;]+);?/g)) out[m[1]] = m[2].trim()
  }
  return out
}

// Split overrides.css into the editor's block and everything else
function splitOverrides(css) {
  const s = css.indexOf(BLOCK_START)
  const e = css.indexOf(BLOCK_END)
  if (s === -1 || e === -1 || e < s) return { outside: css, block: '' }
  return {
    outside: css.slice(0, s) + css.slice(e + BLOCK_END.length),
    block: css.slice(s, e + BLOCK_END.length),
  }
}

const norm = (v) => String(v ?? '').trim().replace(/\s+/g, ' ').toLowerCase()
const SAFE_NAME = /^[a-z0-9][a-z0-9-]*$/i
const SAFE_VALUE = /^[^;{}<>]*$/

export default function lodestarThemeEditor() {
  let root, themesDir, siteFile, overridesFile, logger

  async function activeTheme() {
    const mod = await import(pathToFileURL(siteFile).href + `?t=${Date.now()}`)
    return mod.theme
  }

  async function state() {
    const theme = await activeTheme()
    const themeCss = fs.readFileSync(path.join(themesDir, `${theme}.css`), 'utf8')
    const overrides = fs.existsSync(overridesFile) ? fs.readFileSync(overridesFile, 'utf8') : ''
    const { outside, block } = splitOverrides(overrides)
    return {
      theme,
      themeTokens: rootTokens(themeCss),
      // overrides.css lines you wrote by hand (outside the editor's block)
      handTokens: rootTokens(outside),
      editorTokens: rootTokens(block),
    }
  }

  // tokens: the full set of values the editor wants ('' = leave unset)
  async function save(tokens) {
    const s = await state()
    const base = { ...s.themeTokens, ...s.handTokens }
    const lines = []
    for (const [name, value] of Object.entries(tokens)) {
      if (!SAFE_NAME.test(name) || !SAFE_VALUE.test(value) || value.includes('*/')) {
        throw new Error(`refusing to write --${name}: ${value}`)
      }
      if (value === '' && base[name] === undefined) continue
      if (norm(value) === norm(base[name])) continue
      lines.push(`  --${name}: ${value || 'initial'};`)
    }
    const overrides = fs.existsSync(overridesFile) ? fs.readFileSync(overridesFile, 'utf8') : ''
    let { outside } = splitOverrides(overrides)
    outside = outside.replace(/\s+$/, '') + '\n'
    const block = lines.length
      ? `\n${BLOCK_START} — written by the theme editor (${ROUTE} in dev).\n` +
        `   Safe to edit by hand; the editor rewrites only this block. */\n` +
        `:root {\n${lines.join('\n')}\n}\n${BLOCK_END}\n`
      : ''
    fs.writeFileSync(overridesFile, outside + block)
    logger.info(`[lodestar] theme editor saved ${lines.length} token(s) to src/themes/overrides.css`, { timestamp: true })
    return state()
  }

  const send = (res, code, body, type = 'application/json') => {
    res.statusCode = code
    res.setHeader('Content-Type', type)
    res.setHeader('Cache-Control', 'no-store')
    res.end(type === 'application/json' ? JSON.stringify(body) : body)
  }

  return {
    name: 'lodestar-theme-editor',
    apply: 'serve',

    configResolved(config) {
      root = config.root
      themesDir = path.join(root, 'src/themes')
      siteFile = path.join(root, 'src/config/site.js')
      overridesFile = path.join(themesDir, 'overrides.css')
      logger = config.logger
    },

    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const url = (req.url || '').split('?')[0]
        if (url !== ROUTE && url !== ROUTE + '/' && !url.startsWith(ROUTE + '/api/')) return next()
        try {
          if (url === ROUTE || url === ROUTE + '/') {
            const html = fs.readFileSync(new URL('./theme-editor.html', import.meta.url), 'utf8')
            return send(res, 200, html, 'text/html; charset=utf-8')
          }
          if (url === ROUTE + '/api/state' && req.method === 'GET') return send(res, 200, await state())
          if (url === ROUTE + '/api/save' && req.method === 'POST') {
            let body = ''
            for await (const chunk of req) body += chunk
            const { tokens } = JSON.parse(body || '{}')
            return send(res, 200, await save(tokens || {}))
          }
          return send(res, 404, { error: 'not found' })
        } catch (err) {
          return send(res, 500, { error: err.message })
        }
      })

      // add the editor's address under Vite's own "Local:" line
      const printUrls = server.printUrls.bind(server)
      server.printUrls = () => {
        printUrls()
        const local = server.resolvedUrls?.local?.[0]
        if (local) logger.info(`  \x1b[32m➜\x1b[0m  \x1b[1mTheme\x1b[0m:   \x1b[36m${local.replace(/\/$/, '')}${ROUTE}\x1b[0m`)
      }
    },
  }
}
