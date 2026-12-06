<script setup lang="ts">
import { computed, ref } from 'vue'
import { CATEGORY_DEFS, RESOURCE_CATEGORIES } from '~~/shared/resource'
import type { PublicResourceSummary } from '~~/shared/resource'
import ResourceCard from '~/components/ui/ResourceCard.vue'
import PillButton from '~/components/ui/PillButton.vue'
import CategoryIcon from '~/components/ui/CategoryIcon.vue'

useHead({ title: 'Free production assets', titleTemplate: '%s | Yannosay Resources' })
useSeoMeta({ description: 'Images, music, sound effects, video, code, templates, documents and fonts from Yannosay Productions. Free to download.' })

// One request serves both the latest list and the per-category counts.
const { data } = await useFetch<{ resources: PublicResourceSummary[] }>('/api/public/resources', {
  key: 'home-public',
  default: () => ({ resources: [] })
})

const all = computed(() => data.value?.resources ?? [])
const latest = computed(() => all.value.slice(0, 6))
const categories = computed(() => {
  const counts = new Map<string, number>()
  for (const r of all.value) counts.set(r.category, (counts.get(r.category) ?? 0) + 1)
  return RESOURCE_CATEGORIES.map(value => ({
    value,
    label: CATEGORY_DEFS[value].label,
    description: CATEGORY_DEFS[value].description,
    count: counts.get(value) ?? 0
  }))
})

const query = ref('')
function search(): void {
  const q = query.value.trim()
  void navigateTo(q ? { path: '/browse', query: { q } } : '/browse')
}
</script>

<template>
  <div>
    <section class="hero">
      <div class="container hero__inner">
        <h1 class="display hero__title">Resources</h1>
        <p class="lede hero__lede">
          Images, music, sound effects, video, code, templates, documents and fonts from Yannosay Productions.
          Free to download, licensed per resource.
        </p>
        <form class="search" role="search" @submit.prevent="search">
          <label for="home-search" class="visually-hidden">Search resources</label>
          <svg class="search__icon" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
          <input id="home-search" v-model="query" type="search" class="search__input" placeholder="Search the library" autocomplete="off">
          <PillButton variant="filled" size="sm" type="submit">Search</PillButton>
        </form>
        <p class="hero__count">{{ all.length }} {{ all.length === 1 ? 'resource' : 'resources' }} in {{ categories.filter(c => c.count > 0).length }} {{ categories.filter(c => c.count > 0).length === 1 ? 'category' : 'categories' }}</p>
      </div>
    </section>

    <section class="section">
      <div class="container">
        <header class="section__head">
          <h2 class="display display--section">Latest</h2>
          <NuxtLink to="/browse" class="section__link">Browse everything &rarr;</NuxtLink>
        </header>
        <div v-if="latest.length" class="grid">
          <ResourceCard v-for="r in latest" :key="r.slug" :resource="r" />
        </div>
        <p v-else class="empty">Nothing is published yet.</p>
      </div>
    </section>

    <section class="section">
      <div class="container">
        <header class="section__head">
          <h2 class="display display--section">By category</h2>
        </header>
        <ul class="rows" role="list">
          <li v-for="c in categories" :key="c.value">
            <NuxtLink :to="`/browse/${c.value}`" class="row" :class="{ 'row--empty': c.count === 0 }">
              <CategoryIcon :category="c.value" :size="18" />
              <span class="row__text">
                <span class="row__label">{{ c.label }}</span>
                <span class="row__desc">{{ c.description }}</span>
              </span>
              <span class="row__count">{{ c.count }}</span>
              <span class="row__arrow" aria-hidden="true">&rarr;</span>
            </NuxtLink>
          </li>
        </ul>
      </div>
    </section>
  </div>
</template>

<style scoped lang="scss">
.hero {
  position: relative;
  padding: clamp(5rem, 12vw, 9rem) 0 clamp(4rem, 8vw, 6rem);
  overflow: hidden;

  &::before {
    content: '';
    position: absolute;
    top: -30%;
    left: 50%;
    width: 70rem;
    height: 40rem;
    transform: translateX(-50%);
    background: radial-gradient(closest-side, rgba(245, 245, 246, 0.05), transparent);
    pointer-events: none;
  }

  &__inner {
    position: relative;
    display: flex;
    flex-direction: column;
    gap: 1.75rem;
  }

  &__title { max-width: 14ch; }
  &__lede { max-width: 50ch; }

  &__count {
    font-size: 0.66rem;
    color: var(--fg-dim);
  }
}

.search {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  width: min(100%, 36rem);
  padding: 0.4rem 0.4rem 0.4rem 1.1rem;
  background: var(--surface);
  border: 1px solid var(--line-strong);
  border-radius: 999px;
  transition: border-color 0.2s var(--ease);

  &:focus-within { border-color: var(--fg); }

  &__icon {
    flex-shrink: 0;
    color: var(--fg-dim);
  }

  &__input {
    flex: 1;
    min-width: 0;
    padding: 0.5rem 0;
    font-size: 0.82rem;
    background: transparent;
    border: 0;
    outline: none;

    &::placeholder { color: var(--fg-dim); }
    &::-webkit-search-cancel-button { filter: invert(1); }
  }
}

.section {
  padding: clamp(3rem, 7vw, 5rem) 0;
  border-top: 1px solid var(--line);

  &__head {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    justify-content: space-between;
    gap: 1rem;
    margin-bottom: 2.25rem;
  }

  &__link {
    font-size: 0.72rem;
    color: var(--fg-muted);
    transition: color 0.2s;

    &:hover { color: var(--fg); }
  }
}

.grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 18rem), 1fr));
  gap: 1.25rem;
}

.empty {
  font-size: 0.8rem;
  color: var(--fg-muted);
}

.rows {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  column-gap: 3rem;
  list-style: none;

  @media (max-width: 760px) { grid-template-columns: 1fr; }
}

.row {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto auto;
  align-items: center;
  gap: 1.1rem;
  padding: 1.15rem 0;
  border-bottom: 1px solid var(--line);
  transition: opacity 0.2s;

  &--empty { opacity: 0.5; }

  &__text {
    display: flex;
    flex-direction: column;
    gap: 0.2rem;
    min-width: 0;
  }

  &__label {
    font-size: 0.9rem;
    font-weight: 600;
    letter-spacing: -0.02em;
  }

  &__desc {
    font-size: 0.68rem;
    font-weight: 300;
    color: var(--fg-muted);
  }

  &__count {
    font-family: var(--font-mono);
    font-size: 0.7rem;
    color: var(--fg-dim);
  }

  &__arrow {
    color: var(--fg-dim);
    transition: color 0.2s, transform 0.35s var(--ease-out);
  }

  &:hover &__arrow {
    color: var(--fg);
    transform: translateX(3px);
  }

  &:hover { opacity: 1; }
}
</style>
