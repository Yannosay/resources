<script setup lang="ts">
import { computed, ref } from 'vue'
import { CATEGORY_DEFS, isResourceCategory } from '~~/shared/resource'
import type { PublicResourceSummary } from '~~/shared/resource'
import ResourceCard from '~/components/ui/ResourceCard.vue'
import CategoryIcon from '~/components/ui/CategoryIcon.vue'

const route = useRoute()
const categoryKey = computed(() => String(route.params.category ?? ''))

if (!isResourceCategory(categoryKey.value)) {
  throw createError({ statusCode: 404, statusMessage: 'Unknown category', fatal: true })
}

const def = computed(() => (isResourceCategory(categoryKey.value) ? CATEGORY_DEFS[categoryKey.value] : null))
const categoryValue = computed(() => (isResourceCategory(categoryKey.value) ? categoryKey.value : 'other'))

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
  <div class="container page">
    <nav class="crumbs" aria-label="Breadcrumb">
      <NuxtLink to="/browse">Library</NuxtLink>
      <span aria-hidden="true">/</span>
      <span>{{ def?.label }}</span>
    </nav>

    <header class="head">
      <span class="head__icon" aria-hidden="true"><CategoryIcon :category="categoryValue" :size="26" /></span>
      <h1 class="display">{{ def?.label }}<em>.</em></h1>
      <p class="lede">{{ def?.description }}.</p>
    </header>

    <div class="search">
      <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
      <label for="cat-search" class="visually-hidden">Search in {{ def?.label }}</label>
      <input id="cat-search" v-model="searchQuery" type="search" :placeholder="`Search ${def?.label.toLowerCase()}`" autocomplete="off">
    </div>

    <p class="count">{{ filtered.length }} {{ filtered.length === 1 ? 'resource' : 'resources' }}</p>

    <div v-if="filtered.length === 0" class="empty">
      <p class="empty__title">{{ searchQuery ? 'Nothing matches.' : 'Nothing here yet.' }}</p>
      <NuxtLink to="/browse" class="empty__link">Browse the whole library &rarr;</NuxtLink>
    </div>

    <div v-else class="grid">
      <ResourceCard v-for="r in filtered" :key="r.slug" :resource="r" />
    </div>
  </div>
</template>

<style scoped lang="scss">
.page {
  padding-top: clamp(2.5rem, 6vw, 4rem);
  padding-bottom: 6rem;
}

.crumbs {
  display: flex;
  gap: 0.5rem;
  margin-bottom: 2.5rem;
  font-size: 0.7rem;
  color: var(--fg-dim);

  a { color: var(--fg-muted); }
  a:hover { color: var(--fg); }
}

.head {
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
  margin-bottom: 2.5rem;

  &__icon { opacity: 0.8; }
}

.search {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0 1.1rem;
  background: var(--surface);
  border: 1px solid var(--line-strong);
  border-radius: 999px;

  &:focus-within { border-color: var(--fg); }
  svg { flex-shrink: 0; color: var(--fg-dim); }

  input {
    flex: 1;
    min-width: 0;
    padding: 0.85rem 0;
    font-size: 0.8rem;
    background: transparent;
    border: 0;
    outline: none;

    &::placeholder { color: var(--fg-dim); }
  }
}

.count {
  margin: 2rem 0 1rem;
  font-size: 0.68rem;
  color: var(--fg-dim);
}

.empty {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.6rem;
  padding: 3rem 0;
  border-top: 1px solid var(--line);

  &__title { font-size: 1.2rem; font-weight: 700; letter-spacing: -0.02em; }
  &__link { font-size: 0.75rem; color: var(--fg-muted); }
  &__link:hover { color: var(--fg); }
}

.grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 17rem), 1fr));
  gap: 1.25rem;
}
</style>
