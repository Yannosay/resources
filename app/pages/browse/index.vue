<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { CATEGORY_DEFS, RESOURCE_CATEGORIES } from '~~/shared/resource'
import type { PublicResourceSummary } from '~~/shared/resource'
import ResourceCard from '~/components/ui/ResourceCard.vue'

useHead({ title: 'Browse' })

const route = useRoute()
const router = useRouter()
const { authenticated } = useTeamSession()

type LibraryMode = 'public' | 'team'
type TeamFilter = 'all' | 'intern' | 'closed' | 'draft'

const libraryMode = ref<LibraryMode>(route.query.library === 'team' ? 'team' : 'public')
const teamFilter = ref<TeamFilter>('all')
const activeCategory = ref<string>('all')
const searchQuery = ref<string>(typeof route.query.q === 'string' ? route.query.q : '')

const { data: publicData, pending: publicPending } = await useFetch<{ resources: PublicResourceSummary[] }>(
  '/api/public/resources',
  { key: 'browse-public', default: () => ({ resources: [] }) }
)

// Members-only items are fetched separately so the public list stays cacheable.
const { data: teamData, pending: teamPending, execute: loadTeam } = useFetch<{ resources: PublicResourceSummary[] }>(
  '/api/public/resources',
  { key: 'browse-team', query: { scope: 'team' }, immediate: false, server: false, default: () => ({ resources: [] }) }
)

watch([authenticated, libraryMode], ([auth, mode]) => {
  if (!auth && mode === 'team') libraryMode.value = 'public'
  if (auth) void loadTeam()
}, { immediate: true })

watch([libraryMode, searchQuery], ([mode, q]) => {
  const query: Record<string, string> = {}
  if (mode === 'team') query.library = 'team'
  if (q.trim()) query.q = q.trim()
  void router.replace({ query })
})

const pending = computed(() => (libraryMode.value === 'team' ? teamPending.value : publicPending.value))
const teamResources = computed(() => teamData.value?.resources ?? [])

const scoped = computed<PublicResourceSummary[]>(() => {
  if (libraryMode.value === 'public') return publicData.value?.resources ?? []
  const base = teamResources.value
  if (teamFilter.value === 'all') return base
  if (teamFilter.value === 'draft') return base.filter(r => r.status !== 'published')
  return base.filter(r => r.visibility === teamFilter.value)
})

const categories = RESOURCE_CATEGORIES.map(value => ({ value, label: CATEGORY_DEFS[value].label }))

const filtered = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  return scoped.value.filter((r) => {
    if (activeCategory.value !== 'all' && r.category !== activeCategory.value) return false
    if (!q) return true
    return [r.title, r.description, r.ownerUsername, r.ownerDisplayName, ...r.tags]
      .filter(Boolean).join(' ').toLowerCase().includes(q)
  })
})

const categoryCounts = computed(() => {
  const counts = new Map<string, number>()
  for (const r of scoped.value) counts.set(r.category, (counts.get(r.category) ?? 0) + 1)
  return counts
})

const groupedByCategory = computed(() =>
  RESOURCE_CATEGORIES
    .map(category => ({
      category,
      label: CATEGORY_DEFS[category].label,
      resources: filtered.value.filter(r => r.category === category)
    }))
    .filter(g => g.resources.length > 0)
)

const isGrouped = computed(() => activeCategory.value === 'all' && searchQuery.value.trim().length === 0)
const teamCount = computed(() => teamResources.value.length)
</script>

