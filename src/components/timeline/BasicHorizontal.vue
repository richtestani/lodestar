<!-- BasicHorizontal — cards along a line that scrolls sideways: swipe,
     drag, use the arrows or click a card. The line fills up to where you
     are. contained keeps to the page width; full-bleed starts level with
     the page and runs off the edge of the screen. -->
<template>
  <div class="tlh" :class="bleed ? 'tlh--bleed' : 'container'">
    <div
      ref="scroller" class="tlh-scroller" :class="{ 'is-dragging': dragging }"
      role="region" :aria-label="label" tabindex="0"
      @scroll.passive="update" @wheel.passive="goal = null" @pointerdown="onDown" @pointermove="onMove" @pointerup="onUp" @pointercancel="onUp"
      @click.capture="onClickCapture"
    >
      <ol class="tlh-list">
        <li
          v-for="(item, i) in items" :key="i" class="tlh-item"
          :class="{ 'is-past': i <= active, 'is-current': i === active }" @click="onItem(i)"
        >
          <p v-if="item.date" class="tlh-date">{{ item.date }}</p>
          <span class="tlh-dot" aria-hidden="true" />
          <article class="card tlh-card">
            <TimelineImage v-if="item.image" :item="item" sizes="400px" />
            <TimelineCopy :item="{ ...item, date: '' }" />
          </article>
        </li>
      </ol>
    </div>
    <div v-show="overflow > 1" class="tlh-nav">
      <button type="button" class="tl-arrow" aria-label="Earlier" :disabled="active === 0" @click="step(-1)">←</button>
      <button type="button" class="tl-arrow" aria-label="Later" :disabled="active === items.length - 1" @click="step(1)">→</button>
    </div>
  </div>
</template>

<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue'
import TimelineCopy from './TimelineCopy.vue'
import TimelineImage from './TimelineImage.vue'
import { clamp, reducedMotion } from './timeline.js'

const props = defineProps({
  items: { type: Array, required: true },
  bleed: { type: Boolean, default: false },
  label: { type: String, default: 'Timeline' },
})

const scroller = ref(null)
const active = ref(0)
const overflow = ref(0) // px of scrolling available; 0 when everything fits

// The current item goes by how far along the scroll is, not which card is
// at the left edge, so the last cards get their turn too.
function update() {
  const el = scroller.value
  if (!el) return
  overflow.value = el.scrollWidth - el.clientWidth
  const last = props.items.length - 1
  active.value = overflow.value > 1 ? clamp(Math.round((el.scrollLeft / overflow.value) * last), 0, last) : last
  if (active.value === goal) goal = null
}

let goal = null // the card we're scrolling to, so quick clicks add up
const step = (by) => go((goal ?? active.value) + by)
function go(i) {
  const last = props.items.length - 1
  goal = clamp(i, 0, last)
  scroller.value.scrollTo({ left: (overflow.value * goal) / (last || 1), behavior: reducedMotion() ? 'instant' : 'smooth' })
}
function onItem(i) { if (overflow.value > 1) go(i) }

// Drag with a mouse. Touch and trackpads already scroll by themselves.
const dragging = ref(false)
let from = null
let dragged = false
function onDown(e) {
  dragged = false
  goal = null
  if (e.pointerType === 'mouse' && e.button === 0 && overflow.value > 1) from = { x: e.clientX, left: scroller.value.scrollLeft }
}
function onMove(e) {
  if (!from) return
  if (!dragging.value) {
    if (Math.abs(e.clientX - from.x) < 5) return
    dragging.value = dragged = true
    scroller.value.setPointerCapture(e.pointerId)
  }
  scroller.value.scrollLeft = from.left - (e.clientX - from.x)
}
function onUp() {
  from = null
  if (!dragging.value) return
  dragging.value = false
  go(active.value)
}
// letting go of a drag isn't a click on the card or link under it
function onClickCapture(e) {
  if (dragged) { e.preventDefault(); e.stopPropagation(); dragged = false }
}

let sizes
onMounted(() => {
  update()
  sizes = new ResizeObserver(update)
  sizes.observe(scroller.value)
})
onBeforeUnmount(() => sizes?.disconnect())
</script>

<style scoped>
.tlh { --gap: 1.5rem; }
.tlh-scroller { overflow-x: auto; scrollbar-width: none; padding-block: 0.25rem 2.5rem; cursor: grab; }
.tlh-scroller::-webkit-scrollbar { display: none; }
.tlh-scroller.is-dragging { cursor: grabbing; user-select: none; }
.tlh-scroller:focus-visible { outline-offset: 4px; }
.tlh-list { list-style: none; display: flex; width: max-content; min-width: 100%; }
.tlh-item { position: relative; display: flex; flex-direction: column; flex: 1 0 auto; width: min(20rem, 76cqw); padding-right: var(--gap); }
.tlh-date { font-family: var(--font-display); font-size: 1.5rem; font-weight: var(--display-weight, 600); line-height: 1.2; margin-top: auto; color: var(--text-muted); transition: color 0.3s; }
.is-past .tlh-date { color: var(--text); }
.tlh-dot { position: relative; display: block; height: 16px; margin: 0.9rem calc(-1 * var(--gap)) 1.4rem 0; }
/* the stretch of line leading out of each dot, then the dot */
.tlh-dot::before, .tlh-dot::after { content: ''; position: absolute; }
.tlh-dot::before {
  inset: 7px 0 auto; height: 2px;
  background: linear-gradient(90deg, var(--accent) 50%, var(--border) 50%) 100% 0 / 200% 100%;
  transition: background-position 0.45s ease;
}
.tlh-dot::after {
  left: 0; top: 0; width: 16px; height: 16px; border-radius: 50%;
  background: var(--tl-bg); border: 2px solid var(--border); transition: background 0.3s, border-color 0.3s, box-shadow 0.3s;
}
.is-past:not(.is-current) .tlh-dot::before { background-position: 0 0; }
.is-past .tlh-dot::after { background: var(--accent); border-color: var(--accent); }
.is-current .tlh-dot::after { box-shadow: 0 0 0 5px color-mix(in srgb, var(--accent) 18%, transparent); }
.tlh-item:last-child .tlh-dot::before { display: none; }
.tlh-item:last-child { padding-right: 0; }

.tlh-card { flex: 1; overflow: hidden; }
.tlh-card img { width: 100%; aspect-ratio: 4 / 3; object-fit: cover; }
.tlh-card :deep(.tl-copy) { padding: 1.4rem 1.5rem 1.6rem; }
.tlh-item:hover .tlh-card { transform: translateY(-3px); }

.tlh--bleed .tlh-item { width: min(26rem, 80cqw); }
.tlh--bleed .tlh-card img { aspect-ratio: 3 / 2; }
.tlh--bleed .tlh-list, .tlh--bleed .tlh-nav {
  padding-inline: max(clamp(1.25rem, 4vw, 3rem), calc((100cqw - var(--maxw)) / 2 + clamp(1.25rem, 4vw, 3rem)));
}
.tlh-nav { display: flex; justify-content: flex-end; gap: 0.6rem; }
</style>
