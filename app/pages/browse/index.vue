<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { CATEGORY_DEFS, RESOURCE_CATEGORIES } from '~~/shared/resource'
import type { PublicResourceSummary } from '~~/shared/resource'
import ResourceCard from '~/components/ui/ResourceCard.vue'

useHead({ title: 'Browse' })
useSeoMeta({ description: 'Browse every public resource from Yannosay Productions by category, or search the library.' })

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

function clearFilters(): void {
  searchQuery.value = ''
  activeCategory.value = 'all'
  teamFilter.value = 'all'
}
const teamCount = computed(() => teamResources.value.length)
</script>


<template>
  <div class="container browse">
    <header class="browse__head">
      <h1 class="display">{{ libraryMode === 'team' ? 'Team library' : 'Library' }}<em>.</em></h1>
      <p class="lede">
        <template v-if="libraryMode === 'team'">Internal, closed and unpublished resources you have access to. Only signed-in team members see this view.</template>
        <template v-else>Everything Yannosay Productions has published. Free to download, licensed per resource.</template>
      </p>
    </header>

    <div v-if="authenticated" class="tabs" role="tablist" aria-label="Library">
      <button type="button" role="tab" class="tabs__tab" :aria-selected="libraryMode === 'public'" @click="libraryMode = 'public'">Public</button>
      <button type="button" role="tab" class="tabs__tab" :aria-selected="libraryMode === 'team'" @click="libraryMode = 'team'">
        Team <span class="tabs__count">{{ teamCount }}</span>
      </button>
    </div>

    <div class="tools">
      <div class="search">
        <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
        <label for="browse-search" class="visually-hidden">Search</label>
        <input id="browse-search" v-model="searchQuery" type="search" placeholder="Search titles, descriptions, tags and people" autocomplete="off">
      </div>

      <div class="cats" role="tablist" aria-label="Category">
        <button type="button" role="tab" class="cats__item" :aria-selected="activeCategory === 'all'" @click="activeCategory = 'all'">
          All <span class="cats__count">{{ scoped.length }}</span>
        </button>
        <button
          v-for="c in categories"
          :key="c.value"
          type="button"
          role="tab"
          class="cats__item"
          :aria-selected="activeCategory === c.value"
          :disabled="!categoryCounts.get(c.value)"
          @click="activeCategory = c.value"
        >
          {{ c.label }} <span class="cats__count">{{ categoryCounts.get(c.value) ?? 0 }}</span>
        </button>
      </div>

      <div v-if="libraryMode === 'team'" class="cats cats--sub" role="tablist" aria-label="Access">
        <button type="button" role="tab" class="cats__item" :aria-selected="teamFilter === 'all'" @click="teamFilter = 'all'">Everything</button>
        <button type="button" role="tab" class="cats__item" :aria-selected="teamFilter === 'intern'" @click="teamFilter = 'intern'">Internal</button>
        <button type="button" role="tab" class="cats__item" :aria-selected="teamFilter === 'closed'" @click="teamFilter = 'closed'">Closed</button>
        <button type="button" role="tab" class="cats__item" :aria-selected="teamFilter === 'draft'" @click="teamFilter = 'draft'">Unpublished</button>
      </div>
    </div>

    <p class="count" aria-live="polite">
      {{ pending ? 'Loading…' : `${filtered.length} ${filtered.length === 1 ? 'resource' : 'resources'}` }}
    </p>

    <div v-if="!pending && filtered.length === 0" class="empty">
      <p class="empty__title">Nothing matches.</p>
      <p class="empty__text">Try another word or category.</p>
      <button type="button" class="empty__reset" @click="clearFilters">Clear filters</button>
    </div>

    <template v-else-if="isGrouped">
      <section v-for="group in groupedByCategory" :key="group.category" class="group">
        <header class="group__head">
          <h2 class="group__title">{{ group.label }}</h2>
          <NuxtLink v-if="libraryMode === 'public'" :to="`/browse/${group.category}`" class="group__link">{{ group.resources.length }} &rarr;</NuxtLink>
          <span v-else class="group__link">{{ group.resources.length }}</span>
        </header>
        <div class="grid">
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

    <div v-else class="grid">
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
  padding-top: clamp(3.5rem, 8vw, 6rem);
  padding-bottom: 6rem;

  &__head {
    display: flex;
    flex-direction: column;
    gap: 1.25rem;
    margin-bottom: 2.5rem;
  }
}

