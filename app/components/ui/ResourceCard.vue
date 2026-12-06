<script setup lang="ts">
import { computed, ref } from 'vue'
import type { PublicResourceSummary } from '~~/shared/resource'
import { CATEGORY_DEFS } from '~~/shared/resource'
import CategoryIcon from '~/components/ui/CategoryIcon.vue'
import { STATUS_LABELS, VISIBILITY_LABELS, formatBytes, formatCount } from '~/utils/format'

export type ResourceSummary = Pick<PublicResourceSummary, 'slug' | 'title' | 'description' | 'category' | 'size' | 'downloads'>
  & Partial<Omit<PublicResourceSummary, 'slug' | 'title' | 'description' | 'category' | 'size' | 'downloads'>>

const props = withDefaults(defineProps<{
  resource: ResourceSummary
  showVisibilityBadge?: boolean
  showStatusBadge?: boolean
  showOwner?: boolean
}>(), {
  showVisibilityBadge: false,
  showStatusBadge: false,
  showOwner: true
})

const imageFailed = ref(false)
const categoryLabel = computed(() => CATEGORY_DEFS[props.resource.category]?.label ?? props.resource.category)
const visibilityLabel = computed(() => {
  const v = props.resource.visibility
  return v && v !== 'general' ? VISIBILITY_LABELS[v] : null
})
const statusLabel = computed(() => {
  const s = props.resource.status
  return s && s !== 'published' ? STATUS_LABELS[s] : null
})
</script>

<template>
  <NuxtLink :to="`/resource/${resource.slug}`" class="card">
    <div class="card__media" :class="`card__media--${resource.category}`">
      <img
        v-if="resource.thumbnailUrl && !imageFailed"
        :src="resource.thumbnailUrl"
        :alt="''"
        loading="lazy"
        decoding="async"
        class="card__image"
        @error="imageFailed = true"
      >
      <div v-else class="card__placeholder" aria-hidden="true">
        <span class="card__icon"><CategoryIcon :category="resource.category" :size="32" /></span>
      </div>

      <div class="card__badges">
        <span v-if="showVisibilityBadge && visibilityLabel" class="card__badge" :class="`card__badge--${resource.visibility}`">
          {{ visibilityLabel }}
        </span>
        <span v-if="showStatusBadge && statusLabel" class="card__badge card__badge--status">{{ statusLabel }}</span>
      </div>
    </div>

    <div class="card__body">
      <span class="card__category">{{ categoryLabel }}</span>
      <h3 class="card__title">{{ resource.title }}</h3>
      <p v-if="resource.description" class="card__description">{{ resource.description }}</p>

      <div class="card__meta">
        <span v-if="showOwner && resource.ownerDisplayName" class="card__owner truncate">{{ resource.ownerDisplayName }}</span>
        <span class="card__stats">
          <span>{{ formatBytes(resource.size) }}</span>
          <span aria-hidden="true">·</span>
          <span :title="`${resource.downloads} downloads`">
            <svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M12 3v12" /><path d="m7 10 5 5 5-5" /><path d="M5 21h14" />
            </svg>
            {{ formatCount(resource.downloads) }}
            <span class="visually-hidden">downloads</span>
          </span>
        </span>
      </div>
    </div>
  </NuxtLink>
</template>

<style scoped lang="scss">
.card {
  display: flex;
  flex-direction: column;
  height: 100%;
  overflow: hidden;
  color: inherit;
  background: var(--bg-elevated);
  border: 1px solid var(--line);
  border-radius: var(--radius-lg);
  transition: border-color 0.2s var(--ease), transform 0.2s var(--ease);

  &:hover {
    border-color: var(--line-strong);
    transform: translateY(-2px);
  }

  &:hover .card__image { transform: scale(1.03); }
}

.card__media {
  position: relative;
  aspect-ratio: 16 / 10;
  overflow: hidden;
  background: #111113;
  border-bottom: 1px solid var(--line);
}

.card__image {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
  transition: transform 0.4s var(--ease);
}

.card__placeholder {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
}

.card__icon {
  width: 2.75rem;
  height: 2.75rem;
  display: grid;
  place-items: center;
  opacity: 0.85;
}

/* Soft wash in each category's icon colour (see CategoryIcon). */
.card__media--images .card__placeholder { background: radial-gradient(circle at 30% 20%, rgba(167, 139, 250, 0.18), transparent 70%); }
.card__media--audio .card__placeholder { background: radial-gradient(circle at 30% 20%, rgba(244, 114, 182, 0.18), transparent 70%); }
.card__media--sfx .card__placeholder { background: radial-gradient(circle at 30% 20%, rgba(249, 115, 22, 0.18), transparent 70%); }
.card__media--video .card__placeholder { background: radial-gradient(circle at 30% 20%, rgba(96, 165, 250, 0.18), transparent 70%); }
.card__media--code .card__placeholder { background: radial-gradient(circle at 30% 20%, rgba(74, 222, 128, 0.16), transparent 70%); }
.card__media--templates .card__placeholder { background: radial-gradient(circle at 30% 20%, rgba(45, 212, 191, 0.16), transparent 70%); }
.card__media--documents .card__placeholder { background: radial-gradient(circle at 30% 20%, rgba(251, 191, 36, 0.16), transparent 70%); }
.card__media--fonts .card__placeholder { background: radial-gradient(circle at 30% 20%, rgba(251, 146, 60, 0.16), transparent 70%); }
.card__media--archives .card__placeholder { background: radial-gradient(circle at 30% 20%, rgba(248, 113, 113, 0.16), transparent 70%); }
.card__media--other .card__placeholder { background: radial-gradient(circle at 30% 20%, rgba(163, 163, 163, 0.14), transparent 70%); }

.card__badges {
  position: absolute;
  top: 0.6rem;
  right: 0.6rem;
  display: flex;
  gap: 0.3rem;
}

.card__badge {
  padding: 0.12rem 0.5rem;
  font-size: 0.58rem;
  font-weight: 500;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--fg);
  background: rgba(10, 10, 11, 0.75);
  border: 1px solid var(--line-strong);
  border-radius: 999px;
  backdrop-filter: blur(6px);

  &--intern { color: var(--warning); }
  &--closed { color: var(--danger); }
  &--status { color: var(--fg-muted); }
}

.card__body {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 0.3rem;
  padding: 0.9rem 1rem 1rem;
  min-width: 0;
}

.card__category {
  font-size: 0.6rem;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--fg-dim);
}

.card__title {
  font-size: 0.88rem;
  font-weight: 600;
  line-height: 1.35;
  overflow-wrap: anywhere;
}

.card__description {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  font-size: 0.72rem;
  line-height: 1.55;
  color: var(--fg-muted);
}

.card__meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  margin-top: auto;
  padding-top: 0.6rem;
  font-size: 0.66rem;
  color: var(--fg-muted);
  min-width: 0;
}

.card__owner { min-width: 0; }

.card__stats {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  flex-shrink: 0;
  font-family: var(--font-mono);

  > span { display: inline-flex; align-items: center; gap: 0.2rem; }
}
</style>
