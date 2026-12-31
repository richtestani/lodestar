<!-- TimelineCounter — the big date in a journey. With `years` it's an
     odometer that rolls through every year between two stops; otherwise it
     shows the current item's `date`. Decorative: each item carries its own
     date as text, so this is hidden from screen readers. -->
<template>
  <div class="tl-counter" aria-hidden="true">
    <span v-if="years" class="tl-digits">
      <span v-for="(offset, i) in wheels" :key="i" class="tl-wheel">
        <span class="tl-strip" :style="{ transform: `translateY(${(-offset / 11) * 100}%)` }">
          <span v-for="(d, k) in STRIP" :key="k">{{ d }}</span>
        </span>
      </span>
    </span>
    <Transition v-else name="tl-swap" mode="out-in">
      <span :key="label" class="tl-label" :style="{ '--chars': longest }">{{ label }}</span>
    </Transition>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { clamp, valueAt } from './timeline.js'

const props = defineProps({
  items: { type: Array, required: true },
  years: { type: Array, default: null },
  pos: { type: Number, default: 0 },
})

const STRIP = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 0]

// Like a real odometer: the ones wheel turns steadily, and each wheel to
// its left only moves while the one beside it rolls from 9 over to 0.
const wheels = computed(() => {
  const exact = valueAt(props.years, props.pos)
  // each digit rests, then rolls: stopping between two years rarely
  // leaves a wheel halfway
  const t = clamp((exact % 1 - 0.3) / 0.4, 0, 1)
  const year = Math.floor(exact) + t * t * (3 - 2 * t)
  return [1000, 100, 10, 1].map((place) => {
    const digit = Math.floor(year / place) % 10
    return digit + (place === 1 ? year % 1 : Math.max(0, (year % place) - (place - 1)))
  })
})

const label = computed(() => props.items[Math.round(props.pos)]?.date ?? '')
const longest = computed(() => Math.max(4, ...props.items.map((i) => String(i.date ?? '').length)))
</script>

<style scoped>
.tl-counter {
  font-family: var(--font-display); font-weight: var(--display-weight, 600);
  font-variant-numeric: lining-nums tabular-nums; letter-spacing: -0.03em;
  line-height: 1.2; user-select: none;
}
.tl-digits { display: inline-flex; }
.tl-wheel {
  height: 1.2em; overflow: hidden;
  -webkit-mask-image: linear-gradient(transparent, #000 9%, #000 91%, transparent);
  mask-image: linear-gradient(transparent, #000 9%, #000 91%, transparent);
}
.tl-strip { display: flex; flex-direction: column; text-align: center; will-change: transform; }
.tl-strip > span { height: 1.2em; }
/* words are longer than years: shrink to about the same width */
.tl-label { display: inline-block; font-size: min(1em, calc(1em * 5 / var(--chars))); white-space: nowrap; }
.tl-swap-enter-active, .tl-swap-leave-active { transition: opacity 0.18s, transform 0.18s; }
.tl-swap-enter-from { opacity: 0; transform: translateY(0.15em); }
.tl-swap-leave-to { opacity: 0; transform: translateY(-0.15em); }
</style>
