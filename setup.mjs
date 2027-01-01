#!/usr/bin/env node
// ============================================================
// Lodestar setup — stamps out a new client site from this template.
//   node setup.mjs                      interactive
//   node setup.mjs --yes                non-interactive (defaults + demo content)
//   node setup.mjs --template service   start from a site template (see templates/)
//   node setup.mjs --in ~/Sites         folder to create the site in
//   (flags combine: --yes --template service)
// Creates a new folder for the site and writes ready-to-edit
// src/config/* files, the chosen theme, and matching fonts.
// ============================================================
import { createInterface } from 'node:readline/promises'
import { stdin, stdout } from 'node:process'
import { fileURLToPath, pathToFileURL } from 'node:url'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { spawnSync } from 'node:child_process'
import { THEMES as THEME_REGISTRY, DEFAULT_THEME } from './src/themes/registry.js'

const TEMPLATE_DIR = path.dirname(fileURLToPath(import.meta.url))
const AUTO = process.argv.includes('--yes')
// --name <value> or --name=<value>
function flag(name) {
  const i = process.argv.findIndex(a => a === `--${name}` || a.startsWith(`--${name}=`))
  if (i < 0) return null
  const a = process.argv[i]
  return (a.includes('=') ? a.slice(a.indexOf('=') + 1) : process.argv[i + 1] || '').trim() || null
}
const TEMPLATE_ARG = flag('template')
const rl = AUTO ? null : createInterface({ input: stdin, output: stdout })

// Colors only on a real terminal, and never when NO_COLOR is set
const COLOR = stdout.isTTY && !process.env.NO_COLOR
const C = COLOR
  ? { dim:'\x1b[2m', b:'\x1b[1m', g:'\x1b[32m', c:'\x1b[36m', y:'\x1b[33m', r:'\x1b[0m' }
  : { dim:'', b:'', g:'', c:'', y:'', r:'' }
const log = (s='') => stdout.write(s + '\n')

// ── Intro banner ────────────────────────────────────────────
// "LodeStar" in pixel letters: every lit pixel prints as ##, with a
// ** drop shadow down-right. "Lode" in cyan, "Star" in gold.
// Edit WELCOME to change the message under it.
const WELCOME = [
  'Welcome to Lodestar, and thanks for building with it.',
  "Let's set up a new site. Press Enter to take the default in (brackets).",
]
const GLYPHS = {
  L:['#...','#...','#...','#...','#...','#...','####'],
  o:['....','....','.##.','#..#','#..#','#..#','.##.'],
  d:['...#','...#','.###','#..#','#..#','#..#','.###'],
  e:['....','....','.##.','#..#','####','#...','.###'],
  S:['.###','#...','#...','.##.','...#','...#','###.'],
  t:['.#.','.#.','###','.#.','.#.','.#.','.##'],
  a:['....','....','.##.','...#','.###','#..#','.###'],
  r:['....','....','#.##','##..','#...','#...','#...'],
}
function banner() {
  const word = 'LodeStar', split = 4            // letters before `split` are "Lode"
  const H = 7
  // grid of cells: 0 empty, 1 = Lode pixel, 2 = Star pixel
  const grid = Array.from({ length: H + 1 }, () => [])
  ;[...word].forEach((ch, i) => {
    const g = GLYPHS[ch]
    for (let r = 0; r <= H; r++) {
      for (let c = 0; c < g[0].length; c++) grid[r].push(r < H && g[r][c] === '#' ? (i < split ? 1 : 2) : 0)
      grid[r].push(0)                            // 1-pixel gap / room for the shadow
    }
  })
  const W = grid[0].length
  const wide = (stdout.columns || 80) >= W * 2 + 2
  const lode = COLOR ? '\x1b[1;36m' : '', star = COLOR ? '\x1b[1;33m' : '', shade = COLOR ? '\x1b[2;37m' : ''

  log()
  for (let r = 0; r <= H; r++) {
    if (!wide && r === H) break                  // compact version has no shadow row
    let line = '', cur = null
    for (let c = 0; c < W; c++) {
      const v = grid[r][c]
      const shadow = wide && !v && r > 0 && c > 0 && grid[r - 1][c - 1]
      const color = v === 1 ? lode : v === 2 ? star : shadow ? shade : ''
      if (color !== cur) { line += (cur ? C.r : '') + color; cur = color }
      line += wide ? (v ? '##' : shadow ? '**' : '  ') : (v ? '#' : ' ')
    }
    log('  ' + (line + (cur ? C.r : '')).replace(/\s+$/, ''))
  }
  log()
  for (const w of WELCOME) log(`  ${C.b}${w}${C.r}`)
  log(`  ${C.dim}${'─'.repeat(Math.min(W * (wide ? 2 : 1), 60))}${C.r}`)
}

