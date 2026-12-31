<!-- JourneyHorizontal — a dial you drag through time. The year rolls as the
     ruler moves under the needle, then settles on the nearest stop. Spacing
     on the ruler follows the real time between stops (`scale: 'even'` turns
     that off). Drag, swipe, trackpad, arrow keys, tap a date or use the
     buttons. contained: a panel. full-bleed: the picture fills the band. -->
<template>
  <div :class="{ container: !bleed }">
    <div
      ref="root" class="tld" :class="bleed ? 'tld--bleed' : 'card tld--panel'"
      @pointerdown="onDown" @pointermove="onMove" @pointerup="onUp" @pointercancel="onUp"
    >
      <div class="tld-stage" :class="{ 'no-media': !pictured.length }">
        <div v-if="pictured.length" class="tld-media">
          <TimelineImage
            v-for="i in pictured" :key="i" :item="items[i]" :decorative="i !== picture"
            :sizes="bleed ? '100vw' : '(max-width: 760px) 100vw, 640px'" :class="{ 'is-shown': i === picture }"
          />
        </div>
        <div class="tld-copy">
          <TimelineCounter class="tld-year" :items="items" :years="years" :pos="pos" />
          <!-- every item stays in the page, stacked, so the panel keeps one
               height and search engines see all of them -->
          <div class="tld-stack">
            <article v-for="(item, i) in items" :key="i" :class="{ 'is-shown': i === active }" :inert="i !== active">
              <TimelineCopy :item="item" :quiet-date="!years || String(item.date) === String(years[i])" />
            </article>
          </div>
        </div>
      </div>

      <div class="tld-controls">
        <button type="button" class="tl-arrow" aria-label="Earlier" :disabled="active === 0" @click="step(-1)">←</button>
        <div
          ref="dial" class="tld-dial" :class="{ 'is-dragging': dragging }" role="slider" tabindex="0"
          :aria-label="label" aria-valuemin="1" :aria-valuemax="items.length" :aria-valuenow="active + 1" :aria-valuetext="describe(active)"
          @keydown="onKey"
        >
          <div class="tld-tape" :style="{ transform: `translateX(${-x}px)` }">
            <span v-for="(t, i) in ticks" :key="i" class="tld-tick" :style="{ left: t + 'px' }" />
            <span v-for="(item, i) in items" :key="'s' + i" class="tld-mark" :class="{ 'is-shown': i === active }" :style="{ left: xs[i] + 'px' }">{{ item.date }}</span>
          </div>
          <span class="tld-needle" />
        </div>
        <button type="button" class="tl-arrow" aria-label="Later" :disabled="active === items.length - 1" @click="step(1)">→</button>
      </div>
      <p class="sr-only" role="status">{{ status }}</p>
    </div>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { plainText } from '@/components/prose/richText.js'
import TimelineCopy from './TimelineCopy.vue'
import TimelineCounter from './TimelineCounter.vue'
import TimelineImage from './TimelineImage.vue'
import { clamp, dialStops, dialTicks, positionOf, reducedMotion, yearsOf } from './timeline.js'

const props = defineProps({
  items: { type: Array, required: true },
  bleed: { type: Boolean, default: false },
  scale: { type: String, default: 'time' },
  label: { type: String, default: 'Timeline' },
})

const years = computed(() => yearsOf(props.items))
const xs = computed(() => dialStops(props.items, years.value, props.scale))
const ticks = computed(() => dialTicks(xs.value, years.value))
const end = computed(() => xs.value.at(-1))

const x = ref(0) // px along the ruler, under the needle
const pos = computed(() => positionOf(xs.value, x.value))
const active = computed(() => Math.round(pos.value))

// An item without a picture keeps the one before it.
const pictured = computed(() => props.items.flatMap((item, i) => (item.image ? [i] : [])))
const picture = computed(() => pictured.value.filter((i) => i <= active.value).at(-1) ?? pictured.value[0])

const describe = (i) => [props.items[i]?.date, plainText(props.items[i]?.title)].filter(Boolean).join(': ')
const nearest = (at) => Math.round(positionOf(xs.value, at))

