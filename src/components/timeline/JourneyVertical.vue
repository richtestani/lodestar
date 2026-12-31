<!-- JourneyVertical — scrolling moves you through time. The big year stays
     put and rolls from stop to stop. contained: year and a clickable index
     beside the story. full-bleed: each item's picture fills the screen
     behind it and fades into the next. -->
<template>
  <div ref="track" class="tls" :class="bleed ? 'tls--bleed' : 'container tls--split'">
    <div class="tls-pin">
      <div v-if="bleed" class="tls-backdrop" aria-hidden="true">
        <TimelineImage
          v-for="i in pictured" :key="i" :item="items[i]" decorative :class="{ 'is-shown': i === picture }"
        />
      </div>
      <TimelineCounter class="tls-year" :items="items" :years="years" :pos="at" />
      <nav class="tls-index" :aria-label="`${label}: jump to`">
        <button
          v-for="(item, i) in items" :key="i" type="button"
          :aria-label="[item.date, plainText(item.title)].filter(Boolean).join(': ')"
          :aria-current="i === active ? 'step' : undefined" @click="scrollToStop(i)"
        ><span>{{ item.date }}</span></button>
      </nav>
    </div>
    <ol class="tls-list">
      <li v-for="(item, i) in items" :key="i" class="tls-item" :class="{ 'is-current': i === active }">
        <article :ref="(el) => (stops[i] = el)" class="tls-stop">
          <TimelineImage v-if="!bleed && item.image" :item="item" sizes="(max-width: 760px) 90vw, 620px" />
          <TimelineCopy :item="item" />
        </article>
      </li>
    </ol>
  </div>
</template>

<script setup>
import { computed, ref } from 'vue'
import { plainText } from '@/components/prose/richText.js'
import TimelineCopy from './TimelineCopy.vue'
import TimelineCounter from './TimelineCounter.vue'
import TimelineImage from './TimelineImage.vue'
import { useScrollPosition, yearsOf } from './timeline.js'

const props = defineProps({
  items: { type: Array, required: true },
  bleed: { type: Boolean, default: false },
  label: { type: String, default: 'Timeline' },
})

const track = ref(null)
const stops = []
const { pos, scrollToStop } = useScrollPosition(track, () => stops.filter(Boolean))

const years = computed(() => yearsOf(props.items))
const at = computed(() => Math.max(0, pos.value))
const active = computed(() => Math.round(at.value))

// An item without a picture keeps the one before it.
const pictured = computed(() => props.items.flatMap((item, i) => (item.image ? [i] : [])))
const picture = computed(() => pictured.value.filter((i) => i <= active.value).at(-1) ?? pictured.value[0])
</script>

<style scoped>
.tls-list { list-style: none; }
.tls-index button { font: inherit; color: inherit; background: none; border: 0; cursor: pointer; }

/* ── contained ── */
.tls--split { display: grid; grid-template-columns: 5fr 6fr; gap: clamp(2rem, 6cqw, 6rem); align-items: start; }
.tls--split .tls-pin { position: sticky; top: calc(var(--nav-height) + 10vh); }
.tls--split .tls-year { font-size: clamp(4rem, 15cqw, 11rem); color: var(--accent); margin-left: -0.04em; }
.tls--split .tls-index { display: flex; flex-direction: column; align-items: flex-start; margin-top: 1.25rem; }
.tls--split .tls-index button {
  display: flex; align-items: center; gap: 0.75rem; padding: 0.3rem 0; font-size: 0.9rem; color: var(--text-muted); transition: color 0.3s;
}
.tls--split .tls-index button::before { content: ''; width: 1.25rem; height: 2px; background: var(--border); transition: width 0.3s, background 0.3s; }
.tls--split .tls-index button:hover { color: var(--text); }
.tls--split .tls-index [aria-current] { color: var(--text); font-weight: 600; }
.tls--split .tls-index [aria-current]::before { width: 3rem; background: var(--accent); }
.tls--split .tls-item + .tls-item { margin-top: clamp(4rem, 16vh, 9rem); }
.tls--split .tls-stop { --tl-title-size: clamp(1.4rem, 2.4vw, 1.9rem); }
.tls--split img {
  width: 100%; aspect-ratio: 4 / 3; object-fit: cover; border-radius: var(--radius); margin-bottom: 1.5rem;
  filter: grayscale(1); opacity: 0.55; transition: filter 0.6s, opacity 0.6s;
}
.tls--split .is-current img { filter: none; opacity: 1; }

