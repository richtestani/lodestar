// ============================================================
// launch-check/contrast.mjs — WCAG contrast for the color pairs the
// site actually uses, worked out from the CSS files alone (theme +
// overrides.css), so it runs in Node at build time.
//
// Understands the color syntax themes and the theme editor write:
// hex, rgb()/rgba(), hsl()/hsla(), oklch(), named white/black/
// transparent, var(--x, fallback) and color-mix(in srgb, …).
// Same pairs as the theme editor's contrast panel.
// ============================================================

// [foreground, background, label]
export const PAIRS = [
  ['var(--text)', 'var(--bg)', 'Body text on background'],
  ['var(--text-muted)', 'var(--bg)', 'Muted text on background'],
  ['var(--text)', 'var(--surface)', 'Text on surface'],
  ['var(--on-primary)', 'var(--primary)', 'Button text'],
  ['var(--primary)', 'var(--bg)', 'Links and outline buttons'],
  ['var(--label-color, var(--primary))', 'var(--bg)', 'Labels (eyebrows)'],
  // AppFooter.vue mixes its text color
  ['color-mix(in srgb, var(--on-dark, var(--bg)) 88%, var(--text))', 'var(--surface-2)', 'Footer text'],
  ['var(--footer-accent, var(--primary))', 'var(--surface-2)', 'Footer accent'],
]

// --name: value pairs inside :root { } blocks, later files win
export function rootTokens(...cssTexts) {
  const out = {}
  for (const css of cssTexts) {
    const clean = String(css || '').replace(/\/\*[\s\S]*?\*\//g, '')
    for (const block of clean.matchAll(/:root\s*\{([^}]*)\}/g)) {
      for (const m of block[1].matchAll(/--([\w-]+)\s*:\s*([^;]+);?/g)) out[m[1]] = m[2].trim()
    }
  }
  return out
}

// ---- parsing ----
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x))
const num = (s, scale = 1) => (String(s).trim().endsWith('%') ? parseFloat(s) / 100 * scale : parseFloat(s))
const alphaOf = (s) => (s == null ? 1 : clamp(num(s, 1)))

// split on top-level commas / spaces, respecting parentheses
function splitTop(s, sep) {
  const out = []; let depth = 0, cur = ''
  for (const ch of s) {
    if (ch === '(') depth++
    if (ch === ')') depth--
    if (depth === 0 && (sep === ' ' ? /\s/.test(ch) : ch === sep)) { if (cur.trim()) out.push(cur.trim()); cur = ''; continue }
    cur += ch
  }
  if (cur.trim()) out.push(cur.trim())
  return out
}
// "a b c / d" or "a, b, c, d" -> [a, b, c, alpha|undefined]
function channels(inner) {
  const [main, slash] = inner.split('/')
  const parts = main.includes(',') ? splitTop(main, ',') : splitTop(main, ' ')
  if (slash !== undefined) parts[3] = slash.trim()
  return parts
}

function hslToRgb(h, s, l) {
  const k = (n) => (n + h / 30) % 12
  const a = s * Math.min(l, 1 - l)
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1))
  return [f(0) * 255, f(8) * 255, f(4) * 255]
}
const unlin = (c) => 255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055)
function oklchToRgb(L, C, H) {
  const a = C * Math.cos(H * Math.PI / 180), b = C * Math.sin(H * Math.PI / 180)
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s = (L - 0.0894841775 * a - 1.2914855480 * b) ** 3
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s].map((v) => unlin(clamp(v)))
}

