<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import type { PublicResourceFile } from '~~/shared/resource'
import { formatBytes } from '~/utils/format'

const props = defineProps<{
  slug: string
  file: PublicResourceFile
  coverUrl: string | null
  title: string
}>()

interface Entry { path: string; size: number; compressedSize: number; isDirectory: boolean }

const state = ref<'loading' | 'ready' | 'unsupported' | 'error'>('loading')
const entries = ref<Entry[]>([])
const filter = ref('')
const coverFailed = ref(false)

const files = computed(() => entries.value.filter(e => !e.isDirectory))
const totalSize = computed(() => files.value.reduce((s, e) => s + e.size, 0))
const shown = computed(() => {
  const q = filter.value.trim().toLowerCase()
  const list = q ? files.value.filter(e => e.path.toLowerCase().includes(q)) : files.value
  return list.slice(0, 1000)
})

async function load(): Promise<void> {
  state.value = 'loading'
  try {
    const data = await $fetch<{ supported: boolean; entries: Entry[] }>(
      `/api/public/resources/${props.slug}/contents`, { query: { file: props.file.index } })
    entries.value = [...data.entries].sort((a, b) => a.path.localeCompare(b.path))
    state.value = data.supported ? 'ready' : 'unsupported'
  } catch {
    state.value = 'error'
  }
}

function depth(path: string): number {
  return path.split('/').length - 1
}

watch(() => props.file.url, load)
onMounted(load)
</script>

<template>
  <div class="archive">
    <div class="archive__head">
      <div class="archive__art">
        <img v-if="coverUrl && !coverFailed" :src="coverUrl" :alt="`Cover for ${title}`" @error="coverFailed = true">
        <svg v-else viewBox="0 0 24 24" width="32" height="32" fill="none" stroke="currentColor" stroke-width="1.25" aria-hidden="true">
          <path d="M21 8v13H3V8" /><path d="M1 3h22v5H1z" /><path d="M10 12h4" />
        </svg>
      </div>
      <div class="archive__info">
        <span class="archive__name truncate">{{ file.name }}</span>
        <span class="archive__meta">
          {{ formatBytes(file.size) }}<template v-if="state === 'ready'">, {{ files.length.toLocaleString('en') }} {{ files.length === 1 ? 'file' : 'files' }}, {{ formatBytes(totalSize) }} unpacked</template>
        </span>
      </div>
    </div>

    <div v-if="state === 'loading'" class="archive__status">Reading archive contents…</div>
    <div v-else-if="state === 'unsupported'" class="archive__status">
      Contents can be listed for ZIP archives only. Download the file to inspect it.
    </div>
    <div v-else-if="state === 'error'" class="archive__status archive__status--error">The archive could not be read.</div>
    <template v-else>
      <div v-if="files.length > 12" class="archive__filter">
        <input v-model="filter" type="search" placeholder="Filter files…" aria-label="Filter files">
      </div>
      <ul class="tree" aria-label="Archive contents">
        <li v-for="e in shown" :key="e.path" class="tree__row" :style="{ paddingLeft: `${1 + Math.min(depth(e.path), 8) * 0.9}rem` }">
          <span class="tree__path truncate" :title="e.path">{{ e.path.split('/').pop() }}</span>
          <span class="tree__dir truncate">{{ depth(e.path) > 0 ? `${e.path.split('/').slice(0, -1).join('/')}/` : '' }}</span>
          <span class="tree__size">{{ formatBytes(e.size) }}</span>
        </li>
        <li v-if="shown.length === 0" class="tree__empty">No files match.</li>
      </ul>
    </template>
  </div>
</template>

<style scoped lang="scss">
.archive__head {
  display: flex;
  align-items: center;
  gap: 1rem;
  padding: 1.25rem;
  border-bottom: 1px solid var(--line);
}

.archive__art {
  flex-shrink: 0;
  display: grid;
  place-items: center;
  width: 4rem;
  height: 4rem;
  overflow: hidden;
  color: var(--fg-dim);
  background: var(--bg-hover);
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);

  img { width: 100%; height: 100%; object-fit: cover; }
}

.archive__info {
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
  min-width: 0;
}

.archive__name { font-family: var(--font-mono); font-size: 0.85rem; }
.archive__meta { font-size: 0.72rem; color: var(--fg-muted); }

.archive__status {
  padding: 2rem 1.25rem;
  font-size: 0.8rem;
  color: var(--fg-muted);

  &--error { color: var(--danger); }
}

.archive__filter {
  padding: 0.75rem 1rem;
  border-bottom: 1px solid var(--line);

  input {
    width: 100%;
    padding: 0.45rem 0.75rem;
    font-size: 0.78rem;
    background: var(--bg);
    border: 1px solid var(--line-strong);
    border-radius: var(--radius-sm);
  }
}

.tree {
  list-style: none;
  margin: 0;
  padding: 0.5rem 0;
  max-height: 28rem;
  overflow-y: auto;
  font-family: var(--font-mono);
  font-size: 0.75rem;
}

.tree__row {
  display: grid;
  grid-template-columns: auto 1fr auto;
  align-items: baseline;
  gap: 0.75rem;
  padding: 0.3rem 1rem;

  &:hover { background: var(--bg-hover); }
}

.tree__path { color: var(--fg); }
.tree__dir { color: var(--fg-dim); font-size: 0.68rem; }
.tree__size { color: var(--fg-muted); font-size: 0.68rem; }
.tree__empty { padding: 1rem; color: var(--fg-muted); }
</style>
