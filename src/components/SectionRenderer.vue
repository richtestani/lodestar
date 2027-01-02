<template>
  <template v-for="(section, i) in sections" :key="i">
    <!-- before: always outside the module, as siblings -->
    <div v-if="slotItems(section, 'before').length" class="ls-slot ls-slot--before" :data-for="section.module">
      <SectionRenderer :sections="slotItems(section, 'before')" :context="context" nested :depth="depth + 1" />
    </div>

    <!-- Wrapped in lodestar-pro-modules' SectionMotion when it's installed
         and this is a top-level page section (not a RowLayout column). -->
    <SectionMotion v-if="SectionMotion && !nested" :module="section.module" :override="section.motion">
      <component :is="moduleFor(section.module)" :id="section.id" v-bind="propsFor(section)">
        <template v-if="rendersInside(section, 'after')" #after>
          <SectionRenderer :sections="slotItems(section, 'after')" :context="context" nested :depth="depth + 1" />
        </template>
      </component>
    </SectionMotion>
    <component v-else :is="moduleFor(section.module)" :id="section.id" v-bind="propsFor(section)">
      <template v-if="rendersInside(section, 'after')" #after>
        <SectionRenderer :sections="slotItems(section, 'after')" :context="context" nested :depth="depth + 1" />
      </template>
    </component>

    <!-- after: outside the module, unless the module renders it itself -->
    <div
      v-if="slotItems(section, 'after').length && !rendersInside(section, 'after')"
      class="ls-slot ls-slot--after" :data-for="section.module"
    >
      <SectionRenderer :sections="slotItems(section, 'after')" :context="context" nested :depth="depth + 1" />
    </div>
  </template>
</template>

<script setup>
// Renders an ordered list of modules from the registry. Used by HomeView
// (site.homeSections), RowLayout (each column of a 'rows' page), and
// CollectionView/CollectionItemView ('collection'-view pages).
//
// before / after — every section entry can carry modules to render
// around it, same shape as any other section entry:
//
//   { module: 'chartHero', props: { … },
//     after: [ { module: 'strip', props: { items: ['A', 'B', 'C'] } } ] }
//
// `before` always renders just ahead of the module, outside it. `after`
// renders just behind it, outside — unless the module opts in to
// rendering it inside its own container (so it shares the module's
// background, width, sticky behavior…). A module opts in with
//
//   defineOptions({ lodestarSlots: ['after'] })
//
// and a <slot name="after" /> wherever it belongs in its markup. The
// config doesn't change either way. Slot modules are one level deep:
// a module inside before/after can't carry its own before/after.
import { moduleRegistry } from '@/modules/registry.js'
import { BASE_MODULES } from '@/modules/manifest.js'
import { moduleDefaults } from '@/site.config.js'

// Optional — resolves to null if lodestar-pro-modules isn't installed.
// Same pickup pattern as modules/registry.js and App.vue's MegaNav.
const proMotionMatches = import.meta.glob('./pro/SectionMotion.vue', { eager: true })
const SectionMotion = Object.values(proMotionMatches)[0]?.default || null

const MAX_SLOT_DEPTH = 1

const props = defineProps({
  sections: { type: Array, default: () => [] },
  // Extra props threaded into every module in this list — e.g. a
  // collection's `items` on its index page, or one `item` on its detail
  // page (see CollectionView.vue / CollectionItemView.vue). A module
  // only gets what it declares a matching prop for.
  context: { type: Object, default: () => ({}) },
  // True when rendering modules inside a RowLayout column — those aren't
  // page sections, so section-level wrappers (e.g. pro SectionMotion) skip them.
  nested: { type: Boolean, default: false },
  // How many before/after levels deep this list is. Slot modules don't
  // get slots of their own past MAX_SLOT_DEPTH.
  depth: { type: Number, default: 0 },
})

function moduleFor(name) {
  const c = moduleRegistry[name]
  if (!c) {
    console.warn(BASE_MODULES.includes(name)
      ? `[lodestar] unknown module "${name}"`
      : `[lodestar] module "${name}" isn't registered — if it's a premium module, make sure lodestar-pro-modules or lodestar-pro-themes is installed (see README)`)
  }
  return c
}

// `id` on a section entry (a sibling of `module`, not inside `props`) lands
// on the module's root element via attribute fallthrough, so in-page links
// like `/#services` can target it. `before` / `after` are siblings too, so
// they never reach the module as props.

// Precedence, lowest to highest: a module's sitewide default
// (config/modules/<name>.js, optional) < page-supplied context
// (items/item) < the instance's own props in homeSections/sections —
// the more specific one always wins.
function propsFor(section) {
  // context a module has no prop for would end up as attributes in the HTML
  const declared = moduleRegistry[section.module]?.props || {}
  const context = Object.fromEntries(Object.entries(props.context).filter(([k]) => (Array.isArray(declared) ? declared.includes(k) : k in declared)))
  return { ...(moduleDefaults[section.module] || {}), ...context, ...(section.props || {}) }
}

function slotItems(section, name) {
  if (props.depth >= MAX_SLOT_DEPTH) {
    if (section[name]) console.warn(`[lodestar] "${section.module}" is inside a before/after slot, so its own "${name}" is ignored`)
    return []
  }
  const items = section[name]
  return Array.isArray(items) ? items : items ? [items] : []
}

function rendersInside(section, name) {
  return slotItems(section, name).length > 0 &&
    (moduleRegistry[section.module]?.lodestarSlots || []).includes(name)
}
</script>
