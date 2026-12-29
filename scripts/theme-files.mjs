// ============================================================
// scripts/theme-files.mjs — where a theme's files are.
//
//   src/themes/<name>.css          a theme that ships with LodeStar, or your own
//   src/themes/pro-themes/<name>.css   a theme installed by lodestar-pro-themes
//                                  (any src/themes/pro/ or pro-*/ folder works)
//
// Next to either one, optional:
//   <name>.rules.css               CSS rules that restyle modules. Tokens alone
//                                  can't do that: module styles are scoped and
//                                  unlayered, so they beat anything in the theme
//                                  layer. Rules load unlayered, before custom.css.
//
// Fonts and labels come from src/themes/registry.js, then from
// the pro folder's own registry.js (PRO_THEMES) when it's there.
//
// Used by vite-plugin-theme.mjs, the toolbox and the launch check, so they
// all agree on which file a theme name means.
// ============================================================
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

// Files in src/themes/ that aren't selectable themes
const NOT_THEMES = new Set(['base', 'overrides', 'custom'])

export const isThemeName = (name) =>
  typeof name === 'string' && /^[a-z0-9][a-z0-9_-]*$/i.test(name) && !NOT_THEMES.has(name)

// src/themes first, then every installed pro folder (pro/, pro-*/)
export function themeDirs(root) {
  const base = path.join(root, 'src/themes')
  return [base, ...proDirs(base)]
}

// Folders a premium package installed into: pro/ and pro-*/. Also used by
// prerender.mjs, on src/modules.
export function proDirs(base) {
  if (!fs.existsSync(base)) return []
  return fs.readdirSync(base, { withFileTypes: true })
    .filter(d => d.isDirectory() && /^pro(-|$)/.test(d.name))
    .map(d => path.join(base, d.name))
    .sort().reverse() // pro-themes/ before pro/, so it wins over themes an older pro/ still has
}

// Full path of a theme's token file, or null. A theme in src/themes/ wins
// over a pro theme with the same name.
export function themeFile(root, name) {
  if (!isThemeName(name)) return null
  return themeDirs(root).map(d => path.join(d, `${name}.css`)).find(f => fs.existsSync(f)) || null
}

export function themeRulesFile(root, name) {
  const f = themeFile(root, name)
  return f && f.replace(/\.css$/, '.rules.css')
}

export function availableThemes(root) {
  const names = themeDirs(root)
    .filter(d => fs.existsSync(d))
    .flatMap(d => fs.readdirSync(d))
    .filter(f => f.endsWith('.css') && !f.endsWith('.rules.css') && !f.startsWith('_'))
    .map(f => f.slice(0, -4))
    .filter(n => !NOT_THEMES.has(n))
  return [...new Set(names)]
}

// The theme's registry entry (fonts, label, …), or null.
// Re-read on every call, so dev picks up edits.
export async function themeMeta(root, name) {
  const [base, ...pros] = themeDirs(root).map(d => path.join(d, 'registry.js'))
  const load = async (f) => (fs.existsSync(f) ? import(pathToFileURL(f).href + `?t=${Date.now()}`) : {})
  const own = (await load(base)).THEMES?.[name]
  if (own) return own
  for (const pro of pros) {
    const meta = (await load(pro)).PRO_THEMES?.[name]
    if (meta) return meta
  }
  return null
}
