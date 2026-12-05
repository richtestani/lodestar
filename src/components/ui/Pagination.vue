<template>
  <div v-if="pager.total" class="pg" :class="[`pg--${pager.mode}`, `pg--${align}`]">
    <!-- numbered pages -->
    <nav v-if="pager.mode === 'pages' && pager.pageCount > 1" class="pg-nav" :aria-label="label">
      <component :is="pager.page > 1 ? linkTag : 'span'" v-bind="pager.page > 1 ? linkAttrs(pager.page - 1) : { 'aria-disabled': 'true' }"
                 class="pg-step pg-prev" rel="prev">
        <span aria-hidden="true">‹</span> {{ prevLabel }}
      </component>

      <ol class="pg-pages">
        <li v-for="(n, i) in numbers" :key="n === '…' ? `gap-${i}` : n" :class="{ 'is-edge': n === 1 || n === pager.pageCount }">
          <span v-if="n === '…'" class="pg-gap" aria-hidden="true">…</span>
          <span v-else-if="n === pager.page" class="pg-num is-current" aria-current="page">
            <span class="sr-only">{{ pageLabel }} </span>{{ n }}
          </span>
          <component v-else :is="linkTag" v-bind="linkAttrs(n)" class="pg-num">
            <span class="sr-only">{{ pageLabel }} </span>{{ n }}
          </component>
        </li>
      </ol>
      <span class="pg-compact" aria-hidden="true">{{ pager.page }} / {{ pager.pageCount }}</span>

      <component :is="pager.page < pager.pageCount ? linkTag : 'span'" v-bind="pager.page < pager.pageCount ? linkAttrs(pager.page + 1) : { 'aria-disabled': 'true' }"
                 class="pg-step pg-next" rel="next">
        {{ nextLabel }} <span aria-hidden="true">›</span>
      </component>
    </nav>

    <!-- load more / endless -->
    <template v-else-if="pager.mode !== 'pages' && pager.hasMore">
      <div v-if="pager.mode === 'endless'" ref="sentinel" class="pg-sentinel" aria-hidden="true" />
      <button type="button" class="btn btn--ghost pg-more" @click="pager.more()">{{ moreLabel }}</button>
    </template>

    <p v-if="showStatus && pager.enabled" class="pg-status" aria-live="polite">
      {{ statusText }}
    </p>
  </div>
</template>

<script setup>
// ============================================================
// <Pagination> — the controls for a list split by usePagination():
// numbered page links, a "Load more" button, or endless scrolling,
// whichever mode the pager is in. Renders nothing when everything fits
// on one page.
//
//   const pager = usePagination(() => items, { mode: 'pages', pageSize: 12 })
//   <ul :id="pager.id"><li v-for="it in pager.visible" …/></ul>
//   <Pagination :pager="pager" />
//
// Page numbers are real links (?page=3), so they work with Back, open
// in a new tab, and can be crawled. On a phone the numbers collapse to
// "3 / 19" between Previous and Next.
// ============================================================
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'

const props = defineProps({
  pager:      { type: Object, required: true },  // from usePagination()
  siblings:   { type: Number, default: 1 },      // page numbers shown either side of the current one
  align:      { type: String, default: 'center' }, // 'center' | 'start' | 'between'
  showStatus: { type: Boolean, default: true },  // "Showing 11–20 of 185"
  label:      { type: String, default: 'Pagination' },
  prevLabel:  { type: String, default: 'Previous' },
  nextLabel:  { type: String, default: 'Next' },
  pageLabel:  { type: String, default: 'Page' },
  moreLabel:  { type: String, default: 'Load more' },
  // {start} {end} {total} {page} {pages}
  statusFormat: { type: String, default: 'Showing {start}–{end} of {total}' },
})

const urlLinks = computed(() => !!props.pager.param)
const linkTag = computed(() => (urlLinks.value ? RouterLink : 'button'))
function linkAttrs(n) {
  return urlLinks.value
    ? { to: props.pager.hrefFor(n) }
    : { type: 'button', onClick: () => props.pager.goTo(n) }
}

