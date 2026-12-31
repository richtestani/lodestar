<!-- TimelineCopy — one item's date, title, text and link. Used by every
     timeline layout. `quietDate` keeps the date for screen readers and
     search engines when the layout already shows it large. -->
<template>
  <div class="tl-copy">
    <p v-if="item.date" class="eyebrow tl-date" :class="{ 'sr-only': quietDate }">{{ item.date }}</p>
    <RichText v-if="item.title" as="h3" class="tl-title" :text="item.title" />
    <RichText v-if="item.text" as="p" class="tl-text" :text="item.text" />
    <template v-if="item.cta">
      <a v-if="/^(https?:|mailto:|tel:)/i.test(item.cta.to)" :href="item.cta.to" class="btn btn--link tl-cta">{{ item.cta.label }} →</a>
      <RouterLink v-else :to="item.cta.to" class="btn btn--link tl-cta">{{ item.cta.label }} →</RouterLink>
    </template>
  </div>
</template>

<script setup>
import RichText from '@/components/prose/RichText.vue'
defineProps({ item: { type: Object, required: true }, quietDate: { type: Boolean, default: false } })
</script>

<style scoped>
.tl-title { font-size: var(--tl-title-size, 1.3rem); }
.tl-date + .tl-title { margin-top: 0.5rem; }
.tl-date.sr-only + .tl-title { margin-top: 0; }
.tl-text { margin-top: 0.7rem; color: var(--text-muted); }
.tl-cta { margin-top: 1.25rem; }
.sr-only { position: absolute; width: 1px; height: 1px; margin: -1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
</style>
