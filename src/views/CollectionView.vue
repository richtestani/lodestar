<template>
  <main :class="{ 'mv-offset': !startsWithHero }">
    <SectionRenderer :key="category?.slug || ''" :sections="sections" :context="{ items: category ? category.items : page.items || [], collectionSlug: page.slug, collectionName: page.name, category, categories }" />
  </main>
</template>

<script setup>
// The listing page of a 'collection'-view page (e.g. /shop) — an
// ordered list of modules, same mechanism as the home page, with the
// collection's `items` threaded into every module as a prop (a module
// only uses it if it declares a matching prop — see collectionGrid for
// the reference implementation).
//
// Also the page of one category (/shop/shirts), when the collection has
// `categories`: the same modules, or `categorySections` if it has them,
// with only that category's items. `category` and `categories` are
// threaded in too — see collections/core.js for what they hold.
import { computed } from 'vue'
import SectionRenderer from '@/components/SectionRenderer.vue'
import { categoriesOf } from '@/collections/core.js'

const props = defineProps({ page: { type: Object, required: true }, category: { type: Object, default: null } })

const categories = computed(() => categoriesOf(props.page))
const sections = computed(() => (props.category && props.page.categorySections) || props.page.indexSections || [])

// A hero is designed to sit under the transparent fixed nav; anything else
// needs to be pushed below it so the nav doesn't overlap the first section.
const startsWithHero = computed(() => sections.value[0]?.module === 'hero')
</script>

<style scoped>
.mv-offset { padding-top: var(--nav-height); }
</style>