// ── gliding to a stop ──
let frame = 0
let target = 0 // the stop we're at or heading for, so quick clicks add up
function glide(i) {
  target = clamp(i, 0, props.items.length - 1)
  cancelAnimationFrame(frame)
  const from = x.value
  const distance = xs.value[target] - from
  if (reducedMotion() || Math.abs(distance) < 0.5) { x.value = xs.value[target]; return }
  const time = clamp(Math.abs(distance) * 1.6, 350, 900)
  let start
  const tick = (now) => {
    start ??= now
    const t = Math.min(1, (now - start) / time)
    x.value = from + distance * (1 - (1 - t) ** 4)
    if (t < 1) frame = requestAnimationFrame(tick)
  }
  frame = requestAnimationFrame(tick)
}

const status = ref('')
function step(by) {
  glide(target + by)
  status.value = describe(target)
}
function onKey(e) {
  const to = {
    ArrowRight: target + 1, ArrowUp: target + 1, ArrowLeft: target - 1, ArrowDown: target - 1,
    Home: 0, End: props.items.length - 1,
  }[e.key]
  if (to === undefined || e.metaKey || e.ctrlKey || e.altKey) return
  e.preventDefault()
  glide(to)
}

// ── dragging ── a mouse drags the dial; a finger can swipe anywhere
const root = ref(null)
const dial = ref(null)
const dragging = ref(false)
let drag = null
function onDown(e) {
  const onDial = dial.value.contains(e.target)
  if (e.button !== 0 || (!onDial && (e.pointerType === 'mouse' || e.target.closest('a, button')))) return
  cancelAnimationFrame(frame)
  drag = { id: e.pointerId, from: e.clientX, x: x.value, onDial, last: e.clientX, time: e.timeStamp, speed: 0 }
}
function onMove(e) {
  if (!drag || e.pointerId !== drag.id) return
  if (!dragging.value) {
    if (Math.abs(e.clientX - drag.from) < 5) return
    dragging.value = true
    root.value.setPointerCapture(e.pointerId)
  }
  const elapsed = e.timeStamp - drag.time
  if (elapsed > 0) drag.speed = 0.6 * drag.speed + 0.4 * ((drag.last - e.clientX) / elapsed)
  drag.last = e.clientX
  drag.time = e.timeStamp
  const to = drag.x - (e.clientX - drag.from)
  // past either end it stretches a little, then springs back
  x.value = to < 0 ? to * 0.25 : to > end.value ? end.value + (to - end.value) * 0.25 : to
}
function onUp(e) {
  if (!drag || e.pointerId !== drag.id) return
  if (dragging.value) {
    const idle = e.timeStamp - drag.time > 80
    glide(nearest(x.value + (idle ? 0 : drag.speed * 180)))
  } else if (drag.onDial && e.type === 'pointerup') {
    const box = dial.value.getBoundingClientRect()
    glide(nearest(x.value + e.clientX - (box.left + box.width / 2)))
  } else {
    glide(target)
  }
  drag = null
  dragging.value = false
}

// Sideways trackpad scrolling. Vertical scrolling is left to the page.
let settle
function onWheel(e) {
  if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return
  e.preventDefault()
  cancelAnimationFrame(frame)
  x.value = clamp(x.value + e.deltaX, 0, end.value)
  clearTimeout(settle)
  settle = setTimeout(() => glide(nearest(x.value)), 120)
}
// Vue's @wheel can be passive in some browsers, and this needs preventDefault
onMounted(() => dial.value.addEventListener('wheel', onWheel, { passive: false }))
onBeforeUnmount(() => { cancelAnimationFrame(frame); clearTimeout(settle) })
</script>

<style scoped>
.tld { position: relative; overflow: hidden; touch-action: pan-y; }
.tld-stage { position: relative; }
.tld-media { position: relative; overflow: hidden; }
.tld-media img {
  position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover;
  opacity: 0; transform: scale(1.05); transition: opacity 0.6s ease, transform 1.2s ease;
}
.tld-media .is-shown { opacity: 1; transform: none; }
.tld-year { font-size: clamp(4rem, 13cqw, 9.5rem); margin-left: -0.04em; color: var(--accent); }
.tld-stack { display: grid; margin-top: 0.75rem; }
.tld-stack > article {
  grid-area: 1 / 1; opacity: 0; visibility: hidden; transform: translateY(8px);
  transition: opacity 0.25s, transform 0.25s, visibility 0s 0.25s;
}
.tld-stack > .is-shown { opacity: 1; visibility: visible; transform: none; transition: opacity 0.35s 0.12s, transform 0.35s 0.12s, visibility 0s; }

