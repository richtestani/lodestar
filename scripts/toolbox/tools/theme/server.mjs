// ============================================================
// Theme tool — live color editor for the active theme's :root tokens.
//
//   • every color token in the theme contract (_tokens.css), plus any
//     other color tokens the theme or overrides.css define
//   • the site itself in a frame; edits show instantly
//   • Save writes only what differs from the theme into a marked block
//     at the end of src/themes/overrides.css, so the theme file is never
//     touched and switching themes keeps your brand colors
// ============================================================
import fs from 'node:fs'
import path from 'node:path'
import { themeFile } from '../../../theme-files.mjs'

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
const SAFE_THEME = /^[a-z0-9][a-z0-9_-]*$/i

const files = (ctx) => {
  const themesDir = path.join(ctx.root, 'src/themes')
  return { overridesFile: path.join(themesDir, 'overrides.css') }
}
const bad = (msg) => Object.assign(new Error(msg), { status: 400 })
const read = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '')

async function state(ctx) {
  const { theme } = await ctx.site()
  if (!SAFE_THEME.test(String(theme))) throw new Error(`theme in src/config/site.js isn't a plain name: ${theme}`)
  const file = themeFile(ctx.root, theme)
  if (!file) throw new Error(`no theme file for "${theme}"`)
  const { overridesFile } = files(ctx)
  const { outside, block } = splitOverrides(read(overridesFile))
  return {
    theme,
    themeTokens: rootTokens(fs.readFileSync(file, 'utf8')),
    handTokens: rootTokens(outside), // overrides.css lines written by hand (outside the editor's block)
    editorTokens: rootTokens(block),
  }
}

// tokens: the full set of values the editor wants ('' = leave unset)
async function save(ctx, { tokens } = {}) {
  if (!tokens || typeof tokens !== 'object' || Array.isArray(tokens)) throw bad('expected { tokens: { name: value } }')
  const s = await state(ctx)
  const base = { ...s.themeTokens, ...s.handTokens }
  const lines = []
  for (const [name, raw] of Object.entries(tokens)) {
    const value = String(raw ?? '')
    if (!SAFE_NAME.test(name) || !SAFE_VALUE.test(value) || value.includes('*/')) {
      throw bad(`refusing to write --${name}: ${value}`)
    }
    if (value === '' && base[name] === undefined) continue
    if (norm(value) === norm(base[name])) continue
    lines.push(`  --${name}: ${value || 'initial'};`)
  }
  const { overridesFile } = files(ctx)
  let { outside } = splitOverrides(read(overridesFile))
  outside = outside.replace(/\s+$/, '') + '\n'
  const block = lines.length
    ? `\n${BLOCK_START} — written by the theme editor (/__tools in dev).\n` +
      `   Safe to edit by hand; the editor rewrites only this block. */\n` +
      `:root {\n${lines.join('\n')}\n}\n${BLOCK_END}\n`
    : ''
  fs.writeFileSync(overridesFile, outside + block)
  ctx.log(`theme: saved ${lines.length} token(s) to src/themes/overrides.css`)
  return state(ctx)
}

export default {
  id: 'theme',
  title: 'Theme',
  description: 'Edit theme colors live, check contrast, save to overrides.css',
  icon: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M10 2.5a7.5 7.5 0 1 0 0 15c1 0 1.6-.8 1.6-1.6 0-.5-.2-.8-.4-1.1-.3-.3-.4-.6-.4-1.1 0-.9.7-1.6 1.6-1.6h1.9a3.6 3.6 0 0 0 3.6-3.6C17.9 5.4 14.4 2.5 10 2.5Z"/><circle cx="6.2" cy="9.2" r=".9" fill="currentColor" stroke="none"/><circle cx="8.6" cy="6" r=".9" fill="currentColor" stroke="none"/><circle cx="12.4" cy="6" r=".9" fill="currentColor" stroke="none"/></svg>',
  page: new URL('./index.html', import.meta.url),
  api: {
    'GET state': (ctx) => state(ctx),
    'POST save': (ctx, body) => save(ctx, body),
  },
}