async function ask(q, def='') {
  if (AUTO) return def
  const a = (await rl.question(`${C.c}${q}${C.r}${def ? C.dim+' ('+def+')'+C.r : ''}: `)).trim()
  return a || def
}
async function askYN(q, defYes=true) {
  if (AUTO) return defYes
  const a = (await ask(q + (defYes ? ' [Y/n]' : ' [y/N]'))).toLowerCase()
  if (!a) return defYes
  return a.startsWith('y')
}
async function askChoice(q, options, def=0) {
  if (AUTO) return def
  log(`\n${C.c}${q}${C.r}`)
  options.forEach((o, i) => log(`  ${C.b}${i + 1}${C.r}. ${o}`))
  const a = (await ask('Choose', String(def + 1)))
  const n = parseInt(a, 10)
  return Number.isInteger(n) && n >= 1 && n <= options.length ? n - 1 : def
}

// ── Theme data (src/themes/registry.js is the source of truth) ──
const THEMES = Object.keys(THEME_REGISTRY)
const THEME_LABELS = THEMES.map(t => `${t.padEnd(Math.max(...THEMES.map(n => n.length)))} — ${THEME_REGISTRY[t].label}`)
const RECOMMENDED = Object.fromEntries(THEMES.map(t => [t, THEME_REGISTRY[t].recommended]))
const LOGO_DISPLAYS = [
  'inline   — sits inside the nav bar',
  'overhang — larger, hangs past the bottom of the bar',
  'tab      — on a solid plate hung from the top edge (stays legible over hero images)',
]