.tabs {
  display: flex;
  gap: 1.75rem;
  margin-bottom: 1.5rem;
  border-bottom: 1px solid var(--line);

  &__tab {
    position: relative;
    padding: 0.7rem 0;
    font-family: inherit;
    font-size: 0.78rem;
    color: var(--fg-muted);
    background: none;
    border: 0;
    cursor: pointer;

    &::after {
      content: '';
      position: absolute;
      right: 0;
      bottom: -1px;
      left: 0;
      height: 1px;
      background: var(--fg);
      transform: scaleX(0);
      transform-origin: left;
      transition: transform 0.35s var(--ease-out);
    }

    &:hover { color: var(--fg); }

    &[aria-selected='true'] {
      color: var(--fg);

      &::after { transform: scaleX(1); }
    }
  }

  &__count {
    margin-left: 0.3rem;
    font-family: var(--font-mono);
    font-size: 0.66rem;
    color: var(--fg-dim);
  }
}

.tools {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.search {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0 1.1rem;
  background: var(--surface);
  border: 1px solid var(--line-strong);
  border-radius: 999px;
  transition: border-color 0.2s var(--ease);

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
    &::-webkit-search-cancel-button { filter: invert(1); }
  }
}

.cats {
  display: flex;
  gap: 0.35rem;
  overflow-x: auto;
  scrollbar-width: none;
  padding-bottom: 0.15rem;

  &::-webkit-scrollbar { display: none; }

  &__item {
    flex-shrink: 0;
    padding: 0.5rem 0.9rem;
    font-family: inherit;
    font-size: 0.7rem;
    color: var(--fg-muted);
    background: transparent;
    border: 1px solid var(--line);
    border-radius: 999px;
    cursor: pointer;
    transition: color 0.2s, border-color 0.2s, background-color 0.2s;

    &:hover:not(:disabled) { color: var(--fg); border-color: var(--line-strong); }
    &:disabled { opacity: 0.35; cursor: default; }

    &[aria-selected='true'] {
      color: var(--bg);
      background: var(--fg);
      border-color: var(--fg);

      .cats__count { color: rgba(10, 10, 11, 0.55); }
    }
  }

  &__count {
    margin-left: 0.25rem;
    font-family: var(--font-mono);
    font-size: 0.62rem;
    color: var(--fg-dim);
  }

  &--sub .cats__item { font-size: 0.66rem; }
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
  gap: 0.5rem;
  padding: 3rem 0;
  border-top: 1px solid var(--line);

  &__title { font-size: 1.2rem; font-weight: 700; letter-spacing: -0.02em; }
  &__text { font-size: 0.78rem; color: var(--fg-muted); }

  &__reset {
    margin-top: 0.5rem;
    padding: 0;
    font-family: inherit;
    font-size: 0.72rem;
    color: var(--fg);
    text-decoration: underline;
    text-underline-offset: 3px;
    background: none;
    border: 0;
    cursor: pointer;
  }
}

.group {
  padding: 2rem 0 1rem;
  border-top: 1px solid var(--line);

  &__head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    margin-bottom: 1.25rem;
  }

  &__title {
    font-size: 1.15rem;
    font-weight: 700;
    letter-spacing: -0.02em;
  }

  &__link {
    font-family: var(--font-mono);
    font-size: 0.7rem;
    color: var(--fg-dim);
    transition: color 0.2s;
  }

  a.group__link:hover { color: var(--fg); }
}

.grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 17rem), 1fr));
  gap: 1.25rem;
}
</style>
