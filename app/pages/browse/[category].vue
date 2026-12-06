<script setup lang="ts">
import { computed, ref } from 'vue'
import { CATEGORY_DEFS, isResourceCategory } from '~~/shared/resource'
import type { PublicResourceSummary } from '~~/shared/resource'
import ResourceCard from '~/components/ui/ResourceCard.vue'

const route = useRoute()
const categoryKey = computed(() => String(route.params.category ?? ''))

if (!isResourceCategory(categoryKey.value)) {
  throw createError({ statusCode: 404, statusMessage: 'Unknown category', fatal: true })
}

const def = computed(() => (isResourceCategory(categoryKey.value) ? CATEGORY_DEFS[categoryKey.value] : null))

useHead(() => ({ title: `${def.value?.label ?? 'Category'} · Browse` }))
useSeoMeta({ description: () => def.value?.description ?? '' })

const { data } = await useFetch<{ resources: PublicResourceSummary[] }>('/api/public/resources', {
  key: () => `browse-category-${categoryKey.value}`,
  query: { category: categoryKey },
  default: () => ({ resources: [] })
})

const searchQuery = ref('')
const filtered = computed(() => {
  const items = data.value?.resources ?? []
  const q = searchQuery.value.trim().toLowerCase()
  if (!q) return items
  return items.filter(r => [r.title, r.description, ...r.tags].filter(Boolean).join(' ').toLowerCase().includes(q))
})
</script>

<template>
  <div class="category-page">
    <header class="category-page__head">
      <NuxtLink to="/browse" class="category-page__back">&larr; All categories</NuxtLink>
      <h1 class="category-page__title">{{ def?.label ?? categoryKey }}</h1>
      <p v-if="def?.description" class="category-page__desc">{{ def.description }}</p>
    </header>

    <input v-model="searchQuery" class="category-page__search" type="search" placeholder="Search in this category…" aria-label="Search in this category">

    <p class="category-page__count">{{ filtered.length }} {{ filtered.length === 1 ? 'resource' : 'resources' }}</p>

    <div v-if="filtered.length === 0" class="category-page__empty">
      <p>Nothing here yet.</p>
    </div>

    <div v-else class="category-page__grid">
      <ResourceCard v-for="r in filtered" :key="r.slug" :resource="r" />
    </div>
  </div>
</template>

<style scoped lang="scss">
.category-page {
  max-width: 78rem;
  margin: 0 auto;
  padding: 3rem 1.5rem 5rem;

  @media (min-width: 768px) { padding-inline: 2rem; }
}

.category-page__back {
  display: inline-block;
  margin-bottom: 12px;
  font-size: 13px;
  color: var(--color-fg-muted, #a3a3a3);
  text-decoration: none;

  &:hover { color: var(--color-fg, #e5e7eb); }
}

.category-page__title {
  margin: 0 0 6px;
  font-size: 32px;
  font-weight: 700;
  letter-spacing: -0.02em;
}

.category-page__desc {
  margin: 0 0 24px;
  color: var(--color-fg-muted, #a3a3a3);
}

.category-page__search {
  width: 100%;
  padding: 10px 14px;
  background: var(--color-surface-2, #1a1a1a);
  border: 1px solid var(--color-border, #262626);
  border-radius: 10px;
  color: inherit;
  font: inherit;

  &:focus { outline: none; border-color: var(--line-strong); }
}

.category-page__count {
  margin: 20px 0 16px;
  font-size: 13px;
  color: var(--color-fg-muted, #a3a3a3);
}

.category-page__empty {
  margin: 60px 0;
  text-align: center;
  color: var(--color-fg-muted, #a3a3a3);
}

.category-page__grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
  gap: 20px;
}
</style>