// Accepts a pasted or drag-and-dropped path: strips quotes, unescapes
// spaces, expands ~
function cleanPath(p) {
  p = p.trim().replace(/^(['"])(.*)\1$/, '$2').replace(/\\ /g, ' ')
  if (p.startsWith('~')) p = path.join(os.homedir(), p.slice(1))
  return path.resolve(p)
}

// ── Where new sites go ──────────────────────────────────────
// The folder used last time (kept on this computer, not in the repo),
// else ~/Sites if there is one, else next to this template.
const PREFS = path.join(os.homedir(), '.config/lodestar/setup.json')
const tilde = (p) => p === os.homedir() || p.startsWith(os.homedir() + path.sep) ? '~' + p.slice(os.homedir().length) : p
const isDir = (p) => { try { return fs.statSync(p).isDirectory() } catch { return false } }
function defaultSitesDir() {
  try {
    const { sitesDir } = JSON.parse(fs.readFileSync(PREFS, 'utf8'))
    if (typeof sitesDir === 'string' && isDir(sitesDir)) return sitesDir
  } catch { /* nothing saved yet */ }
  const sites = path.join(os.homedir(), 'Sites')
  return isDir(sites) ? sites : path.resolve(TEMPLATE_DIR, '..')
}
function rememberSitesDir(dir) {
  try {
    fs.mkdirSync(path.dirname(PREFS), { recursive: true })
    fs.writeFileSync(PREFS, JSON.stringify({ sitesDir: dir }, null, 2) + '\n')
  } catch { /* only a convenience */ }
}
// Why a folder can't be used, or null when it can
function sitesDirProblem(dir) {
  const rel = path.relative(TEMPLATE_DIR, dir)
  if (!rel || (!rel.startsWith('..') && !path.isAbsolute(rel))) return `${tilde(dir)} is inside the LodeStar template. Sites need their own folder.`
  if (fs.existsSync(dir) && !isDir(dir)) return `${tilde(dir)} is a file, not a folder.`
  return null
}

// ── Site templates (templates/*.mjs) ────────────────────────
// A template seeds the home page, the interior pages, nav extras and
// footer columns, and suggests a theme. "standard" is the built-in flow
// below (About/Contact + a module list) and has no file.
async function loadTemplates() {
  const dir = path.join(TEMPLATE_DIR, 'templates')
  if (!fs.existsSync(dir)) return []
  const out = []
  for (const f of fs.readdirSync(dir).sort()) {
    if (!f.endsWith('.mjs')) continue
    const mod = (await import(pathToFileURL(path.join(dir, f)).href)).default
    if (mod?.name && typeof mod.build === 'function') out.push(mod)
  }
  return out
}

const NAV_STYLES = ['classic — logo left, links right', 'centered — logo centered', 'minimal — drawer menu always']
const ALL_MODULES = ['hero','features','stats','testimonials','gallery','menu','pricing','team','timeline','faq','map','contact','cta']

// ── Color helpers (for optional accent override) ────────────
function darken(hex, amt = 0.14) {
  const n = parseInt(hex.replace('#', ''), 16)
  let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255
  r = Math.round(r * (1 - amt)); g = Math.round(g * (1 - amt)); b = Math.round(b * (1 - amt))
  return '#' + [r, g, b].map(v => v.toString(16).padStart(2, '0')).join('')
}
function onColor(hex) {
  const n = parseInt(hex.replace('#', ''), 16)
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255
  return lum > 0.6 ? '#10100f' : '#ffffff'
}

// ── Theme color preview ─────────────────────────────────────
// Hex values come straight from src/themes/<theme>.css; the names come
// from registry.js. Swatches use 24-bit color when the terminal has color.
const COLOR_ROWS = [
  ['bg',        'Background'],
  ['text',      'Text'],
  ['surface-2', 'Footer & dark panels'],
  ['primary',   'Accent (buttons, links)'],
  ['primary-2', 'Accent hover'],
]
function themeColors(theme) {
  const css = fs.readFileSync(path.join(TEMPLATE_DIR, 'src/themes', `${theme}.css`), 'utf8')
  const hex = {}
  for (const [, k, v] of css.matchAll(/--([\w-]+):\s*(#[0-9a-f]{3,8})\b/gi)) hex[k] ??= v.toLowerCase()
  return hex
}
function swatch(hex) {
  if (!COLOR || !/^#[0-9a-f]{6}$/i.test(hex)) return ''
  const n = parseInt(hex.slice(1), 16)
  return `\x1b[48;2;${(n >> 16) & 255};${(n >> 8) & 255};${n & 255}m    ${C.r} `
}
function showThemeColors(theme) {
  const hex = themeColors(theme), names = THEME_REGISTRY[theme]?.colors || {}
  const w = Math.max(...COLOR_ROWS.map(([, l]) => l.length))
  log(`\n${C.c}The ${C.b}${theme}${C.r}${C.c} colors:${C.r}`)
  for (const [k, label] of COLOR_ROWS) {
    if (!hex[k]) continue
    const mark = k === 'primary' ? `  ${C.y}← the accent you can override${C.r}` : ''
    log(`  ${swatch(hex[k])}${label.padEnd(w)}  ${C.dim}${hex[k]}${C.r}  ${names[k] || ''}${mark}`)
  }
  return { hex, names }
}

// ── Module starter content (so the generated site renders) ──
function starters(brand) {
  return {
    hero: { variant:'center', eyebrow:brand, title:'A clear headline about what you do.', subtitle:'One sentence that says who it is for and why it matters.', image:'ph-wide-01.webp', primaryCta:{label:'Get started',to:'/contact'}, secondaryCta:{label:'Learn more',to:'/about'} },
    features: { eyebrow:'Why us', title:'What we do well', columns:3, items:[
      {icon:'✦', title:'First benefit', text:'Describe a concrete thing you do better than anyone else.'},
      {icon:'◈', title:'Second benefit', text:'Keep it specific and customer-facing, not internal jargon.'},
      {icon:'❖', title:'Third benefit', text:'Three is plenty for a glance; add more items if you need them.'},
    ]},
    stats: { items:[ {value:'10yrs', label:'In business'}, {value:'500+', label:'Happy clients'}, {value:'24/7', label:'Support'}, {value:'100%', label:'Satisfaction'} ]},
    testimonials: { eyebrow:'Kind words', title:'What clients say', items:[
      {quote:'A short, specific quote beats a long vague one. Swap these for real ones.', author:'Client Name', role:'Title / Company'},
      {quote:'Mention a result or a feeling. Real names build trust.', author:'Client Name', role:'Title / Company'},
      {quote:'Three quotes fill the row nicely on desktop.', author:'Client Name', role:'Title / Company'},
    ]},
    gallery: { eyebrow:'Our work', title:'Recent highlights', images:[1,2,3,4,5,6].map(i => ({ src:`ph-square-0${i}.webp`, alt:'Replace with your image' })) },
    menu: { eyebrow:'Menu', title:'A taste of what we offer', groups:[
      {name:'Starters', items:[ {name:'Dish name', desc:'A few words about it.', price:'$9'}, {name:'Dish name', desc:'A few words about it.', price:'$11'} ]},
      {name:'Mains', items:[ {name:'Dish name', desc:'A few words about it.', price:'$18'}, {name:'Dish name', desc:'A few words about it.', price:'$22'} ]},
    ]},
    pricing: { eyebrow:'Pricing', title:'Simple, honest plans', tiers:[
      {name:'Starter', price:'$0', period:'mo', features:['Feature one','Feature two','Feature three'], cta:{label:'Choose',to:'/contact'}},
      {name:'Pro', price:'$29', period:'mo', featured:true, features:['Everything in Starter','Feature four','Feature five'], cta:{label:'Choose',to:'/contact'}},
      {name:'Team', price:'$79', period:'mo', features:['Everything in Pro','Feature six','Priority support'], cta:{label:'Choose',to:'/contact'}},
    ]},
    team: { eyebrow:'Our team', title:'The people behind it', members:[1,2,3].map(i => ({ name:'Full Name', role:'Role / Title', image:`ph-avatar-0${i}.webp`, bio:'One line about this person.' })) },
    timeline: { variant:'basic', direction:'vertical', width:'contained', eyebrow:'Our story', title:'How we got here', items:[
      {date:'2015', title:'Where it started', text:'The moment or idea that got you going.'},
      {date:'2019', title:'A turning point', text:'A first hire, a new location, a big project.'},
      {date:'Today', title:'Where you are now', text:'What you do best, and who you do it for.'},
    ]},
    faq: { eyebrow:'Good to know', title:'Frequently asked', items:[
      {q:'A common question?', a:'A clear, friendly answer in your own voice.'},
      {q:'Another one?', a:'Keep answers short; link out for detail when needed.'},
      {q:'And a third?', a:'FAQs cut down on repetitive emails. Use real ones.'},
    ]},
    map: { eyebrow:'Visit', title:'Find us', hours:[ {day:'Mon – Fri', time:'9am – 5pm'}, {day:'Saturday', time:'10am – 4pm'}, {day:'Sunday', time:'Closed'} ]},
    contact: { eyebrow:'Get in touch', title:'Send us a note', text:'We usually reply within one business day.' },
    cta: { title:'Ready to get started?', text:'A short nudge toward the one action you want visitors to take.', cta:{label:'Get in touch',to:'/contact'} },
  }
}

// ── Serialize the config ────────────────────────────────────
function toJs(data) { return JSON.stringify(data, null, 2).replace(/^/gm, '  ').trim() }

function genSiteJs(a) {
  const data = {
    brand: { name:a.brandName, tagline:a.tagline, logoText:a.brandName, logoImage:a.logoName || '', logoImageOnDark:'' },
    theme: a.theme,
    contact: { email:a.email, phone:a.phone, address:a.address, mapQuery:a.address, formspree:a.formspree },
    social: [ {label:'Instagram', url:''}, {label:'Facebook', url:''} ],
    seo: { titleSuffix: ` — ${a.brandName}`, defaultDescription: a.tagline },
    notFound: {
      eyebrow: 'Page not found',
      title: "We couldn't find that page.",
      text: 'The link may be out of date, or the address may have a typo.',
      cta: { label: 'Back to home', to: '/' },
    },
  }
  return `// config/site.js — generated by setup.mjs. Edit freely.\n` +
    `export const brand = ${toJs(data.brand)}\n\n` +
    `// Change any time: colors, type and fonts all follow (dev reloads on save).\n` +
    `// Per-site tweaks like an accent color live in src/themes/overrides.css.\n` +
    `export const theme = ${JSON.stringify(data.theme)} // ${THEMES.join(' | ')}\n\n` +
    `// Dev-only toolbox at /__tools while \`npm run dev\` runs. false turns it off.\n` +
    `export const tools = true\n\n` +
    `export const contact = ${toJs(data.contact)}\n\n` +
    `export const social = ${toJs(data.social)}\n\n` +
    `export const seo = ${toJs(data.seo)}\n\n` +
    `// The Not Found page: shown for any URL that isn't a page, and saved as\n` +
    `// public/404.html at build so the server can return a real 404 (see\n` +
    `// deploy/). It's styled by the theme and also lists the nav's pages.\n` +
    `export const notFound = ${toJs(data.notFound)}\n`
}

function genNavJs(a, extra = {}) {
  return `// config/nav.js — generated by setup.mjs. Edit freely.\n` +
    `// logo.display: inline | overhang | tab (applies when brand.logoImage is set).\n` +
    `// Also: height, mobileHeight, withText, shrinkOnScroll, hideOverHero; see the template's nav.js.\n` +
    `// cta: { label, to } adds a button after the links. links: null = derived from pages.\n` +
    `export const nav = ${toJs({ style: a.navStyle, sticky: true, logo: { display: a.logoDisplay }, ...extra, links: null })}\n`
}

function genFooterJs(a, pages, columns = null) {
  const data = { style:'columns', blurb:a.tagline,
    columns: columns || [ {heading:'Explore', links:pages.map(p => ({label:p.name, to:'/'+p.slug}))} ],
    legal:`© {year} ${a.brandName}. All rights reserved.`, fineprint:'' }
  return `// config/footer.js — generated by setup.mjs. Edit freely.\n` +
    `export const footer = ${toJs(data)}\n`
}

function genHomeJs(a, homeSections, extra = {}) {
  const homePage = { slug:'', name:'Home', view:'home', ...extra, seo: {
    title: a.tagline ? `${a.brandName} — ${a.tagline}` : a.brandName,
    description: a.tagline,
  }}
  return `// config/home.js — generated by setup.mjs. Edit freely.\n` +
    `// homePage is its pages[]/nav/SEO entry; homeSections is its module list.\n` +
    `export const homePage = ${toJs(homePage)}\n\n` +
    `export const homeSections = ${toJs(homeSections)}\n`
}

function genPageJs(page) {
  return `// config/pages/${page.slug}.js — generated by setup.mjs. Edit freely.\n` +
    `export const page = ${toJs(page)}\n`
}

function genIndexJs(pageEntries) {
  // pageEntries: [{ slug, varName }]
  const imports = pageEntries.map(p => `import { page as ${p.varName} } from './pages/${p.slug}.js'`).join('\n')
  const list = ['homePage', ...pageEntries.map(p => p.varName)].join(', ')
  return `// config/index.js — generated by setup.mjs. Adding a page later?\n` +
    `// Add its file in pages/, then one import + one entry below — see the\n` +
    `// comment in the template's own config/index.js for why this isn't\n` +
    `// auto-discovered (this file loads under plain Node during the build,\n` +
    `// not just Vite, so import.meta.glob isn't usable here).\n` +
    `import { brand, theme, contact, social, seo, notFound } from './site.js'\n` +
    `import { nav } from './nav.js'\n` +
    `import { footer } from './footer.js'\n` +
    `import { homePage, homeSections } from './home.js'\n` +
    `import { motion } from './motion.js' // pro SectionMotion — inert without lodestar-pro-modules\n\n` +
    `${imports}\n\n` +
    `export const moduleDefaults = {\n  // add sitewide module defaults here — see config/modules/README.md\n}\n\n` +
    `export const site = {\n` +
    `  brand, theme, contact, social, seo, notFound, nav, footer,\n` +
    `  pages: [${list}],\n` +
    `  homeSections,\n` +
    `  motion,\n` +
    `}\n`
}

// ── Copy template → new project ─────────────────────────────
const SKIP = new Set(['node_modules', '.git', 'public', 'dist', 'setup.mjs', 'README.md', 'package-lock.json', '.lodestar-template', 'templates'])
function copyTemplate(dest) {
  fs.cpSync(TEMPLATE_DIR, dest, { recursive: true, filter: (src) => {
    const rel = path.relative(TEMPLATE_DIR, src)
    if (!rel) return true
    return !rel.split(path.sep).some(seg => SKIP.has(seg))
  }})
}

// The commit this LodeStar folder is on, or null if its files don't match
// one (a downloaded zip, or unsaved changes). `npm run update` compares the
// site with it; without it, it works the commit out from the files.
function templateCommit() {
  const git = (...args) => spawnSync('git', args, { cwd: TEMPLATE_DIR, encoding: 'utf8' })
  const top = git('rev-parse', '--show-toplevel')
  if (top.status !== 0 || fs.realpathSync(top.stdout.trim()) !== fs.realpathSync(TEMPLATE_DIR)) return null
  if (git('status', '--porcelain').stdout.trim()) return null
  return git('rev-parse', 'HEAD').stdout.trim() || null
}

// ── Main ────────────────────────────────────────────────────
async function main() {
  banner()
  if (AUTO) log(`  ${C.dim}--yes: using defaults for everything${C.r}`)
  log()

  // Folder and name first, so a clash shows before all the other questions
  const IN_ARG = flag('in')
  let sitesDir, projectName, dest
  while (true) {
    sitesDir = cleanPath(IN_ARG || await ask('Create the site in which folder?', tilde(defaultSitesDir())))
    const problem = sitesDirProblem(sitesDir)
    if (!problem) break
    log(`${C.y}! ${problem}${C.r}`)
    if (AUTO || IN_ARG) process.exit(1)
  }
  while (true) {
    projectName = (await ask('Project folder name', 'my-site')).replace(/[^a-z0-9-_]/gi, '-').toLowerCase()
    dest = path.join(sitesDir, projectName)
    if (!fs.existsSync(dest)) break
    log(`${C.y}! ${tilde(dest)} already exists — choose another name.${C.r}`)
    if (AUTO) process.exit(1)
  }
  const brandName   = await ask('Brand / business name', 'Acme Studio')
  const tagline     = await ask('Tagline', 'A short line about what you do.')

  // Site template — decides the starting pages + home page
  const templates = await loadTemplates()
  let tpl = null
  if (TEMPLATE_ARG && TEMPLATE_ARG !== 'standard') {
    tpl = templates.find(t => t.name === TEMPLATE_ARG)
    if (!tpl) {
      log(`${C.y}! No template named "${TEMPLATE_ARG}". Available: standard, ${templates.map(t => t.name).join(', ')}${C.r}`)
      rl?.close(); process.exit(1)
    }
  } else if (!TEMPLATE_ARG && templates.length) {
    const opts = ['standard — About + Contact pages, home built from a module list you pick',
      ...templates.map(t => `${t.name.padEnd(8)} — ${t.label}`)]
    const i = await askChoice('Start from which site template?', opts, 0)
    tpl = i > 0 ? templates[i - 1] : null
  }

  const themeDefault = Math.max(0, THEMES.indexOf(tpl?.theme && THEMES.includes(tpl.theme) ? tpl.theme : DEFAULT_THEME))
  const theme       = THEMES[await askChoice('Pick a base style (you can switch later in src/config/site.js)', THEME_LABELS, themeDefault)]
  const NAV_KEYS    = ['classic','centered','minimal']
  const navStyle    = NAV_KEYS[await askChoice('Navigation style', NAV_STYLES, Math.max(0, NAV_KEYS.indexOf(tpl?.navStyle || 'classic')))]

  // Logo image (optional) — copied into src/assets/images/
  let logoFile = '', logoDisplay = 'inline'
  if (!AUTO) {
    log(`\n${C.dim}  A logo image replaces the brand name in the nav. SVG or PNG works best;`)
    log(`  you can drag the file into this window. Leave blank to use the name as text.${C.r}`)
    while (true) {
      const raw = await ask('Logo image file (optional)', '')
      if (!raw) break
      const p = cleanPath(raw)
      if (fs.existsSync(p) && fs.statSync(p).isFile() && /\.(svg|png|jpe?g|webp|gif|avif)$/i.test(p)) { logoFile = p; break }
      log(`${C.y}  Couldn't find an image at ${p}. Try again, or leave blank to skip.${C.r}`)
    }
    if (logoFile) logoDisplay = ['inline', 'overhang', 'tab'][await askChoice('How should the logo sit in the nav?', LOGO_DISPLAYS, 0)]
  }
  const logoName = logoFile ? path.basename(logoFile).replace(/\s+/g, '-') : ''

  let accent = ''
  if (!AUTO) {
    const { hex, names } = showThemeColors(theme)
    const current = [names.primary, hex.primary].filter(Boolean).join(' ')
    log(`${C.dim}  Overriding swaps the accent for your brand color everywhere it's used;`)
    log(`  the hover shade and button text color are worked out from it. The rest stays.${C.r}`)
    if (await askYN(`Replace the ${theme} accent (${current}) with your own color?`, false)) {
      while (true) {
        const a = (await ask('Accent hex, e.g. #c0392b (blank to keep the theme accent)', '')).trim()
        if (!a || /^#?[0-9a-f]{6}$/i.test(a)) { accent = a; break }
        log(`${C.y}  "${a}" isn't a 6-digit hex color, try again.${C.r}`)
      }
    }
  }

  // a template brings its own pages and home sections
  const about       = tpl ? false : await askYN('Include an About page?', true)
  const contactPage = tpl ? false : await askYN('Include a Contact page?', true)

  if (!AUTO) {
    log(`\n${C.c}Documentation section${C.r}`)
    log(`${C.dim}  Each Markdown file in src/content/docs/ becomes a page at /docs/<file-name>,`)
    log(`  e.g. getting-started.md → /docs/getting-started. Docs pages get a sidebar`)
    log(`  listing every doc and an "on this page" contents list; /docs opens the first`)
    log("  one (order them with `order:` in each file's frontmatter). Good for manuals,")
    log(`  help centers and policies; most business sites don't need it. If you skip it,`)
    log(`  /docs won't exist, and you can add it later (see the site's README).${C.r}`)
  }
  const docs        = await askYN('Include a documentation section?', false)

  if (!AUTO) {
    log(`\n${C.c}Blog${C.r}`)
    log(`${C.dim}  Each Markdown file in src/content/blog/ becomes a post at /blog/<file-name>,`)
    log(`  listed newest first at /blog. Posts marked \`draft: true\` or dated in the future`)
    log(`  only show in dev until they're published. Rename the section (e.g. /notes) in`)
    log(`  config/pages/blog.js. Skip it and you can add one later.${C.r}`)
  }
  const blog        = await askYN('Include a blog?', false)

  let modules = RECOMMENDED[theme]
  if (!tpl && !AUTO && !await askYN(`Use the recommended home sections for "${theme}" (${RECOMMENDED[theme].join(', ')})?`, true)) {
    log(`\nAvailable modules: ${ALL_MODULES.join(', ')}`)
    const raw = await ask('List the ones you want, in order (comma-separated)', RECOMMENDED[theme].join(','))
    modules = raw.split(',').map(s => s.trim()).filter(m => ALL_MODULES.includes(m))
    if (!modules.length) modules = RECOMMENDED[theme]
  }

  const email     = await ask('Contact email', 'hello@example.com')
  const phone     = await ask('Phone', '(555) 555-5555')
  const address   = await ask('Address', '123 Main St, Town, ST')
  const formspree = await ask('Formspree endpoint (optional)', '')
  const siteUrl   = (await ask('Production site URL (e.g. https://acmestudio.com)', 'https://example.com')).replace(/\/+$/, '')

  const answers = { projectName, brandName, tagline, theme, navStyle, logoName, logoDisplay, about, contactPage, docs, blog, modules, email, phone, address, formspree, siteUrl }

  // Write everything
  log(`\n${C.dim}Creating ${dest} …${C.r}`)
  copyTemplate(dest)
  if (!AUTO) rememberSitesDir(sitesDir)

  // config/ — site.config.js itself is untouched (already the stable
  // one-line re-export, copied as-is by copyTemplate above)
  const s = starters(brandName)
  const built = tpl ? tpl.build({ brandName, tagline }) : null
  const homeSections = built ? built.homeSections : modules.map(m => ({ module: m, props: s[m] }))
  const pages = built ? [...built.pages] : []
  if (about) pages.push({ slug:'about', name:'About', view:'page', content:{
    eyebrow:'Our story', title:`About ${brandName}`,
    body:['Tell your story here. Where you started, what you believe, who you serve.','A second paragraph keeps it human. Edit freely in config/pages/about.js.'],
    cta:{ label:'Get in touch', to:'/contact' } } })
  // the blog page keeps the template's commented file, with generic copy
  if (blog) {
    const tplBlog = fs.readFileSync(path.join(TEMPLATE_DIR, 'src/config/pages/blog.js'), 'utf8')
      .replace(/eyebrow: '[^']*'/, "eyebrow: 'Blog'")
      .replace(/title: '[^']*'/, "title: 'Notes & ==ideas=='")
      .replace(/intro: '[^']*'/, "intro: 'Thoughts, updates and lessons learned.'")
      .replace(/description: '[^']*'/, `description: 'News and notes from ${brandName.replace(/'/g, "\\'")}.'`)
    const at = contactPage ? pages.findIndex(p => p.slug === 'contact') : pages.length
    pages.splice(at < 0 ? pages.length : at, 0, { slug: 'blog', name: 'Blog', view: 'blog', file: tplBlog })
  }
  if (docs) pages.push({ slug: 'docs', name: 'Docs', view: 'docs', file: fs.readFileSync(path.join(TEMPLATE_DIR, 'src/config/pages/docs.js'), 'utf8') })
  if (contactPage) pages.push({ slug:'contact', name:'Contact', view:'contact' })

  const cfgDir = path.join(dest, 'src/config')
  fs.writeFileSync(path.join(cfgDir, 'site.js'), genSiteJs(answers))
  fs.writeFileSync(path.join(cfgDir, 'nav.js'), genNavJs(answers, tpl?.nav || {}))
  fs.writeFileSync(path.join(cfgDir, 'footer.js'), genFooterJs(answers, [{slug:'',name:'Home'}, ...pages], built?.footerColumns))
  fs.writeFileSync(path.join(cfgDir, 'home.js'), genHomeJs(answers, homeSections, built?.homePage || {}))
  fs.rmSync(path.join(cfgDir, 'pages'), { recursive: true, force: true })
  fs.mkdirSync(path.join(cfgDir, 'pages'))
  const pageEntries = pages.map(p => ({ slug: p.slug, varName: p.slug.replace(/-(\w)/g, (_, c) => c.toUpperCase()) + 'Page' }))
  for (const p of pages) fs.writeFileSync(path.join(cfgDir, 'pages', `${p.slug}.js`), p.file || genPageJs(p))
  fs.writeFileSync(path.join(cfgDir, 'index.js'), genIndexJs(pageEntries))

  // optional accent override — the theme itself is picked by `theme` in
  // config/site.js (above); overrides.css layers on top of whichever it is
  if (accent && /^#?[0-9a-f]{6}$/i.test(accent)) {
    const hex = accent.startsWith('#') ? accent : '#' + accent
    fs.writeFileSync(path.join(dest, 'src/themes/overrides.css'),
      `/* overrides.css — per-site token tweaks, layered on top of the theme\n` +
      `   chosen in src/config/site.js. These stay when you switch themes;\n` +
      `   delete the block to get the theme's own accent back. */\n` +
      `:root {\n  --primary:    ${hex};\n  --primary-2:  ${darken(hex)};\n  --on-primary: ${onColor(hex)};\n}\n`)
  }

  // logo image
  if (logoFile) {
    const imgDir = path.join(dest, 'src/assets/images')
    fs.mkdirSync(imgDir, { recursive: true })
    fs.copyFileSync(logoFile, path.join(imgDir, logoName))
  }

  // docs — the template ships placeholder docs. No docs: remove them;
  // the router only registers /docs when this folder has .md files.
  const docsDir = path.join(dest, 'src/content/docs')
  if (!docs) {
    for (const f of fs.readdirSync(docsDir)) if (f.endsWith('.md')) fs.rmSync(path.join(docsDir, f))
    fs.writeFileSync(path.join(docsDir, '.gitkeep'), '')
  }

  // blog — the template ships two sample posts. No blog: remove them
  // (a folder with no blog page in config/pages/ is simply unused).
  const blogDir = path.join(dest, 'src/content/blog')
  if (!blog && fs.existsSync(blogDir)) {
    for (const f of fs.readdirSync(blogDir)) if (f.endsWith('.md')) fs.rmSync(path.join(blogDir, f))
    fs.writeFileSync(path.join(blogDir, '.gitkeep'), '')
  }

  // index.html — title + description (fonts are injected at dev/build
  // time from the theme in config/site.js — see scripts/vite-plugin-theme.mjs)
  const idxPath = path.join(dest, 'index.html')
  let idx = fs.readFileSync(idxPath, 'utf8')
  idx = idx.replace(/<title>.*?<\/title>/, `<title>${brandName}</title>`)
   .replace(/<meta name="description" content=".*?">/, `<meta name="description" content="${tagline.replace(/"/g, '&quot;')}">`)
  fs.writeFileSync(idxPath, idx)

  // .env.production — site URL feeds sitemap.xml + robots.txt at build time
  const envPath = path.join(dest, '.env.production')
  if (fs.existsSync(envPath) && siteUrl) {
    fs.writeFileSync(envPath, fs.readFileSync(envPath, 'utf8')
      .replace(/^VITE_SITE_URL=.*$/m, `VITE_SITE_URL=${siteUrl}`))
  }

  // package.json: the site's own name and version. "lodestar" records which
  // LodeStar release the site was made from (the toolbox overview shows it,
  // and `npm run update` starts from it); "lodestarCommit" is the exact code.
  const pkgPath = path.join(dest, 'package.json')
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'))
  const lodestarVersion = pkg.lodestar || pkg.version
  pkg.name = projectName; delete pkg.description
  pkg.version = '0.1.0'
  pkg.lodestar = lodestarVersion
  const commit = templateCommit()
  if (commit) pkg.lodestarCommit = commit
  fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n')

  // client README
  fs.writeFileSync(path.join(dest, 'README.md'),
    `# ${brandName}\n\nBuilt with LodeStar ${lodestarVersion}.\n\n## Develop\n\n\`\`\`\nnpm install\nnpm run dev\n\`\`\`\n\n` +
    `Edit files in **src/config/** to change content, pages, and the home page ` +
    `(\`site.js\` for brand/contact, \`nav.js\`, \`footer.js\`, \`home.js\`, \`pages/<slug>.js\` for other pages).\n` +
    `Switch the look by changing \`theme\` in **src/config/site.js** (${THEMES.join(', ')}); ` +
    `colors, type and fonts all follow. Per-site tweaks like an accent color go in **src/themes/overrides.css**. ` +
    `Drop images into **src/assets/images/** and reference them by filename. ` +
    `Until then, starter content uses the abstract placeholders in **src/assets/placeholders/** ` +
    `(\`npm run placeholders -- --accent #hex\` re-tints them); \`npm run build\` lists every page still using one. ` +
    `Delete that folder once nothing references it.\n\n` +
    (docs
      ? `Docs live in **src/content/docs/**: each .md file is a page at /docs/<file-name> ` +
        `(\`title:\` and \`order:\` in its frontmatter). Replace the placeholders with real ones.\n\n`
      : `To add a docs section later, put a Markdown file in **src/content/docs/** (it becomes ` +
        `/docs/<file-name>). For the menu link, add **src/config/pages/docs.js** with ` +
        `\`export const page = { slug: 'docs', name: 'Docs', view: 'docs' }\` and register it in **src/config/index.js**.\n\n`) +
    (blog
      ? `Blog posts live in **src/content/blog/**: each .md file is a post at /blog/<file-name> ` +
        `(\`title:\`, \`date:\` and \`description:\` in its frontmatter). \`draft: true\` or a future ` +
        `date keeps a post out of the build until it's published. Settings are in **src/config/pages/blog.js**.\n\n`
      : '') +
    `## Build & deploy\n\n\`\`\`\nnpm run build          # outputs to /public\nnpm run publish:setup  # once: connect this site to its server\nnpm run publish        # build, launch check, upload\nnpm run update         # get the latest LodeStar release\n\`\`\`\n\n` +
    `\`npm run publish\` uploads /public over SSH (see **deploy/PUBLISHING.md**); the dev toolbox at /__tools has a Publish button too. ` +
    `Or upload /public yourself. For SPA routing, copy **deploy/.htaccess** (Apache/Bluehost) ` +
    `into the web root, or use the Nginx rule in **deploy/nginx.conf.txt** (Forge/Vultr).\n\n` +
    `The build also writes **robots.txt**, **sitemap.xml**, and a fully-rendered ` +
    `\`index.html\` per page (so search engines see real content, not an empty shell) — ` +
    `no extra step needed. If the domain changes, update \`VITE_SITE_URL\` in **.env.production**.\n`)

  rl?.close()
  log(`\n${C.g}✓ Done.${C.r}\n`)
  log(`${C.b}${projectName}${C.r} created${tpl ? ` from the ${C.b}${tpl.name}${C.r} template` : ''} with the ${C.b}${theme}${C.r} theme, ${C.b}${navStyle}${C.r} nav, ${homeSections.length} home sections, ${pages.length} other page${pages.length === 1 ? '' : 's'}${docs ? ', a /docs section' : ''}${blog ? ', a blog' : ''}.\n`)
  log('Next:')
  log(`  ${C.c}cd ${/\s/.test(dest) ? `"${dest}"` : tilde(dest)}${C.r}`)
  log(`  ${C.c}npm install${C.r}`)
  log(`  ${C.c}npm run dev${C.r}\n`)
  log(`Then edit files in ${C.b}src/config/${C.r} to make it yours.`)
  log(`${C.dim}Changed your mind on the look? Set \`theme\` in src/config/site.js: ${THEMES.join(', ')}.${C.r}\n`)
}

main().catch(e => { console.error(e); rl?.close(); process.exit(1) })