/* ── full-bleed ── pin and list share one grid cell, so the list scrolls over the pin */
.tls--bleed {
  --ink: var(--on-dark, #f3f4f6);
  --text: var(--ink);
  --text-muted: color-mix(in srgb, var(--ink) 80%, transparent);
  --label-color: color-mix(in srgb, var(--primary) 45%, var(--ink));
  --tl-title-size: clamp(1.5rem, 2.6vw, 2.1rem);
  display: grid; background: var(--surface-2); color: var(--text);
}
.tls--bleed > * { grid-area: 1 / 1; min-width: 0; }
.tls--bleed .tls-pin { position: sticky; top: 0; height: 100vh; height: 100svh; overflow: hidden; }
.tls-backdrop { position: absolute; inset: 0; }
.tls-backdrop img {
  position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover;
  opacity: 0; transform: scale(1.06); transition: opacity 0.9s ease, transform 1.6s ease;
}
.tls-backdrop .is-shown { opacity: 1; transform: none; }
.tls-backdrop::after { content: ''; position: absolute; inset: 0; background: color-mix(in srgb, var(--surface-2) 48%, transparent); }
.tls--bleed .tls-year {
  position: absolute; top: 50%; left: clamp(1.25rem, 5cqw, 5rem); transform: translateY(-50%);
  font-size: clamp(5rem, 21cqw, 24rem);
}
.tls--bleed .tls-index {
  position: absolute; z-index: 1; right: clamp(0.5rem, 1.5cqw, 1.5rem); top: 50%; transform: translateY(-50%);
  display: flex; flex-direction: column;
}
.tls--bleed .tls-index button { position: relative; width: 28px; height: 28px; }
.tls--bleed .tls-index button::before {
  content: ''; position: absolute; inset: 9px; border-radius: 50%; background: var(--ink); opacity: 0.45; transition: opacity 0.3s, transform 0.3s;
}
.tls--bleed .tls-index [aria-current]::before { opacity: 1; transform: scale(1.5); }
.tls--bleed .tls-index span {
  position: absolute; right: 100%; top: 50%; transform: translateY(-50%); padding: 0.15rem 0.6rem; white-space: nowrap;
  font-size: 0.8rem; border-radius: 4px; background: var(--surface-2); opacity: 0; pointer-events: none; transition: opacity 0.2s;
}
.tls--bleed .tls-index button:hover span, .tls--bleed .tls-index button:focus-visible span { opacity: 1; }
.tls--bleed .tls-list { position: relative; pointer-events: none; }
.tls--bleed .tls-item {
  min-height: 100vh; min-height: 100svh; display: flex; align-items: center; justify-content: flex-end;
  padding: calc(var(--nav-height) + 1rem) clamp(3.5rem, 7cqw, 7rem) 2rem 1.25rem;
}
.tls--bleed .tls-stop {
  pointer-events: auto; width: min(27rem, 100%); padding: 2rem; border-radius: var(--radius);
  background: color-mix(in srgb, var(--surface-2) 80%, transparent); backdrop-filter: blur(12px);
  border: 1px solid color-mix(in srgb, var(--ink) 14%, transparent);
}
.tls--bleed .tls-stop :deep(.btn--link) { color: var(--label-color); }

@container (max-width: 760px) {
  /* the year becomes a bar that stays under the site header */
  .tls--split { grid-template-columns: minmax(0, 1fr); gap: 1.5rem; }
  .tls--split .tls-pin { top: var(--nav-height); z-index: 2; background: var(--tl-bg); border-bottom: 1px solid var(--border); }
  .tls--split .tls-year { font-size: 3.5rem; }
  .tls--split .tls-index { display: none; }

  .tls--bleed .tls-year { top: calc(var(--nav-height) + 1rem); transform: none; font-size: 30cqw; }
  .tls--bleed .tls-item { align-items: flex-end; padding: calc(var(--nav-height) + 40cqw) 2.75rem 2rem 1.25rem; }
  .tls--bleed .tls-stop { padding: 1.5rem; }
}
</style>
