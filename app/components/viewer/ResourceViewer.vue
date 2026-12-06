<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import type { FileKind, PublicResourceDetail, PublicResourceFile } from '~~/shared/resource'
import { formatBytes } from '~/utils/format'
import ImageViewer from './ImageViewer.vue'
import AudioPlayer from './AudioPlayer.vue'
import TextViewer from './TextViewer.vue'
import FontViewer from './FontViewer.vue'
import ArchiveViewer from './ArchiveViewer.vue'

const props = defineProps<{ resource: PublicResourceDetail }>()
const selected = defineModel<number>('selected', { required: true })

const files = computed(() => props.resource.files)
const current = computed<PublicResourceFile | undefined>(() =>
  files.value.find(f => f.index === selected.value) ?? files.value[0])

const images = computed(() => files.value.filter(f => f.kind === 'image'))
const fonts = computed(() => files.value.filter(f => f.kind === 'font'))

/*
 * Image sets and font families are shown by one viewer with its own
 * navigation (gallery strip, style list). Everything else with several
 * files gets a file navigator next to the stage.
 */
const groupedViewer = computed<'images' | 'fonts' | null>(() => {
  if (files.value.length > 1 && images.value.length === files.value.length) return 'images'
  if (fonts.value.length > 0 && fonts.value.length === files.value.length) return 'fonts'
  return null
})
const showNavigator = computed(() => files.value.length > 1 && groupedViewer.value === null)

const navigatorFilter = ref('')
const navigatorFiles = computed(() => {
  const q = navigatorFilter.value.trim().toLowerCase()
  return q ? files.value.filter(f => f.path.toLowerCase().includes(q)) : files.value
})

const KIND_LABEL: Record<FileKind, string> = {
  image: 'IMG', audio: 'AUD', video: 'VID', pdf: 'PDF', text: 'TXT', markdown: 'MD',
  font: 'FNT', archive: 'ZIP', document: 'DOC', binary: 'BIN'
}

function folderOf(path: string): string {
  const parts = path.split('/')
  return parts.length > 1 ? `${parts.slice(0, -1).join('/')}/` : ''
}

const videoError = ref(false)
const videoEl = ref<HTMLVideoElement | null>(null)
// A load error can happen before hydration attaches the @error listener.
onMounted(() => { if (videoEl.value?.error) videoError.value = true })
</script>

<template>
  <div class="viewer" :class="{ 'viewer--split': showNavigator }">
    <nav v-if="showNavigator" class="navigator" aria-label="Files">
      <div class="navigator__head">
        <span>{{ files.length }} files</span>
        <span>{{ formatBytes(resource.size) }}</span>
      </div>
      <input
        v-if="files.length > 8"
        v-model="navigatorFilter"
        class="navigator__filter"
        type="search"
        placeholder="Filter…"
        aria-label="Filter files"
      >
      <ul class="navigator__list">
        <li v-for="f in navigatorFiles" :key="f.index">
          <button
            type="button"
            class="navigator__item"
            :class="{ 'navigator__item--active': f.index === current?.index }"
            :aria-current="f.index === current?.index ? 'true' : undefined"
            @click="selected = f.index"
          >
            <span class="navigator__kind">{{ KIND_LABEL[f.kind] }}</span>
            <span class="navigator__names">
              <span class="navigator__name truncate">{{ f.name }}</span>
              <span v-if="folderOf(f.path)" class="navigator__folder truncate">{{ folderOf(f.path) }}</span>
            </span>
          </button>
        </li>
      </ul>
    </nav>

    <div class="stage">
      <ImageViewer
        v-if="groupedViewer === 'images'"
        v-model:selected="selected"
        :images="images"
        :alt="resource.metadata.altText ? String(resource.metadata.altText) : resource.title"
      />
      <FontViewer
        v-else-if="groupedViewer === 'fonts'"
        v-model:selected="selected"
        :fonts="fonts"
        :sample-text="resource.metadata.sampleText ? String(resource.metadata.sampleText) : undefined"
      />

      <template v-else-if="current">
        <ImageViewer
          v-if="current.kind === 'image'"
          v-model:selected="selected"
          :images="[current]"
          :alt="resource.metadata.altText ? String(resource.metadata.altText) : resource.title"
        />

        <AudioPlayer
          v-else-if="current.kind === 'audio'"
          :file="current"
          :title="resource.title"
          :cover-url="resource.coverUrl"
        />

        <div v-else-if="current.kind === 'video'" class="video">
          <video
            :key="current.url"
            ref="videoEl"
            :src="current.url"
            :poster="resource.coverUrl ?? undefined"
            controls
            playsinline
            preload="metadata"
            @error="videoError = true"
          />
          <p v-if="videoError" class="notice">
            Your browser cannot play this video format. <a :href="current.downloadUrl">Download the file</a> to watch it.
          </p>
        </div>

        <div v-else-if="current.kind === 'pdf'" class="pdf">
          <iframe
            :key="current.url"
            :src="`${current.url}#view=FitH`"
            :title="`${current.name} (PDF preview)`"
            loading="lazy"
          />
          <p class="pdf__fallback">
            Preview not showing? <a :href="current.url" target="_blank" rel="noopener">Open the PDF in a new tab</a>.
          </p>
        </div>

        <TextViewer
          v-else-if="current.kind === 'text' || current.kind === 'markdown'"
          :slug="resource.slug"
          :file="current"
        />

        <FontViewer
          v-else-if="current.kind === 'font'"
          :selected="current.index"
          :fonts="[current]"
        />

        <ArchiveViewer
          v-else-if="current.kind === 'archive'"
          :slug="resource.slug"
          :file="current"
          :cover-url="resource.coverUrl"
          :title="resource.title"
        />

        <div v-else class="fallback">
          <div class="fallback__icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="36" height="36" fill="none" stroke="currentColor" stroke-width="1.25">
              <path d="M14 3v5h5" /><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
            </svg>
          </div>
          <p class="fallback__name">{{ current.name }}</p>
          <p class="fallback__meta">{{ formatBytes(current.size) }} · {{ current.name.split('.').pop()?.toUpperCase() }}</p>
          <p class="fallback__hint">
            {{ current.kind === 'document'
              ? 'Word-processor documents cannot be previewed in the browser.'
              : 'This file type has no in-browser preview.' }}
          </p>
          <a v-if="resource.viewer.canDownload" :href="current.downloadUrl" class="fallback__btn">Download file</a>
        </div>
      </template>

      <div v-else class="fallback">
        <p class="fallback__hint">This resource has no files.</p>
      </div>
    </div>
  </div>
