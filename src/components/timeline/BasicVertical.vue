<!-- BasicVertical — a line down the page that fills in as you scroll.
     contained: cards either side of the line. full-bleed: rows running
     edge to edge, picture on one side and copy on the other. -->
<template>
  <div ref="track" class="tlv" :class="bleed ? 'tlv--bleed' : 'container tlv--cards'">
    <div class="tlv-body">
      <span class="tlv-line" aria-hidden="true"><span :style="{ transform: `scaleY(${fill})` }" /></span>
      <ol class="tlv-list">
        <li v-for="(item, i) in items" :key="i" class="tlv-item" :class="{ 'is-past': pos >= i }">
          <span :ref="(el) => (dots[i] = el)" class="tlv-dot" aria-hidden="true" />
          <template v-if="bleed">
            <div class="tlv-media">
              <TimelineImage v-if="item.image" :item="item" sizes="(max-width: 760px) 100vw, 50vw" />
              <span v-else class="tlv-blank" aria-hidden="true">{{ item.date }}</span>
            </div>
            <div class="tlv-side"><TimelineCopy :item="item" /></div>
          </template>
          <article v-else class="card tlv-card">
            <TimelineImage v-if="item.image" :item="item" sizes="(max-width: 760px) 90vw, 520px" />
            <TimelineCopy :item="item" />
          </article>
        </li>
      </ol>
    </div>
  </div>
</template>

<script setup>
import { ref } from 'vue'
import TimelineCopy from './TimelineCopy.vue'
import TimelineImage from './TimelineImage.vue'
import { useScrollPosition } from './timeline.js'

defineProps({ items: { type: Array, required: true }, bleed: { type: Boolean, default: false } })

const track = ref(null)
const dots = []
const { pos, fill } = useScrollPosition(track, () => dots.filter(Boolean))
</script>

<style scoped>
.tlv-body { position: relative; --x: 50%; }
.tlv-list { list-style: none; }
.tlv-line { position: absolute; inset-block: 0; left: var(--x); width: 2px; margin-left: -1px; background: var(--border); }
.tlv-line > span { display: block; height: 100%; background: var(--accent); transform-origin: top; }
.tlv-item { position: relative; }
.tlv-dot {
  position: absolute; z-index: 2; left: var(--x); top: var(--dot-y); width: 16px; height: 16px; margin: -8px 0 0 -8px;
  border-radius: 50%; background: var(--tl-bg); border: 2px solid var(--border);
  transition: background 0.3s, border-color 0.3s, box-shadow 0.3s;
}
.is-past > .tlv-dot { background: var(--accent); border-color: var(--accent); box-shadow: 0 0 0 5px color-mix(in srgb, var(--accent) 18%, transparent); }

/* ── contained: cards ── */
.tlv--cards .tlv-item { --dot-y: 2.4rem; width: 50%; padding-right: 3rem; }
.tlv--cards .tlv-dot { left: 100%; }
.tlv--cards .tlv-item:nth-child(even) { margin-left: 50%; padding: 0 0 0 3rem; }
.tlv--cards .tlv-item:nth-child(even) > .tlv-dot { left: 0; }
.tlv--cards .tlv-item + .tlv-item { margin-top: -2rem; }
/* two picture cards are tall enough to overlap further without touching */
.tlv--cards .tlv-item:has(img) + .tlv-item:has(img) { margin-top: -8rem; }
.tlv-card { position: relative; overflow: hidden; }
.tlv-card :deep(.tl-copy) { padding: 1.6rem 1.75rem 1.75rem; }
.tlv-card img { width: 100%; aspect-ratio: 16 / 9; object-fit: cover; }
.tlv-card:hover { transform: translateY(-3px); box-shadow: var(--shadow-lg); }
/* arm from the line to the card */
.tlv--cards .tlv-item::before {
  content: ''; position: absolute; top: var(--dot-y); right: 0; width: 3rem; height: 2px; margin-top: -1px;
  background: var(--border); transition: background 0.3s;
}
.tlv--cards .tlv-item:nth-child(even)::before { right: auto; left: 0; }
.tlv--cards .tlv-item.is-past::before { background: var(--accent); }

/* ── full-bleed: rows ── */
.tlv--bleed { --tl-title-size: clamp(1.5rem, 2.6vw, 2.2rem); }
.tlv--bleed .tlv-line { z-index: 1; }
.tlv--bleed .tlv-item { --dot-y: 50%; display: grid; grid-template-columns: 1fr 1fr; min-height: clamp(20rem, 36vw, 34rem); }
.tlv-media { position: relative; overflow: hidden; background: var(--surface-2); display: grid; place-items: center; }
.tlv-media img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; transition: transform 0.9s ease; }
.tlv-item:hover .tlv-media img { transform: scale(1.03); }
.tlv-blank {
  padding: 1rem; text-align: center; font-family: var(--font-display); font-size: clamp(2.5rem, 8vw, 7rem); line-height: 1.05;
  color: color-mix(in srgb, var(--on-dark, #f3f4f6) 22%, transparent);
}
.tlv-side { display: flex; align-items: center; padding: 3rem clamp(2.5rem, 6vw, 6rem); }
.tlv-side > * { max-width: 30rem; }
.tlv--bleed .tlv-item:nth-child(even) > .tlv-media { order: 2; }
.tlv--bleed .tlv-item:nth-child(even) > .tlv-side { justify-content: flex-end; }

/* narrow screens and columns: everything to the right of the line */
@container (max-width: 760px) {
  .tlv--cards .tlv-body { --x: 8px; }
  .tlv--cards .tlv-item, .tlv--cards .tlv-item:nth-child(even) { width: 100%; margin-left: 0; padding: 0 0 0 2.5rem; }
  .tlv--cards .tlv-item > .tlv-dot, .tlv--cards .tlv-item:nth-child(even) > .tlv-dot { left: 8px; }
  .tlv--cards .tlv-item + .tlv-item, .tlv--cards .tlv-item:has(img) + .tlv-item:has(img) { margin-top: 1.5rem; }
  .tlv--cards .tlv-item::before, .tlv--cards .tlv-item:nth-child(even)::before { left: 8px; right: auto; width: 2rem; }

  /* the line runs behind the pictures and shows beside the copy */
  .tlv--bleed .tlv-body { --x: 1.75rem; }
  .tlv--bleed .tlv-item { grid-template-columns: 1fr; min-height: 0; }
  .tlv--bleed .tlv-item:nth-child(even) > .tlv-media { order: 0; }
  .tlv--bleed .tlv-item:nth-child(even) > .tlv-side { justify-content: flex-start; }
  .tlv--bleed .tlv-media { z-index: 1; aspect-ratio: 16 / 10; }
  .tlv--bleed .tlv-side { padding: 2.25rem 1.25rem 2.75rem 3.75rem; }
  .tlv--bleed .tlv-item { --dot-y: calc(62.5cqw + 2.8rem); }
}
</style>