<template>
  <div class="browse">
    <header class="browse__header">
      <div class="browse__heading">
        <h1>Browse</h1>
        <p v-if="libraryMode === 'public'">Public assets anyone can download.</p>
        <p v-else>Team library: internal, closed and unpublished resources you can access.</p>
      </div>

      <div class="browse__library-tabs" role="tablist">
        <button
          type="button"
          role="tab"
          class="library-tab"
          :class="{ 'library-tab--active': libraryMode === 'public' }"
          :aria-selected="libraryMode === 'public'"
          @click="libraryMode = 'public'"
        >
          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <circle cx="12" cy="12" r="9" />
            <path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" />
          </svg>
          Public
        </button>
        <button
          v-if="authenticated"
          type="button"
          role="tab"
          class="library-tab"
          :class="{ 'library-tab--active': libraryMode === 'team' }"
          :aria-selected="libraryMode === 'team'"
          @click="libraryMode = 'team'"
        >
          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M12 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8z" />
            <path d="M4 21a8 8 0 0 1 16 0" />
          </svg>
          Team library
          <span v-if="teamCount > 0" class="library-tab__count">{{ teamCount }}</span>
        </button>
      </div>
    </header>

    <div v-if="libraryMode === 'team' && authenticated" class="member-filters" role="tablist">
      <button
        type="button"
        role="tab"
        class="member-tab"
        :class="{ 'member-tab--active': teamFilter === 'all' }"
        :aria-selected="teamFilter === 'all'"
        @click="teamFilter = 'all'"
      >All</button>
      <button
        type="button"
        role="tab"
        class="member-tab"
        :class="{ 'member-tab--active': teamFilter === 'intern' }"
        :aria-selected="teamFilter === 'intern'"
        @click="teamFilter = 'intern'"
      >Internal</button>
      <button
        type="button"
        role="tab"
        class="member-tab"
        :class="{ 'member-tab--active': teamFilter === 'closed' }"
        :aria-selected="teamFilter === 'closed'"
        @click="teamFilter = 'closed'"
      >Closed</button>
      <button
        type="button"
        role="tab"
        class="member-tab"
        :class="{ 'member-tab--active': teamFilter === 'draft' }"
        :aria-selected="teamFilter === 'draft'"
        @click="teamFilter = 'draft'"
      >Unpublished</button>
    </div>

    <div class="browse__controls">
      <div class="browse__search-wrap">
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" />
        </svg>
        <input
          v-model="searchQuery"
          class="browse__search"
          type="search"
          placeholder="Search resources..."
          aria-label="Search resources"
        >
      </div>

      <div class="browse__pills" role="tablist">
        <button
          type="button"
          role="tab"
          class="browse__pill"
          :class="{ 'browse__pill--active': activeCategory === 'all' }"
          :aria-selected="activeCategory === 'all'"
          @click="activeCategory = 'all'"
        >All</button>
        <button
          v-for="c in categories"
          :key="c.value"
          type="button"
          role="tab"
          class="browse__pill"
          :class="{ 'browse__pill--active': activeCategory === c.value }"
          :aria-selected="activeCategory === c.value"
          @click="activeCategory = c.value"
        >{{ c.label }}<span v-if="categoryCounts.get(c.value)" class="browse__pill-count">{{ categoryCounts.get(c.value) }}</span></button>
      </div>
    </div>

    <p class="browse__count">
      {{ filtered.length }} {{ filtered.length === 1 ? 'resource' : 'resources' }}
    </p>

    <div v-if="!pending && filtered.length === 0" class="browse__empty">
      <p class="browse__empty-title">
        <template v-if="libraryMode === 'team'">Nothing in the team library for this view.</template>
        <template v-else>No resources match</template>
      </p>
      <p class="browse__empty-text">
        <template v-if="libraryMode === 'team'">Switch the filter or open a different category.</template>
        <template v-else>Try a different category or clear your search.</template>
      </p>
    </div>

    <template v-else-if="isGrouped">
      <section v-for="group in groupedByCategory" :key="group.category" class="browse__group">
        <h2 class="browse__group-title">
          {{ group.label }}
          <span class="browse__group-count">({{ group.resources.length }})</span>
        </h2>
        <div class="browse__grid">
          <ResourceCard
            v-for="r in group.resources"
            :key="r.slug"
            :resource="r"
            :show-visibility-badge="libraryMode === 'team'"
            :show-status-badge="libraryMode === 'team'"
          />
        </div>
      </section>
    </template>

    <div v-else class="browse__grid">
      <ResourceCard
        v-for="r in filtered"
        :key="r.slug"
        :resource="r"
        :show-visibility-badge="libraryMode === 'team'"
            :show-status-badge="libraryMode === 'team'"
      />
    </div>
  </div>
</template>

