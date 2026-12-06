<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { PublicResourceFile } from '~~/shared/resource'
import { formatBytes } from '~/utils/format'

const props = defineProps<{
  images: PublicResourceFile[]
  alt: string
}>()
const selected = defineModel<number>('selected', { required: true })

const current = computed(() => props.images.find(f => f.index === selected.value) ?? props.images[0])
const position = computed(() => Math.max(0, props.images.findIndex(f => f.index === current.value?.index)))
const imgEl = ref<HTMLImageElement | null>(null)
const zoomed = ref(false)
const loaded = ref(false)
const failed = ref(false)
const natural = ref<{ w: number; h: number } | null>(null)

watch(() => current.value?.url, () => {
  loaded.value = false
  failed.value = false
  natural.value = null
  zoomed.value = false
})

function markLoaded(img: HTMLImageElement): void {
  natural.value = { w: img.naturalWidth, h: img.naturalHeight }
  loaded.value = true
}

function onLoad(e: Event): void {
  markLoaded(e.target as HTMLImageElement)
}

/*
 * A server-rendered <img> can finish loading before hydration attaches the
 * load listener, in which case `load` never reaches us. Check the element
 * directly after mount.
 */
function syncWithElement(): void {
  const img = imgEl.value
  if (!img || !img.complete) return
  if (img.naturalWidth > 0) markLoaded(img)
  else failed.value = true
}

function go(delta: number): void {
  if (props.images.length < 2) return
  const next = (position.value + delta + props.images.length) % props.images.length
  selected.value = props.images[next]!.index
}

function onKey(e: KeyboardEvent): void {
  const target = e.target as HTMLElement | null
  if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return
  if (e.key === 'ArrowRight') go(1)
  else if (e.key === 'ArrowLeft') go(-1)
  else if (e.key === 'Escape') zoomed.value = false
}

onMounted(() => {
  window.addEventListener('keydown', onKey)
  syncWithElement()
})
watch(() => current.value?.url, () => { void nextTick(syncWithElement) })
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <div class="image-viewer">
    <div class="stage" :class="{ 'stage--zoomed': zoomed }">
      <button
        v-if="current"
        type="button"
        class="stage__frame"
        :aria-label="zoomed ? 'Fit image to view' : 'View image at full size'"
        @click="zoomed = !zoomed"
      >
        <img
          :key="current.url"
          ref="imgEl"
          :src="current.url"
          :alt="alt"
          class="stage__img"
          :class="{ 'stage__img--ready': loaded }"
          decoding="async"
          @load="onLoad"
          @error="failed = true"
        >
      </button>
      <p v-if="failed" class="stage__error">This image could not be loaded.</p>

      <template v-if="images.length > 1">
        <button type="button" class="stage__nav stage__nav--prev" aria-label="Previous image" @click="go(-1)">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><path d="m15 18-6-6 6-6" /></svg>
        </button>
        <button type="button" class="stage__nav stage__nav--next" aria-label="Next image" @click="go(1)">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><path d="m9 18 6-6-6-6" /></svg>
        </button>
      </template>
    </div>

    <div class="bar">
      <span class="bar__name truncate">{{ current?.name }}</span>
      <span class="bar__meta">
        <span v-if="natural">{{ natural.w }} × {{ natural.h }}</span>
        <span v-if="current">{{ formatBytes(current.size) }}</span>
        <span v-if="images.length > 1">{{ position + 1 }} / {{ images.length }}</span>
      </span>
    </div>

    <div v-if="images.length > 1" class="thumbs" role="listbox" aria-label="Images">
      <button
        v-for="img in images"
        :key="img.index"
        type="button"
        role="option"
        class="thumbs__item"
        :class="{ 'thumbs__item--active': img.index === current?.index }"
        :aria-selected="img.index === current?.index"
        :aria-label="img.name"
        @click="selected = img.index"
      >
        <img :src="img.url" alt="" loading="lazy" decoding="async">
      </button>
    </div>
  </div>
</template>

<style scoped lang="scss">
.image-viewer {
  display: flex;
  flex-direction: column;
}

.stage {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 320px;
  max-height: 72vh;
  overflow: hidden;
  // Checkerboard so transparent images read as transparent.
  background-color: #111113;
  background-image:
    linear-gradient(45deg, #18181b 25%, transparent 25%),
    linear-gradient(-45deg, #18181b 25%, transparent 25%),
    linear-gradient(45deg, transparent 75%, #18181b 75%),
    linear-gradient(-45deg, transparent 75%, #18181b 75%);
  background-size: 20px 20px;
  background-position: 0 0, 0 10px, 10px -10px, -10px 0;

  &--zoomed {
    max-height: none;
    overflow: auto;
    align-items: flex-start;
    justify-content: flex-start;
  }
}

.stage__frame {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  padding: 1.5rem;
  background: none;
  border: 0;
  cursor: zoom-in;

  .stage--zoomed & {
    width: auto;
    cursor: zoom-out;
  }
}

.stage__img {
  display: block;
  max-width: 100%;
  max-height: calc(72vh - 3rem);
  min-width: 2rem;
  object-fit: contain;
  image-rendering: auto;
  opacity: 0;
  transition: opacity 0.2s var(--ease);

  &--ready { opacity: 1; }

  .stage--zoomed & {
    max-width: none;
    max-height: none;
  }
}

.stage__error {
  position: absolute;
  color: var(--fg-muted);
  font-size: 0.8rem;
}

.stage__nav {
  position: absolute;
  top: 50%;
  transform: translateY(-50%);
  display: grid;
  place-items: center;
  width: 2.25rem;
  height: 2.25rem;
  color: var(--fg);
  background: rgba(10, 10, 11, 0.7);
  border: 1px solid var(--line-strong);
  border-radius: 50%;
  cursor: pointer;
  backdrop-filter: blur(8px);
  transition: background-color 0.15s;

  &:hover { background: rgba(10, 10, 11, 0.9); }
  &--prev { left: 0.75rem; }
  &--next { right: 0.75rem; }
}

.bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  padding: 0.65rem 1rem;
  border-top: 1px solid var(--line);
  font-size: 0.72rem;
  color: var(--fg-muted);
}

.bar__name {
  font-family: var(--font-mono);
  min-width: 0;
}

.bar__meta {
  display: flex;
  gap: 1rem;
  flex-shrink: 0;
  font-family: var(--font-mono);
}

.thumbs {
  display: flex;
  gap: 0.5rem;
  padding: 0.75rem 1rem;
  overflow-x: auto;
  border-top: 1px solid var(--line);
}

.thumbs__item {
  flex: 0 0 auto;
  width: 4.5rem;
  height: 3.25rem;
  padding: 0;
  overflow: hidden;
  background: #111113;
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
  cursor: pointer;
  opacity: 0.55;
  transition: opacity 0.15s, border-color 0.15s;

  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }

  &:hover { opacity: 0.85; }

  &--active {
    opacity: 1;
    border-color: var(--fg);
  }
}
</style>
