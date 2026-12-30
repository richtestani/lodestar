// useHeroLogo — nav.logo.hideOverHero (config/nav.js): keeps the nav's
// logo out of sight on the home page until its first section has scrolled
// under the bar. For heroes that already show the logo or the name large.
//
// Called once, by App.vue. It only sets data-nav-logo on <html>, and the
// CSS is in App.vue, so it works the same for every nav, mega included:
//   true  → "hide" while the first section is in view, then "past"
//   false → "show": always there, even if the theme would hide it
//   unset → nothing, the theme decides
import { watch, onMounted, onUnmounted, nextTick } from 'vue'
import { useRoute } from 'vue-router'
import { site } from '@/site.config.js'

export function useHeroLogo() {
  const option = site.nav.logo?.hideOverHero
  const mark = (v) => {
    if (v) document.documentElement.dataset.navLogo = v
    else delete document.documentElement.dataset.navLogo
  }
  if (option === false) return mark('show')
  if (option !== true) return

  if (site.nav.sticky === false) {
    if (import.meta.env.DEV) console.warn('[lodestar] nav.logo.hideOverHero needs nav.sticky — without it the bar is gone before the logo could appear. Ignored.')
    return
  }

  const route = useRoute()
  function update() {
    // the router hasn't resolved the first page yet: leave the prerendered state
    if (!route.matched.length) return
    if (route.path !== '/') return mark(null)
    const hero = document.querySelector('main > :not(.ls-slot--before)')
    const bar = document.getElementById('main-nav')?.offsetHeight || 0
    mark(!hero || hero.getBoundingClientRect().bottom > bar + 1 ? 'hide' : 'past')
  }

  watch(() => route.path, () => nextTick(update))
  let sizes
  onMounted(() => {
    update()
    window.addEventListener('scroll', update, { passive: true })
    window.addEventListener('resize', update)
    sizes = new ResizeObserver(update) // images and fonts change the hero's height
    sizes.observe(document.body)
  })
  onUnmounted(() => {
    window.removeEventListener('scroll', update)
    window.removeEventListener('resize', update)
    sizes?.disconnect()
  })
}