/* ── the dial ── */
.tld-controls { position: relative; display: flex; align-items: center; gap: 1rem; padding: 1.25rem clamp(1rem, 3cqw, 2rem); }
.tld-dial {
  position: relative; flex: 1; min-width: 0; height: 5rem; overflow: hidden; cursor: grab; user-select: none; -webkit-user-select: none;
  -webkit-mask-image: linear-gradient(90deg, transparent, #000 18%, #000 82%, transparent);
  mask-image: linear-gradient(90deg, transparent, #000 18%, #000 82%, transparent);
}
.tld-dial.is-dragging { cursor: grabbing; }
/* the mask would hide a normal focus ring, so the needle and dates show it */
.tld-dial:focus-visible { outline: none; }
.tld-dial:focus-visible .tld-needle { width: 6px; box-shadow: 0 0 0 4px color-mix(in srgb, var(--accent) 35%, transparent); }
.tld-tape { position: absolute; left: 50%; top: 0; height: 100%; will-change: transform; }
.tld-tick { position: absolute; top: 1.1rem; width: 1px; height: 0.7rem; background: var(--text-muted); opacity: 0.5; }
.tld-mark {
  position: absolute; top: 2.9rem; transform: translateX(-50%); white-space: nowrap;
  font-size: 0.85rem; color: var(--text-muted); transition: color 0.3s;
}
.tld-mark::before { content: ''; position: absolute; bottom: calc(100% + 0.35rem); left: 50%; width: 2px; height: 1.45rem; margin-left: -1px; background: currentColor; }
.tld-mark:hover, .tld-mark.is-shown { color: var(--text); }
.tld-mark.is-shown { font-weight: 600; }
.tld-needle { position: absolute; left: 50%; top: 0.5rem; width: 4px; height: 2.1rem; border-radius: 4px; transform: translateX(-50%); background: var(--accent); }

/* ── contained ── */
.tld--panel .tld-stage { display: grid; grid-template-columns: 1fr 1fr; min-height: 27rem; }
.tld--panel .tld-stage.no-media { grid-template-columns: 1fr; min-height: 0; }
.tld--panel .tld-copy { order: -1; align-self: center; padding: clamp(1.5rem, 4cqw, 3.25rem); }
.tld--panel .tld-controls { border-top: 1px solid var(--border); }

/* ── full-bleed ── */
.tld--bleed {
  --ink: var(--on-dark, #f3f4f6);
  --text: var(--ink);
  --text-muted: color-mix(in srgb, var(--ink) 80%, transparent);
  --border: color-mix(in srgb, var(--ink) 30%, transparent);
  --label-color: color-mix(in srgb, var(--primary) 45%, var(--ink));
  --accent: var(--ink); --tl-bg: var(--surface-2);
  --tl-title-size: clamp(1.5rem, 3vw, 2.4rem);
  background: var(--surface-2); color: var(--text);
}
.tld--bleed .tld-stage { position: static; }
.tld--bleed .tld-media { position: absolute; inset: 0; }
.tld--bleed .tld-media::after {
  content: ''; position: absolute; inset: 0;
  background:
    linear-gradient(0deg, var(--surface-2), transparent 55%),
    linear-gradient(90deg, color-mix(in srgb, var(--surface-2) 88%, transparent), color-mix(in srgb, var(--surface-2) 25%, transparent));
}
.tld--bleed .tld-copy {
  position: relative; max-width: var(--maxw); margin-inline: auto; min-height: min(38rem, 72vh);
  display: flex; flex-direction: column; justify-content: flex-end;
  padding: clamp(3rem, 8vw, 6rem) clamp(1.25rem, 4vw, 3rem) 1.5rem;
}
.tld--bleed .tld-year { font-size: clamp(5rem, 19cqw, 17rem); }
.tld--bleed .tld-stack { max-width: 34rem; }
.tld--bleed .tld-controls { padding-bottom: 2rem; }
.tld--bleed :deep(.btn--link) { color: var(--label-color); }

@container (max-width: 760px) {
  .tld--panel .tld-stage { grid-template-columns: 1fr; min-height: 0; }
  .tld--panel .tld-copy { order: 0; align-self: start; }
  .tld--panel .tld-media { aspect-ratio: 16 / 10; }
  .tld-year { font-size: 24cqw; }
  .tld--bleed .tld-year { font-size: 32cqw; }
  .tld-controls { gap: 0.5rem; }
}
.sr-only { position: absolute; width: 1px; height: 1px; margin: -1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
</style>