// 1 … 4 5 [6] 7 8 … 19 — always the first and last page, a window
// around the current one, and a gap marker only where pages are hidden
const numbers = computed(() => {
  const { page, pageCount } = props.pager
  const s = props.siblings
  const out = []
  const from = Math.max(2, page - s)
  const to = Math.min(pageCount - 1, page + s)
  out.push(1)
  if (from > 2) out.push(from === 3 ? 2 : '…')
  for (let n = from; n <= to; n++) out.push(n)
  if (to < pageCount - 1) out.push(to === pageCount - 2 ? pageCount - 1 : '…')
  if (pageCount > 1) out.push(pageCount)
  return out
})

const statusText = computed(() => props.statusFormat
  .replace('{start}', props.pager.start + 1)
  .replace('{end}', props.pager.end)
  .replace('{total}', props.pager.total)
  .replace('{page}', props.pager.page)
  .replace('{pages}', props.pager.pageCount))

// ── endless: load the next batch when the sentinel nears the viewport ──
// Not while prerendering (navigator.webdriver), so the static HTML is
// always just the first batch.
const sentinel = ref(null)
let observer = null
function observe() {
  observer?.disconnect()
  observer = null
  if (!sentinel.value || !props.pager.canAutoLoad || typeof IntersectionObserver === 'undefined' || navigator.webdriver) return
  observer = new IntersectionObserver((entries) => {
    if (entries.some((e) => e.isIntersecting) && props.pager.canAutoLoad) props.pager.more({ auto: true })
  }, { rootMargin: '600px 0px' })
  observer.observe(sentinel.value)
}
// re-observe after each batch: the sentinel may still be on screen when
// the new items are short, and an observer only fires on a change
watch([sentinel, () => props.pager.end, () => props.pager.canAutoLoad], observe, { flush: 'post' })
onBeforeUnmount(() => observer?.disconnect())
</script>

<style scoped>
.pg { margin-top: 2.25rem; display: flex; flex-direction: column; align-items: center; gap: 0.85rem; }
.pg--start { align-items: flex-start; }
.pg--between .pg-nav { width: 100%; justify-content: space-between; }
.sr-only { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; border: 0; }

.pg-nav { display: flex; align-items: center; gap: 0.5rem; flex-wrap: nowrap; }
.pg-pages { list-style: none; margin: 0; padding: 0; display: flex; align-items: center; gap: 0.3rem; }

.pg-num, .pg-step {
  display: inline-flex; align-items: center; justify-content: center; gap: 0.35rem;
  min-width: 2.5rem; height: 2.5rem; padding: 0 0.7rem;
  font: inherit; font-size: 0.92rem; font-weight: 600; font-variant-numeric: tabular-nums;
  color: var(--text); background: transparent; border: 1px solid transparent; border-radius: var(--radius);
  text-decoration: none; cursor: pointer;
}
a.pg-num:hover, button.pg-num:hover, a.pg-step:hover, button.pg-step:hover { border-color: var(--border); color: var(--primary); }
.pg-num.is-current { background: var(--primary); color: var(--primary-contrast, #fff); cursor: default; }
.pg-step { border-color: var(--border); }
.pg-step[aria-disabled="true"] { opacity: 0.4; cursor: default; }
.pg-num:focus-visible, .pg-step:focus-visible, .pg-more:focus-visible { outline: 2px solid var(--primary); outline-offset: 2px; }
.pg-gap { min-width: 1.5rem; text-align: center; color: var(--text-muted); }
.pg-compact { display: none; font-weight: 600; font-variant-numeric: tabular-nums; color: var(--text-muted); padding: 0 0.5rem; }

/* phones: Previous · 3 / 19 · Next */
@media (max-width: 560px) {
  .pg-pages { display: none; }
  .pg-compact { display: inline; }
  .pg-nav { width: 100%; justify-content: space-between; }
}

.pg-status { margin: 0; font-size: 0.85rem; color: var(--text-muted); font-variant-numeric: tabular-nums; }
.pg-sentinel { height: 1px; width: 100%; margin-top: -1px; }

@media (prefers-reduced-motion: no-preference) {
  .pg-num, .pg-step { transition: border-color 0.15s, color 0.15s, background-color 0.15s; }
}
</style>
