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

/* Access state is plain text in the meta line, never a coloured badge. */
const meta = computed(() => {
  const parts: string[] = [CATEGORY_DEFS[props.resource.category]?.label ?? props.resource.category]
  const v = props.resource.visibility
  if (props.showVisibilityBadge && v && v !== 'general') parts.push(VISIBILITY_LABELS[v])
  const s = props.resource.status
  if (props.showStatusBadge && s && s !== 'published') parts.push(STATUS_LABELS[s])
  parts.push(formatBytes(props.resource.size))
  return parts
})
</script>

<template>
  <NuxtLink :to="`/resource/${resource.slug}`" class="card">
    <div class="card__media">
      <img
        v-if="resource.thumbnailUrl && !imageFailed"
        :src="resource.thumbnailUrl"
        alt=""
        loading="lazy"
        decoding="async"
        class="card__image"
        @error="imageFailed = true"
      >
      <span v-else class="card__icon" aria-hidden="true"><CategoryIcon :category="resource.category" :size="28" /></span>
    </div>

    <div class="card__text">
      <h3 class="card__name">
        <span class="card__title">{{ resource.title }}</span>
        <span class="card__arrow" aria-hidden="true">&rarr;</span>
      </h3>
      <p v-if="resource.description" class="card__desc">{{ resource.description }}</p>
      <p class="card__meta">
        <span class="card__facts"><span v-for="part in meta" :key="part">{{ part }}</span></span>
        <span class="card__downloads" :title="`${resource.downloads} downloads`">
          {{ formatCount(resource.downloads) }} <span class="visually-hidden">downloads</span>
          <svg viewBox="0 0 24 24" width="10" height="10" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12" /><path d="m7 10 5 5 5-5" /><path d="M5 21h14" /></svg>
        </span>
      </p>
      <p v-if="showOwner && resource.ownerDisplayName" class="card__owner">{{ resource.ownerDisplayName }}</p>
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
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: var(--radius-lg);
  transition: border-color 0.25s var(--ease), background-color 0.25s var(--ease);

  &:hover {
    border-color: var(--line-strong);
    background: var(--surface-2);
  }

  &:focus-visible {
    outline: 2px solid var(--fg);
    outline-offset: 3px;
  }
}

.card__media {
  display: grid;
  place-items: center;
  aspect-ratio: 16 / 10;
  overflow: hidden;
  background: var(--bg);
  border-bottom: 1px solid var(--line);
}

.card__image {
  width: 100%;
  height: 100%;
  object-fit: cover;
  transition: transform 0.6s var(--ease-out);

  .card:hover & { transform: scale(1.03); }
}

.card__icon {
  opacity: 0.55;
  transition: opacity 0.25s var(--ease);

  .card:hover & { opacity: 1; }
}

.card__text {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 0.55rem;
  padding: 1.2rem 1.3rem 1.3rem;
  min-width: 0;
}

.card__name {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 1rem;
  font-size: 0.98rem;
  font-weight: 600;
  letter-spacing: -0.02em;
  line-height: 1.3;
}

.card__title { overflow-wrap: anywhere; }

.card__arrow {
  flex-shrink: 0;
  font-weight: 300;
  color: var(--fg-dim);
  transition: color 0.2s, transform 0.35s var(--ease-out);

  .card:hover & {
    color: var(--fg);
    transform: translateX(3px);
  }
}

.card__desc {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  font-size: 0.72rem;
  font-weight: 300;
  line-height: 1.7;
  color: var(--fg-muted);
}

.card__meta {
  display: flex;
  justify-content: space-between;
  gap: 1rem;
  margin-top: auto;
  padding-top: 0.4rem;
  font-size: 0.64rem;
  color: var(--fg-dim);
}

.card__facts {
  display: flex;
  flex-wrap: wrap;
  gap: 0.2rem 0.8rem;
}

.card__downloads {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  flex-shrink: 0;
  font-family: var(--font-mono);
}

.card__owner {
  font-size: 0.64rem;
  color: var(--fg-dim);
}
</style>
