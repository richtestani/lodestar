<!-- TimelineImage — an item's picture, resized for its slot. `focus` keeps
     that part in view when the image is cropped ('top', '30% 50%'…). -->
<template>
  <img
    :src="asset(item.image)" :srcset="srcset(item.image) || undefined" :sizes="srcset(item.image) ? sizes : undefined"
    :alt="decorative ? '' : item.alt || ''" loading="lazy" draggable="false"
    :style="item.focus ? { objectPosition: item.focus } : null"
  />
</template>

<script setup>
import { asset, srcset } from '@/composables/useAssets.js'
defineProps({
  item: { type: Object, required: true },
  sizes: { type: String, default: '100vw' },
  decorative: { type: Boolean, default: false },
})
</script>
