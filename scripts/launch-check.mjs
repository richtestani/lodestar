#!/usr/bin/env node
// ============================================================
// scripts/launch-check.mjs — is this site ready to go live?
//
//   node scripts/launch-check.mjs [mode] [--strict] [--json]
//   (runs at the end of `npm run build`)
//
// One pass/warn/fail row per item: site URL, search-engine setting,
// placeholder images, missing images, SEO descriptions, alt text, broken internal links,
// contact form endpoint, sample blog posts, sample contact details and
// color contrast. The page checks read the prerendered HTML in public/.
// The same checks run live in the dev toolbox (/__tools → Launch check).
//
// Prints a report and exits 0, so it never breaks a build.
//   --strict  exit 1 if anything fails (for publish scripts and CI)
//   --json    print { rows, summary } as JSON instead of the report
// ============================================================
import path from 'node:path'
import fs from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { loadEnv } from 'vite'
import { staticRows, readBlog, readBuiltPages, servedLater } from './launch-check/index.mjs'
import { pageRows, skippedPageRows, sortRows, summarize } from './launch-check/rules.mjs'

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const args = process.argv.slice(2)
const mode = args.find((a) => !a.startsWith('--')) || 'production'
const strict = args.includes('--strict')
const json = args.includes('--json')

const C = process.stdout.isTTY && !json
  ? { dim: '\x1b[2m', b: '\x1b[1m', g: '\x1b[32m', y: '\x1b[33m', red: '\x1b[31m', r: '\x1b[0m' }
  : { dim: '', b: '', g: '', y: '', red: '', r: '' }
const log = (s = '') => process.stdout.write(s + '\n')

const { site, moduleDefaults } = await import(pathToFileURL(path.join(ROOT, 'src/site.config.js')))
const coreFile = path.join(ROOT, 'src/blog/core.js')
const core = fs.existsSync(coreFile) ? await import(pathToFileURL(coreFile)) : null
const e = loadEnv(mode, ROOT, 'VITE_')
const env = { siteUrl: (e.VITE_SITE_URL || '').trim().replace(/\/+$/, ''), robots: (e.VITE_ROBOTS || '').trim() }

const blog = readBlog({ root: ROOT, site, core })
const rows = staticRows({ root: ROOT, site, env, blog })
const built = readBuiltPages(path.join(ROOT, 'public'), { siteUrl: env.siteUrl })
for (const p of servedLater(ROOT, moduleDefaults)) built?.known.add(p)
if (built?.pages.length) rows.push(...pageRows(built.pages, { known: built.known }))
else rows.push(...skippedPageRows(fs.existsSync(path.join(ROOT, '.lodestar-template'))
  ? 'Skipped: the template repo isn\'t prerendered. Runs on generated sites, and live in the toolbox.'
  : 'Skipped: no prerendered pages in public/. Run the full `npm run build`.'))

const sorted = sortRows(rows)
const summary = summarize(sorted)

if (json) {
  log(JSON.stringify({ mode, rows: sorted, summary }, null, 2))
} else {
  const GLYPH = { pass: `${C.g}✓${C.r}`, warn: `${C.y}!${C.r}`, fail: `${C.red}✕${C.r}`, info: `${C.dim}–${C.r}` }
  const width = Math.max(...sorted.map((r) => r.label.length))
  log(`\n${C.b}✶ Lodestar${C.r} — launch check ${C.dim}(${mode})${C.r}\n`)
  for (const r of sorted) {
    log(`  ${GLYPH[r.status]} ${r.label.padEnd(width)}  ${r.status === 'pass' || r.status === 'info' ? C.dim : ''}${r.detail}${C.r}`)
    if (r.status === 'warn' || r.status === 'fail') {
      const shown = r.items.slice(0, 6)
      for (const it of shown) log(`  ${' '.repeat(width + 4)}${C.dim}${[it.route, it.text].filter(Boolean).join('  ')}${it.where && !it.where.endsWith('tool') ? `  (${it.where})` : ''}${C.r}`)
      if (r.items.length > shown.length) log(`  ${' '.repeat(width + 4)}${C.dim}…and ${r.items.length - shown.length} more (see /__tools → Launch check)${C.r}`)
    }
  }
  const parts = [summary.fail && `${C.red}${summary.fail} to fix${C.r}`, summary.warn && `${C.y}${summary.warn} to check${C.r}`, `${C.g}${summary.pass} good${C.r}`].filter(Boolean)
  log(`\n  ${parts.join(' · ')}${summary.fail ? `  ${C.dim}— fix the ✕ rows before launch${C.r}` : ''}\n`)
}
process.exit(strict && summary.fail ? 1 : 0)