</template>

<style scoped lang="scss">
.viewer {
  overflow: hidden;
  background: var(--bg-elevated);
  border: 1px solid var(--line);
  border-radius: var(--radius-lg);

  &--split {
    display: grid;
    grid-template-columns: 16rem minmax(0, 1fr);

    @media (max-width: 860px) {
      grid-template-columns: 1fr;
    }
  }
}

.stage {
  min-width: 0;
}

.navigator {
  display: flex;
  flex-direction: column;
  min-height: 0;
  max-height: 78vh;
  border-right: 1px solid var(--line);

  @media (max-width: 860px) {
    max-height: 14rem;
    border-right: 0;
    border-bottom: 1px solid var(--line);
  }
}

.navigator__head {
  display: flex;
  justify-content: space-between;
  padding: 0.75rem 1rem;
  font-size: 0.68rem;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--fg-dim);
  border-bottom: 1px solid var(--line);
}

.navigator__filter {
  margin: 0.5rem 0.5rem 0;
  padding: 0.4rem 0.65rem;
  font-size: 0.75rem;
  background: var(--bg);
  border: 1px solid var(--line-strong);
  border-radius: var(--radius-sm);
}

.navigator__list {
  list-style: none;
  margin: 0;
  padding: 0.4rem;
  overflow-y: auto;
}

.navigator__item {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  width: 100%;
  padding: 0.4rem 0.5rem;
  text-align: left;
  color: var(--fg-muted);
  background: transparent;
  border: 0;
  border-radius: var(--radius-sm);
  cursor: pointer;

  &:hover { color: var(--fg); background: var(--bg-hover); }

  &--active {
    color: var(--fg);
    background: rgba(245, 245, 246, 0.08);
  }
}

.navigator__kind {
  flex-shrink: 0;
  width: 2.25rem;
  font-family: var(--font-mono);
  font-size: 0.58rem;
  text-align: center;
  padding: 0.1rem 0;
  border: 1px solid var(--line-strong);
  border-radius: 4px;
  color: var(--fg-dim);
}

.navigator__names {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.navigator__name {
  font-family: var(--font-mono);
  font-size: 0.72rem;
}

.navigator__folder {
  font-family: var(--font-mono);
  font-size: 0.6rem;
  color: var(--fg-dim);
}

.video {
  background: #000;

  video {
    display: block;
    width: 100%;
    max-height: 75vh;
    background: #000;
  }
}

.notice {
  padding: 0.75rem 1rem;
  font-size: 0.75rem;
  color: var(--warning);
  background: var(--bg-elevated);

  a { color: var(--fg); text-decoration: underline; }
}

.pdf {
  iframe {
    display: block;
    width: 100%;
    height: 78vh;
    border: 0;
    background: #2a2a2e;
  }
}

.pdf__fallback {
  padding: 0.6rem 1rem;
  font-size: 0.7rem;
  color: var(--fg-dim);
  border-top: 1px solid var(--line);

  a { color: var(--fg-muted); text-decoration: underline; text-underline-offset: 2px; }
}

.fallback {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.35rem;
  padding: 3.5rem 1.5rem;
  text-align: center;
}

.fallback__icon {
  display: grid;
  place-items: center;
  width: 4.5rem;
  height: 4.5rem;
  margin-bottom: 0.75rem;
  color: var(--fg-muted);
  background: var(--bg-hover);
  border: 1px solid var(--line);
  border-radius: var(--radius);
}

.fallback__name { font-family: var(--font-mono); font-size: 0.85rem; overflow-wrap: anywhere; }
.fallback__meta { font-family: var(--font-mono); font-size: 0.7rem; color: var(--fg-dim); }
.fallback__hint { margin-top: 0.5rem; font-size: 0.78rem; color: var(--fg-muted); }

.fallback__btn {
  margin-top: 1rem;
  padding: 0.55rem 1.1rem;
  font-size: 0.78rem;
  color: var(--bg);
  background: var(--fg);
  border-radius: var(--radius-sm);
}
</style>
