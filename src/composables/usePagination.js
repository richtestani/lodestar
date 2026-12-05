// ============================================================
// usePagination — splits any list into pages, for any module or view.
// Pair it with <Pagination> (components/ui/Pagination.vue) for the
// controls; the list itself stays yours to render.
//
//   import { usePagination } from '@/composables/usePagination.js'
//   import Pagination from '@/components/ui/Pagination.vue'
//
//   const pager = usePagination(() => props.items, { mode: 'pages', pageSize: 12 })
//
//   <ul :id="pager.id"> <li v-for="it in pager.visible">…</li> </ul>
//   <Pagination :pager="pager" />
//
// Three modes (each option can be a value, a ref or a getter, so a
// module can pass its own props straight through):
//   'pages'    numbered pages, ‹ 1 2 3 … 19 ›. The page is in the URL
//              (?page=3), so it survives reload, works with Back, and
//              every page is a real link. Changing page scrolls to the
//              top of the list, below the fixed nav.
//   'more'     a "Load more" button that adds the next pageSize items.
//   'endless'  loads the next batch as the visitor nears the end of the
//              list; the button stays as a fallback (keyboard users,
//              browsers without IntersectionObserver). `autoLoads` caps
//              the automatic loads so the footer stays reachable.
//
// Options:
//   mode       'pages' | 'more' | 'endless'                (default 'pages')
//   pageSize   items per page / per batch; 0 = no pagination (default 10)
//   param      the URL query key for 'pages' — two paginated lists on one
//              page need different ones; '' keeps the page out of the URL
//                                                          (default 'page')
//   id         id for the list element (scroll + focus target) (auto).
//              Put it on the element whose children are the items (or mark
//              each item data-pager-item), so "Load more" can move focus
//              to the first new one.
//   autoLoads  'endless': automatic loads before it waits for a click
//                                                     (default Infinity)
//
// When the list itself changes (a search or filter), call reset() to
// go back to the first page; a page past the end is clamped either way.
// ============================================================
import { computed, nextTick, reactive, ref, toValue, useId, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'

export function usePagination(items, options = {}) {
  const route = useRoute()
  const router = useRouter()
  const opt = (k, d) => computed(() => toValue(options[k]) ?? d)
  const mode = opt('mode', 'pages')
  const pageSize = opt('pageSize', 10)
  const param = opt('param', 'page')
  const autoLoads = opt('autoLoads', Infinity)
  const id = toValue(options.id) || `list-${useId()}`

  const list = computed(() => toValue(items) || [])
  const total = computed(() => list.value.length)
  const size = computed(() => Math.max(0, Math.floor(Number(pageSize.value) || 0)))
  const enabled = computed(() => size.value > 0 && total.value > size.value)
  const pageCount = computed(() => (enabled.value ? Math.ceil(total.value / size.value) : 1))
  const syncsUrl = computed(() => mode.value === 'pages' && !!param.value)

  // 'pages': the page comes from the URL when synced, else local state
  const localPage = ref(1)
  const requested = computed(() => {
    if (!syncsUrl.value) return localPage.value
    const n = parseInt(route.query[param.value], 10)
    return Number.isFinite(n) && n > 0 ? n : 1
  })
  const page = computed(() => Math.min(Math.max(1, requested.value), pageCount.value))

  // 'more' / 'endless': how many batches are showing
  const batches = ref(1)
  const autoLoaded = ref(0)

  const start = computed(() => (!enabled.value ? 0 : mode.value === 'pages' ? (page.value - 1) * size.value : 0))
  const end = computed(() => (!enabled.value ? total.value
    : mode.value === 'pages' ? Math.min(total.value, page.value * size.value)
    : Math.min(total.value, batches.value * size.value)))
  const visible = computed(() => list.value.slice(start.value, end.value))
  const hasMore = computed(() => mode.value !== 'pages' && end.value < total.value)

  // link target for page n — same path, other query params kept, and the
  // list's id as the hash so the router scrolls to it (router/index.js)
  function hrefFor(n) {
    const query = { ...route.query }
    if (n > 1) query[param.value] = String(n)
    else delete query[param.value]
    return { path: route.path, query, hash: `#${id}` }
  }

  // Moving focus to the list tells screen readers the content changed
  // (scrolling alone doesn't). Runs on page changes, never on first load.
  function focusList(index = 0) {
    nextTick(() => {
      const el = typeof document !== 'undefined' && document.getElementById(id)
      if (!el) return
      // items marked data-pager-item (when they're nested in groups or a
      // grid), else the list's direct children
      const items = el.querySelectorAll('[data-pager-item]')
      const target = index > 0 ? (items.length ? items[index] : el.children[index]) : el
      if (!target) return
      if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1')
      target.focus({ preventScroll: true }) // the scroll is handled separately
    })
  }

  function goTo(n) {
    const target = Math.min(Math.max(1, n), pageCount.value)
    if (target === page.value) return
    if (syncsUrl.value) router.push(hrefFor(target))
    else {
      localPage.value = target
      nextTick(() => {
        // same landing spot the router uses for #hash links: below the fixed nav
        const el = document.getElementById(id)
        if (!el) return
        const nav = document.getElementById('main-nav')?.offsetHeight || 0
        const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
        window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - nav - 16, behavior: reduce ? 'auto' : 'smooth' })
      })
    }
  }
  const next = () => goTo(page.value + 1)
  const prev = () => goTo(page.value - 1)

  // load the next batch; `auto` marks loads triggered by scrolling
  function more({ auto = false } = {}) {
    if (!hasMore.value) return
    const firstNew = end.value
    batches.value++
    if (auto) autoLoaded.value++
    else focusList(firstNew) // keyboard users land on the first new item
  }
  const canAutoLoad = computed(() => mode.value === 'endless' && hasMore.value && autoLoaded.value < autoLoads.value)

  function reset() {
    batches.value = 1
    autoLoaded.value = 0
    localPage.value = 1
    if (syncsUrl.value && route.query[param.value] != null) {
      const { [param.value]: _, ...query } = route.query
      router.replace({ path: route.path, query, hash: route.hash })
    }
  }

  // switching mode or page size starts over
  watch([mode, size], () => { batches.value = 1; autoLoaded.value = 0; localPage.value = 1 })
  watch(page, () => focusList(0))

  const status = computed(() => {
    if (!total.value) return ''
    if (!enabled.value) return `${total.value}`
    return `${start.value + 1}–${end.value} of ${total.value}`
  })

  return reactive({
    id, mode, pageSize: size, param, enabled,
    list, total, pageCount, page, start, end, visible, hasMore, canAutoLoad, status,
    goTo, next, prev, more, reset, hrefFor,
  })
}