<style scoped lang="scss">
.browse {
  max-width: 78rem;
  margin: 0 auto;
  padding: 3rem 1.5rem 5rem;

  @media (min-width: 768px) { padding-inline: 2rem; }
}

.browse__header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 24px;
  flex-wrap: wrap;
}

.browse__heading {
  h1 {
    margin: 0 0 4px;
    font-size: 32px;
    font-weight: 700;
    letter-spacing: -0.02em;
  }

  p {
    margin: 0;
    color: var(--color-fg-muted, #a3a3a3);
    font-size: 14px;
  }
}

.browse__library-tabs {
  display: inline-flex;
  padding: 4px;
  background: var(--color-surface-2, #1a1a1a);
  border: 1px solid var(--color-border, #262626);
  border-radius: 999px;
}

.library-tab {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 14px;
  border-radius: 999px;
  background: transparent;
  border: none;
  color: var(--color-fg-muted, #a3a3a3);
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  transition: background 120ms, color 120ms;

  &:hover { color: var(--color-fg, #e5e7eb); }

  &--active {
    background: var(--color-bg, #0a0a0a);
    color: var(--color-fg, #e5e7eb);
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.3);
  }
}

.library-tab__count {
  font-size: 11px;
  padding: 1px 6px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.08);
}

.member-filters {
  display: inline-flex;
  gap: 4px;
  margin-top: 20px;
  padding: 4px;
  background: var(--color-surface-2, #1a1a1a);
  border: 1px solid var(--color-border, #262626);
  border-radius: 999px;
}

.member-tab {
  padding: 5px 14px;
  border-radius: 999px;
  border: none;
  background: transparent;
  color: var(--color-fg-muted, #a3a3a3);
  font-size: 12px;
  cursor: pointer;

  &:hover { color: var(--color-fg, #e5e7eb); }

  &--active {
    background: var(--color-fg, #e5e7eb);
    color: var(--color-bg, #0a0a0a);
  }
}

.browse__controls {
  margin-top: 24px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.browse__search-wrap {
  position: relative;
  display: flex;
  align-items: center;

  svg {
    position: absolute;
    left: 14px;
    color: var(--color-fg-muted, #a3a3a3);
    pointer-events: none;
  }
}

.browse__search {
  width: 100%;
  padding: 10px 14px 10px 42px;
  background: var(--color-surface-2, #1a1a1a);
  border: 1px solid var(--color-border, #262626);
  border-radius: 10px;
  color: inherit;
  font: inherit;

  &:focus {
    outline: none;
    border-color: var(--line-strong);
  }
}

.browse__pills {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.browse__pill {
  padding: 6px 14px;
  font-size: 13px;
  font-weight: 500;
  color: var(--color-fg-muted, #a3a3a3);
  background: transparent;
  border: 1px solid var(--color-border, #262626);
  border-radius: 999px;
  cursor: pointer;
  transition: background 120ms, color 120ms, border-color 120ms;

  &:hover {
    color: var(--color-fg, #e5e7eb);
    border-color: var(--color-border-strong, #404040);
  }

  &--active {
    color: var(--color-bg, #0a0a0a);
    background: var(--color-fg, #e5e7eb);
    border-color: var(--color-fg, #e5e7eb);
  }
}

.browse__pill-count {
  margin-left: 0.4rem;
  font-size: 0.65rem;
  opacity: 0.6;
}

.browse__count {
  margin: 20px 0 16px;
  font-size: 13px;
  color: var(--color-fg-muted, #a3a3a3);
}

.browse__empty {
  margin: 60px 0;
  text-align: center;
}

.browse__empty-title {
  margin: 0 0 6px;
  font-weight: 600;
  font-size: 15px;
}

.browse__empty-text {
  margin: 0;
  color: var(--color-fg-muted, #a3a3a3);
  font-size: 13px;
}

.browse__group {
  margin-top: 32px;
}

.browse__group-title {
  margin: 0 0 14px;
  font-size: 17px;
  font-weight: 600;
  letter-spacing: -0.01em;
}

.browse__group-count {
  font-weight: 400;
  color: var(--color-fg-muted, #a3a3a3);
  margin-left: 6px;
}

.browse__grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
  gap: 20px;
}
</style>