// value -> { r, g, b, a } (0–255, alpha 0–1) or null if it can't be worked out
export function evalColor(value, tokens, depth = 0) {
  if (depth > 20 || value == null) return null
  const v = String(value).trim()
  let m
  if ((m = v.match(/^var\(\s*--([\w-]+)\s*(?:,\s*([\s\S]+))?\)$/))) {
    if (tokens[m[1]] !== undefined && tokens[m[1]] !== 'initial') return evalColor(tokens[m[1]], tokens, depth + 1)
    return m[2] ? evalColor(m[2], tokens, depth + 1) : null
  }
  const low = v.toLowerCase()
  if (low === 'white') return { r: 255, g: 255, b: 255, a: 1 }
  if (low === 'black') return { r: 0, g: 0, b: 0, a: 1 }
  if (low === 'transparent') return { r: 0, g: 0, b: 0, a: 0 }
  if ((m = low.match(/^#([0-9a-f]{3,8})$/))) {
    let h = m[1]
    if (h.length <= 4) h = [...h].map((c) => c + c).join('')
    if (h.length !== 6 && h.length !== 8) return null
    return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16), a: h.length === 8 ? parseInt(h.slice(6), 16) / 255 : 1 }
  }
  if ((m = low.match(/^rgba?\((.*)\)$/))) {
    const [r, g, b, a] = channels(m[1])
    return { r: num(r, 255), g: num(g, 255), b: num(b, 255), a: alphaOf(a) }
  }
  if ((m = low.match(/^hsla?\((.*)\)$/))) {
    const [h, s, l, a] = channels(m[1])
    const [r, g, b] = hslToRgb(parseFloat(h), num(s, 1), num(l, 1))
    return { r, g, b, a: alphaOf(a) }
  }
  if ((m = low.match(/^oklch\((.*)\)$/))) {
    const [L, C, H, a] = channels(m[1])
    const [r, g, b] = oklchToRgb(num(L, 1), num(C, 0.4), parseFloat(H) || 0)
    return { r, g, b, a: alphaOf(a) }
  }
  if ((m = v.match(/^color-mix\(\s*in\s+srgb\s*,([\s\S]*)\)$/i))) {
    const parts = splitTop(m[1], ',')
    if (parts.length !== 2) return null
    const side = (p) => {
      const pm = p.match(/^([\s\S]*?)\s+([\d.]+)%$/)
      return pm ? { c: evalColor(pm[1], tokens, depth + 1), p: parseFloat(pm[2]) / 100 } : { c: evalColor(p, tokens, depth + 1), p: null }
    }
    const A = side(parts[0]), B = side(parts[1])
    if (!A.c || !B.c) return null
    let pa = A.p ?? (B.p != null ? 1 - B.p : 0.5)
    let pb = B.p ?? 1 - pa
    const sum = pa + pb; pa /= sum; pb /= sum
    const a = A.c.a * pa + B.c.a * pb
    const mix = (k) => (a ? (A.c[k] * A.c.a * pa + B.c[k] * B.c.a * pb) / a : 0)
    return { r: mix('r'), g: mix('g'), b: mix('b'), a }
  }
  return null
}

// ---- WCAG 2 ----
const over = (fg, bg) => ({ r: fg.r * fg.a + bg.r * (1 - fg.a), g: fg.g * fg.a + bg.g * (1 - fg.a), b: fg.b * fg.a + bg.b * (1 - fg.a), a: 1 })
function lum({ r, g, b }) {
  const f = (c) => { c = clamp(c / 255); return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4 }
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)
}
export function ratio(fg, bg, base) {
  const B = over(bg, over(base, { r: 255, g: 255, b: 255, a: 1 }))
  const [l1, l2] = [lum(over(fg, B)), lum(B)].sort((x, y) => y - x)
  return (l1 + 0.05) / (l2 + 0.05)
}

// -> [{ label, ratio | null, status }]
export function checkPairs(tokens) {
  const base = evalColor('var(--bg)', tokens) || { r: 255, g: 255, b: 255, a: 1 }
  return PAIRS.map(([f, b, label]) => {
    const F = evalColor(f, tokens), B = evalColor(b, tokens)
    if (!F || !B) return { label, ratio: null, status: 'info' }
    const x = ratio(F, B, base)
    return { label, ratio: x, status: x >= 4.5 ? 'pass' : x >= 3 ? 'warn' : 'fail' }
  })
}
