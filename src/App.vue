<template>
  <div v-if="missingFrame" class="lodestar-dev-notice">
    ⚠ {{ missingFrame }} isn't in an installed package, so the standard one is showing. This banner only shows in dev; <code>npm run build</code> fails outright instead.
  </div>
  <div v-if="showFallbackNotice" class="lodestar-dev-notice">
    ⚠ nav.style is "mega" but lodestar-pro-modules isn't installed (src/components/pro/MegaNav.vue not found) — showing the standard nav instead. This banner only shows in dev; <code>npm run build</code> fails outright instead.
  </div>
  <component :is="navComponent" />
  <RouterView />
  <component :is="footerComponent" />
</template>

<script setup>
import { computed } from 'vue'
import AppNav    from '@/components/AppNav.vue'
import AppFooter from '@/components/AppFooter.vue'
import { site } from '@/site.config.js'
import { BASE_FOOTER_STYLES, BASE_NAV_STYLES } from '@/modules/manifest.js'
import { useHeroLogo } from '@/composables/useHeroLogo.js'

useHeroLogo() // nav.logo.hideOverHero

// Optional — resolves to nothing if components/pro/MegaNav.vue isn't
// installed. If nav.style is 'mega' but the premium package isn't
// there, fall back to the standard nav rather than breaking.
const proNavMatches = import.meta.glob('./components/pro/MegaNav.vue', { eager: true })
const ProMegaNav = Object.values(proNavMatches)[0]?.default || null

const showFallbackNotice = import.meta.env.DEV && site.nav.style === 'mega' && !ProMegaNav
if (site.nav.style === 'mega' && !ProMegaNav) {
  console.warn(`[lodestar] nav.style is "mega" but lodestar-pro-modules isn't installed (components/pro/MegaNav.vue not found) — falling back to the standard nav`)
}

// A package can bring its own header and footer: src/modules/pro*/frame.js
// exports `headers` and `footers`, each { styleName: Component }, used when
// nav.style or footer.style names one. Its manifest.js lists the names.
const frames = Object.values(import.meta.glob(['./modules/pro/frame.js', './modules/pro-*/frame.js'], { eager: true }))
const fromPack = (kind, style) => (style && frames.map(f => f[kind]?.[style]).find(Boolean)) || null
const packHeader = fromPack('headers', site.nav.style)
const packFooter = fromPack('footers', site.footer?.style)

const missingFrame = !import.meta.env.DEV ? ''
  : !packHeader && site.nav.style && ![...BASE_NAV_STYLES, 'mega'].includes(site.nav.style) ? `nav.style "${site.nav.style}"`
  : !packFooter && site.footer?.style && !BASE_FOOTER_STYLES.includes(site.footer.style) ? `footer.style "${site.footer.style}"` : ''

const navComponent = computed(() => packHeader || ((site.nav.style === 'mega' && ProMegaNav) ? ProMegaNav : AppNav))
const footerComponent = packFooter || AppFooter
</script>

<style>
/* The theme itself is loaded in main.js from `theme` in config/site.js.
   overrides.css layers any per-site token tweaks on top of it, then
   base.css adds the structural styles that read those tokens. */

@layer theme, base, modules;
@import './themes/overrides.css' layer(theme);
@import './themes/base.css' layer(base);
@import './themes/custom.css';   /* unlayered: always wins */

/* nav.logo.hideOverHero — see composables/useHeroLogo.js. !important because
   a theme's own rules may also hide or show the logo. */
[data-nav-logo] #main-nav .nav-logo { transition: opacity 0.35s, visibility 0.35s, padding 0.25s ease, margin 0.25s ease, box-shadow 0.25s ease; }
[data-nav-logo='hide'] #main-nav .nav-logo { opacity: 0 !important; visibility: hidden !important; }
[data-nav-logo='show'] #main-nav .nav-logo { opacity: 1 !important; visibility: visible !important; }

.lodestar-dev-notice {
  position: fixed; top: 0; left: 0; right: 0; z-index: 9999;
  background: #b91c1c; color: #fff; font: 600 12.5px/1.5 system-ui, sans-serif;
  padding: 0.5rem 1rem; text-align: center;
}
.lodestar-dev-notice code { background: rgba(255,255,255,0.18); padding: 0.05rem 0.35rem; border-radius: 3px; }
</style>
