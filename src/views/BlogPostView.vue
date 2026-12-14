<!--
  BlogPostView — one post of a 'blog'-view page (e.g. /blog/my-post).
  The post's Markdown is compiled by unplugin-vue-markdown (wrapped in
  .prose, like docs) and loaded on demand, so the listing page doesn't
  download every post. A slug that isn't a (published) post shows the
  Not Found page.
-->
<template>
  <NotFoundView v-if="!post" />
  <main v-else class="post">
    <article class="section">
      <div class="container post-wrap">
        <p class="eyebrow post-meta">
          <time v-if="post.date" :datetime="post.date">{{ formatDate(post.date) }}</time>
          <span v-if="page.readingTime !== false"> · {{ post.minutes }} min read</span>
        </p>
        <p v-if="status" class="post-status" role="status">
          {{ status === 'draft' ? 'Draft: only visible in dev. Remove `draft: true` to publish it.'
             : `Scheduled: only visible in dev until ${formatDate(post.date)}, then live with the next build.` }}
        </p>
        <hr class="rule" />
        <h1 class="h-title post-title">{{ post.title }}</h1>
        <p v-if="post.description" class="lead post-lead">{{ post.description }}</p>
        <img v-if="post.image" class="post-image" :src="asset(post.image)" :srcset="srcset(post.image) || undefined"
             sizes="(max-width: 760px) 100vw, 720px" :alt="post.imageAlt || ''" fetchpriority="high" decoding="async" />

        <component :is="body" v-if="body" class="post-body" />

        <nav class="post-nav" aria-label="More posts">
          <RouterLink v-if="newer" :to="`/${page.slug}/${newer.slug}`" class="post-step is-newer">
            <span class="post-step-label">Newer</span><span class="post-step-title">{{ newer.title }}</span>
          </RouterLink>
          <RouterLink v-if="older" :to="`/${page.slug}/${older.slug}`" class="post-step is-older">
            <span class="post-step-label">Older</span><span class="post-step-title">{{ older.title }}</span>
          </RouterLink>
        </nav>
        <RouterLink :to="`/${page.slug}`" class="btn btn--link post-back">← {{ page.backLabel || 'All posts' }}</RouterLink>
      </div>
    </article>
  </main>
</template>

<script setup>
import { computed, shallowRef, watch } from 'vue'
import { posts } from 'virtual:lodestar-blog'
import { folderFor, formatDate, hiddenReason } from '@/blog/core.js'
import { asset, srcset } from '@/composables/useAssets.js'
import { applyNotFoundSeo } from '@/composables/useSeo.js'
import NotFoundView from './NotFoundView.vue'

const props = defineProps({
  page: { type: Object, required: true },
  postSlug: { type: String, required: true },
})

const list = computed(() => posts[folderFor(props.page)] || [])
const index = computed(() => list.value.findIndex(p => p.slug === props.postSlug))
const post = computed(() => list.value[index.value] || null)
const newer = computed(() => list.value[index.value - 1] || null)
const older = computed(() => (index.value >= 0 && list.value[index.value + 1]) || null)
const status = computed(() => (import.meta.env.DEV && post.value ? hiddenReason(post.value) : ''))

const body = shallowRef(null)
watch(post, async (p) => {
  body.value = null
  if (!p) { applyNotFoundSeo(); return }
  const mod = await p.load()
  if (post.value === p) body.value = mod.default
}, { immediate: true })
</script>

<style scoped>
.post { padding-top: var(--nav-height); }
.post-wrap { max-width: 720px; }
.post-title { margin-bottom: 1rem; }
.post-lead { color: var(--text-muted); margin-bottom: 2rem; }
.post-image { width: 100%; border-radius: var(--radius); margin-bottom: 2.5rem; }
.post-status { margin-top: 0.75rem; padding: 0.6rem 0.85rem; border: 1px dashed currentColor; border-radius: var(--radius); font-size: 0.88rem; color: #1d4ed8; }
.post-body { max-width: none; font-family: var(--font-accent); font-size: 1.1rem; line-height: 1.8; }
.post-body :deep(p), .post-body :deep(ul), .post-body :deep(ol), .post-body :deep(pre), .post-body :deep(blockquote) { margin-bottom: 1.25rem; }
.post-body :deep(ul), .post-body :deep(ol) { padding-left: 1.4em; }
.post-body :deep(a) { color: var(--primary); text-decoration: underline; text-underline-offset: 0.18em; }
.post-body :deep(img) { border-radius: var(--radius); margin: 2rem 0; }
.post-body :deep(pre) { font-family: var(--font-mono); font-size: 0.85rem; line-height: 1.6; background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius); padding: 1rem 1.2rem; overflow-x: auto; }
.post-body :deep(:not(pre) > code) { font-family: var(--font-mono); font-size: 0.88em; background: color-mix(in srgb, var(--text) 8%, transparent); padding: 0.1em 0.35em; border-radius: 4px; }
.post-body :deep(blockquote) { border-left: 2px solid var(--primary); padding-left: 1em; font-style: italic; color: var(--text-muted); }
.post-nav { display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; margin: 3.5rem 0 1.5rem; padding-top: 2rem; border-top: 1px solid var(--border); }
.post-step { display: flex; flex-direction: column; gap: 0.3rem; padding: 1rem 1.1rem; border: 1px solid var(--border); border-radius: var(--radius); transition: border-color 0.15s; }
.post-step:hover { border-color: var(--primary); }
.post-step.is-older { grid-column: 2; text-align: right; }
.post-step-label { font-family: var(--font-mono); font-size: 0.7rem; letter-spacing: 0.12em; text-transform: uppercase; color: var(--text-muted); }
.post-step-title { font-family: var(--font-display); font-weight: 600; }
@media (max-width: 640px) {
  .post-nav { grid-template-columns: 1fr; }
  .post-step.is-older { grid-column: 1; text-align: left; }
}
</style>
