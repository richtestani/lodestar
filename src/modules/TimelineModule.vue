<!--
  TimelineModule — a history, a process, a roadmap: anything with stops
  in order.

  { module: 'timeline', props: {
      variant:   'basic',       // basic | journey
      direction: 'vertical',    // vertical | horizontal
      width:     'contained',   // contained | full-bleed
      eyebrow: 'Our story', title: 'Twelve years at the bench', intro: '…',
      items: [
        { date: '2014', title: 'A borrowed bench', text: '…', image: 'bench.jpg', alt: '…' },
        { date: 'Spring 2017', title: 'The first shop', text: '…', cta: { label: 'Visit', to: '/contact' } },
        { date: 'Today', title: 'Still small', text: '…' },
      ],
  }}

  The three settings combine freely:

                 vertical                          horizontal
    basic        a line that fills as you scroll   cards along a line you swipe
    journey      a year that rolls as you scroll   a dial you drag through time

  Each lives in components/timeline/. Dates can be anything: with a year in
  every one, journeys count through the years; otherwise ('Phase 1') they
  show the dates as written.
-->
<template>
  <section
    class="section tl" :class="{ 'section--surface': surface && tone !== 'dark', 'tl--dark': tone === 'dark', 'tl--flush': isFlush }"
  >
    <div v-if="eyebrow || title || intro" class="container">
      <div class="section-head" :class="{ 'is-center': centered }">
        <p v-if="eyebrow" class="eyebrow">{{ eyebrow }}</p>
        <RichText v-if="title" as="h2" class="h-title" :text="title" />
        <RichText v-if="intro" as="p" :text="intro" />
      </div>
    </div>
    <component :is="layout" v-if="items.length" :items="items" :bleed="bleed" v-bind="extras" />
  </section>
</template>

<script setup>
import { computed } from 'vue'
import RichText from '@/components/prose/RichText.vue'
import { plainText } from '@/components/prose/richText.js'
import BasicVertical from '@/components/timeline/BasicVertical.vue'
import BasicHorizontal from '@/components/timeline/BasicHorizontal.vue'
import JourneyVertical from '@/components/timeline/JourneyVertical.vue'
import JourneyHorizontal from '@/components/timeline/JourneyHorizontal.vue'
import { oneOf } from '@/components/timeline/timeline.js'

const props = defineProps({
  eyebrow: String, title: { type: String, default: '' }, intro: String,
  // { date, title, text, image, alt, focus, cta: { label, to }, year } — all
  // optional. `year` places an item whose `date` has no year in it.
  items: { type: Array, default: () => [] },
  variant: oneOf('basic', 'journey'),
  direction: oneOf('vertical', 'horizontal'),
  width: oneOf('contained', 'full-bleed'),
  // the horizontal journey's ruler: 'time' spaces stops by the years between
  // them, 'even' spaces them equally
  scale: oneOf('time', 'even'),
  // tinted band behind the section
  surface: { type: Boolean, default: false },
  // 'dark' — the section on the dark panel (surface-2), light text
  tone: oneOf('light', 'dark'),
})

const bleed = computed(() => props.width === 'full-bleed')
const horizontal = computed(() => props.direction === 'horizontal')
const journey = computed(() => props.variant === 'journey')
const layout = computed(() => (journey.value
  ? horizontal.value ? JourneyHorizontal : JourneyVertical
  : horizontal.value ? BasicHorizontal : BasicVertical))

const extras = computed(() => ({
  ...(layout.value !== BasicVertical && { label: plainText(props.title) || 'Timeline' }),
  ...(layout.value === JourneyHorizontal && { scale: props.scale }),
}))

const centered = computed(() => layout.value === BasicVertical)
// these fill their band to the edges, so no padding is left under them
const isFlush = computed(() => bleed.value && layout.value !== BasicHorizontal)
</script>

<style scoped>
/* layouts size themselves to this, not the window, so a timeline in half
   a row gets the narrow layout */
.tl { container-type: inline-size; --accent: var(--label-color, var(--primary)); --tl-bg: var(--bg); }
.tl.section--surface { --tl-bg: var(--surface); }
.tl--flush { padding-bottom: 0; }
.tl--flush:not(:has(> .container:first-child)) { padding-top: 0; }

/* same dark panel as the features module */
.tl--dark {
  --ink: var(--on-dark, #f3f4f6);
  --text: var(--ink);
  --text-muted: color-mix(in srgb, var(--ink) 68%, transparent);
  --border: color-mix(in srgb, var(--ink) 20%, transparent);
  --surface: color-mix(in srgb, var(--ink) 5%, var(--surface-2));
  --label-color: color-mix(in srgb, var(--primary) 55%, var(--ink));
  --shadow: none; --tl-bg: var(--surface-2);
  background: var(--surface-2); color: var(--text);
}
.tl--dark :deep(.btn--link) { color: var(--label-color); }

/* round arrow buttons, shared by the horizontal layouts */
.tl :deep(.tl-arrow) {
  flex: none; width: 2.75rem; height: 2.75rem; border-radius: 50%; cursor: pointer;
  font: inherit; line-height: 1; color: var(--text); background: transparent; border: 1px solid var(--border);
  transition: background 0.2s, color 0.2s, border-color 0.2s, opacity 0.2s;
}
.tl :deep(.tl-arrow:hover:not(:disabled)) { background: var(--text); border-color: var(--text); color: var(--tl-bg); }
.tl :deep(.tl-arrow:disabled) { opacity: 0.35; cursor: default; }
</style>
