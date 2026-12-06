<script setup lang="ts">
import { computed } from 'vue'
import { CATEGORY_DEFS, RESOURCE_CATEGORIES } from '~~/shared/resource'
import type { PublicResourceSummary } from '~~/shared/resource'
import ResourceCard from '~/components/ui/ResourceCard.vue'
import PillButton from '~/components/ui/PillButton.vue'
import CategoryIcon from '~/components/ui/CategoryIcon.vue'

useHead({ title: 'Free production assets', titleTemplate: '%s | Yannosay Resources' })

// One request serves both the recent list and the per-category counts.
const { data } = await useFetch<{ resources: PublicResourceSummary[] }>('/api/public/resources', {
  key: 'home-public',
  default: () => ({ resources: [] })
})

const recent = computed(() => (data.value?.resources ?? []).slice(0, 8))
const categories = computed(() => {
  const counts = new Map<string, number>()
  for (const r of data.value?.resources ?? []) counts.set(r.category, (counts.get(r.category) ?? 0) + 1)
  return RESOURCE_CATEGORIES.map(value => ({
    value,
    label: CATEGORY_DEFS[value].label,
    description: CATEGORY_DEFS[value].description,
    count: counts.get(value) ?? 0
  }))
})
</script>

<template>
  <div class="home">
    <section class="home__hero">
      <h1 class="home__hero-title">Yannosay Resources</h1>
      <p class="home__hero-subtitle">
        A curated library of production assets from Yannosay Productions.
      </p>
      <div class="home__hero-actions">
        <PillButton to="/browse">Browse the library</PillButton>
      </div>
    </section>

    <section class="home__section">
      <header class="home__section-head">
        <h2 class="home__section-title">Recently added</h2>
        <NuxtLink to="/browse" class="home__section-link">View all &rarr;</NuxtLink>
      </header>

      <div v-if="recent.length === 0" class="home__empty">
        <p class="home__empty-title">Nothing published yet</p>
        <p class="home__empty-text">The library is being populated. Check back soon.</p>
      </div>

      <div v-else class="home__grid">
        <ResourceCard v-for="r in recent" :key="r.slug" :resource="r" />
      </div>
    </section>

    <section class="home__section">
      <header class="home__section-head">
        <h2 class="home__section-title">Browse by category</h2>
      </header>

      <div class="home__categories">
        <NuxtLink
          v-for="c in categories"
          :key="c.value"
          :to="`/browse/${c.value}`"
          class="home__category"
          :class="{ 'home__category--empty': c.count === 0 }"
        >
          <span class="home__category-top">
            <CategoryIcon :category="c.value" :size="20" />
            <span class="home__category-count">{{ c.count }}</span>
          </span>
          <span class="home__category-label">{{ c.label }}</span>
          <span v-if="c.description" class="home__category-desc">{{ c.description }}</span>
        </NuxtLink>
      </div>
    </section>
  </div>
</template>

<style scoped lang="scss">
.home {
  max-width: 78rem;
  margin: 0 auto;
  padding: 4rem 1.5rem 6rem;

  @media (min-width: 768px) { padding-inline: 2rem; }

  &__hero {
    text-align: center;
    padding: 3rem 0 4rem;
  }

  &__hero-title {
    margin: 0 0 0.75rem;
    font-size: clamp(2rem, 5vw, 3.5rem);
    font-weight: 700;
    letter-spacing: -0.03em;
  }

  &__hero-subtitle {
    margin: 0 auto 2rem;
    max-width: 42rem;
    font-size: 1.125rem;
    color: var(--color-fg-muted, #a3a3a3);
  }

  &__hero-actions {
    display: flex;
    justify-content: center;
    gap: 0.75rem;
  }

  &__section {
    margin-top: 4rem;
  }

  &__section-head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    margin-bottom: 1.5rem;
  }

  &__section-title {
    margin: 0;
    font-size: 1.5rem;
    font-weight: 700;
    letter-spacing: -0.02em;
  }

  &__section-link {
    font-size: 0.9375rem;
    color: var(--color-fg-muted, #a3a3a3);
    text-decoration: none;

    &:hover {
      color: var(--color-fg, #fafafa);
    }
  }

  &__empty {
    padding: 4rem 1rem;
    text-align: center;
  }

  &__empty-title {
    margin: 0 0 0.5rem;
    font-weight: 600;
  }

  &__empty-text {
    margin: 0;
    color: var(--color-fg-muted, #a3a3a3);
  }

  &__grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
    gap: 1.5rem;
  }

  &__categories {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
    gap: 1rem;
  }

  &__category {
    display: flex;
    flex-direction: column;
    gap: 0.375rem;
    padding: 1.25rem;
    background: var(--color-surface-2, #141414);
    border: 1px solid var(--color-border, #262626);
    border-radius: 0.75rem;
    text-decoration: none;
    color: inherit;
    transition: border-color 120ms, transform 120ms;

    &:hover {
      border-color: var(--line-strong);
      background: var(--bg-hover);
    }
  }

  &__category-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 0.4rem;
  }

  &__category-count {
    font-family: var(--font-mono);
    font-size: 0.7rem;
    color: var(--fg-dim);
  }

  &__category--empty {
    opacity: 0.55;
  }

  &__category-label {
    font-weight: 600;
  }

  &__category-desc {
    font-size: 0.8125rem;
    color: var(--color-fg-muted, #a3a3a3);
    line-height: 1.4;
  }
}
</style>