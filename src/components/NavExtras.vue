<template>
  <div v-if="items.length" class="nav-extras">
    <component :is="item" v-for="(item, i) in items" :key="i" />
  </div>
</template>

<script setup>
// Things a package adds to the nav bar, such as the cart link in
// lodestar-pro-modules. Each src/modules/pro*/nav.js that exists exports
// `navItems`, a list of components; an item that has nothing to show renders
// nothing. On a phone they sit beside the menu button, not inside the menu.
const packs = import.meta.glob(['../modules/pro/nav.js', '../modules/pro-*/nav.js'], { eager: true })
const items = Object.values(packs).flatMap((m) => m.navItems || [])
</script>

<style scoped>
.nav-extras { display: flex; align-items: center; gap: 0.5rem; }
.nav-extras:empty { display: none; }
</style>
