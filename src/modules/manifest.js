// ============================================================
// modules/manifest.js — names only, no component imports, so this
// is readable from plain Node (scripts/prerender.mjs) as well as
// the Vue app.
//
// Premium modules aren't listed here — they don't live in this repo.
// A premium package installs into its own folder (modules/pro/,
// modules/pro-themes/) with a manifest.js exporting PRO_MODULES, which
// prerender.mjs picks up automatically. See the README's "Premium
// add-ons" section.
// ============================================================

export const BASE_MODULES = [
  'hero', 'features', 'stats', 'testimonials', 'gallery',
  'menu', 'pricing', 'team', 'faq', 'map', 'contact', 'cta',
  'collectionGrid', 'itemHero', 'itemDetail', 'content', 'media', 'strip', 'timeline'
]

export const BASE_NAV_STYLES = ['classic', 'centered', 'minimal']
export const BASE_FOOTER_STYLES = ['columns', 'minimal']
