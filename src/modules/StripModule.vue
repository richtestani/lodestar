<!--
  StripModule — one thin row of short labels spread across the page:
  pillars under a hero, trust points, a "services at a glance" bar.
  Built mostly for before/after slots, but works as a plain section too.

  { module: 'strip', props: {
      items: ['Strategic Clarity', 'Transformation Leadership', 'Execution Oversight'],
      // or { label, to } per item to make one a link
      justify: 'between',   // between | even | center | start
      divider: 'top',       // top | bottom | both | none
  }}

  Colors come from the surrounding tokens (--text-muted, --border), so
  it reads correctly inside a dark hero or on a plain light page.
-->
<template>
  <div class="strip" :class="[`strip--${justify}`, `strip--divider-${divider}`]">
    <ul class="container strip-list">
      <li v-for="(item, i) in list" :key="i" class="strip-item">
        <RouterLink v-if="item.to" :to="item.to" class="strip-link">{{ item.label }}</RouterLink>
        <template v-else>{{ item.label }}</template>
      </li>
    </ul>
  </div>
</template>

<script setup>
import { computed } from 'vue'

const props = defineProps({
  items: { type: Array, default: () => [] },
  justify: { type: String, default: 'between' },
  divider: { type: String, default: 'top' },
})

const list = computed(() => props.items.map(it => typeof it === 'string' ? { label: it } : it))
</script>

<style scoped>
.strip--divider-top    { border-top: 1px solid var(--border); }
.strip--divider-bottom { border-bottom: 1px solid var(--border); }
.strip--divider-both   { border-block: 1px solid var(--border); }

.strip-list {
  list-style: none; margin: 0 auto;
  display: flex; flex-wrap: wrap; align-items: center; gap: 1rem 2rem;
  padding-block: clamp(1.25rem, 2.5vw, 1.75rem);
  font-family: var(--font-mono); font-size: 0.72rem; font-weight: 600;
  letter-spacing: 0.2em; text-transform: uppercase;
  color: var(--text-muted);
}
.strip--between .strip-list { justify-content: space-between; }
.strip--center  .strip-list { justify-content: center; }
.strip--start   .strip-list { justify-content: flex-start; }
.strip--even .strip-item    { flex: 1 1 0; text-align: center; }
.strip--even .strip-item:first-child { text-align: left; }
.strip--even .strip-item:last-child  { text-align: right; }

.strip-link { color: inherit; text-decoration: none; }
.strip-link:hover { color: var(--text); }

@media (max-width: 640px) {
  .strip-list { flex-direction: column; align-items: flex-start; gap: 0.75rem; }
  .strip--even .strip-item, .strip--even .strip-item:last-child { text-align: left; }
}
</style>
