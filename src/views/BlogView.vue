<!--
  BlogView — the listing page of a 'blog'-view page (e.g. /blog).
  Posts come from src/content/<folder>/ through virtual:lodestar-blog
  (scripts/vite-plugin-blog.mjs); one post's page is BlogPostView.
  In dev, drafts and scheduled posts are listed with a badge; the
  production build leaves them out entirely.
-->
<template>
  <main class="blog">
    <section class="section">
      <div class="container blog-wrap">
        <p v-if="page.eyebrow" class="eyebrow">{{ page.eyebrow }}</p>
        <hr class="rule" />
        <RichText as="h1" class="h-title blog-heading" :text="page.title || page.name" />
        <RichText v-if="page.intro" as="p" class="lead blog-intro" :text="page.intro" />

        <ol v-if="list.length" :id="pager.id" class="blog-list">
          <li v-for="post in pager.visible" :key="post.slug" class="blog-item" :class="{ 'has-image': post.image }">
            <RouterLink :to="`/${page.slug}/${post.slug}`" class="blog-link">
              <img v-if="post.image" class="blog-thumb" :src="asset(post.image)" :srcset="srcset(post.image) || undefined"
                   sizes="(max-width: 640px) 100vw, 220px" :alt="post.imageAlt || ''" loading="lazy" decoding="async" />
              <div class="blog-text">
                <p class="blog-meta">
                  <time v-if="post.date" :datetime="post.date">{{ formatDate(post.date) }}</time>
                  <span v-if="showMinutes"> · {{ post.minutes }} min read</span>
                  <span v-if="status(post)" class="blog-badge" :class="`is-${status(post)}`">{{ status(post) }}</span>
                </p>
                <h2 class="h-sub blog-title">{{ post.title }}</h2>
                <p v-if="post.description" class="blog-desc">{{ post.description }}</p>
              </div>
            </RouterLink>
          </li>
        </ol>
        <p v-else class="muted blog-empty">{{ page.empty || 'No posts yet. Check back soon.' }}</p>

        <Pagination :pager="pager" align="between" :show-status="false" prev-label="Newer" next-label="Older" />
      </div>
    </section>
  </main>
</template>

<script setup>
import { computed } from 'vue'
import { posts } from 'virtual:lodestar-blog'
import { folderFor, formatDate, hiddenReason } from '@/blog/core.js'
import { asset, srcset } from '@/composables/useAssets.js'
import { usePagination } from '@/composables/usePagination.js'
import Pagination from '@/components/ui/Pagination.vue'
import RichText from '@/components/prose/RichText.vue'

const props = defineProps({ page: { type: Object, required: true } })

const list = computed(() => posts[folderFor(props.page)] || [])
const pager = usePagination(list, { pageSize: () => props.page.perPage ?? 10 })
const showMinutes = computed(() => props.page.readingTime !== false)

// dev only: the build never contains hidden posts
const status = (post) => (import.meta.env.DEV ? hiddenReason(post) : '')
</script>

<style scoped>
.blog { padding-top: var(--nav-height); }
.blog-wrap { max-width: 760px; }
.blog-heading { margin-bottom: 0.75rem; }
.blog-intro { color: var(--text-muted); margin-bottom: 0.5rem; }
.blog-list { list-style: none; padding: 0; margin: 2.5rem 0 0; border-top: 1px solid var(--border); }
.blog-item { border-bottom: 1px solid var(--border); }
.blog-link { display: grid; gap: 1.5rem; padding: 1.75rem 0; }
.has-image .blog-link { grid-template-columns: 220px 1fr; align-items: start; }
.blog-thumb { width: 100%; aspect-ratio: 3 / 2; object-fit: cover; border-radius: var(--radius); background: var(--surface); }
.blog-meta { font-family: var(--font-mono); font-size: 0.72rem; letter-spacing: 0.08em; text-transform: uppercase; color: var(--text-muted); }
.blog-title { margin-top: 0.4rem; transition: color 0.15s; }
.blog-link:hover .blog-title, .blog-link:focus-visible .blog-title { color: var(--primary); }
.blog-desc { color: var(--text-muted); margin-top: 0.5rem; }
.blog-badge { margin-left: 0.6rem; padding: 0.15em 0.55em; border-radius: 999px; font-weight: 700; letter-spacing: 0.06em; border: 1px dashed currentColor; }
.blog-badge.is-draft { color: #b45309; }
.blog-badge.is-scheduled { color: #1d4ed8; }
.blog-empty { margin-top: 2.5rem; }
.blog :deep(.pg) { margin-top: 2.5rem; }
@media (max-width: 640px) {
  .has-image .blog-link { grid-template-columns: 1fr; gap: 1rem; }
}
</style>
