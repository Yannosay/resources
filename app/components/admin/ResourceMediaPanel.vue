<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import type { PublicResourceFile, ResourceCategory } from '~~/shared/resource'
import { CATEGORY_DEFS, isAcceptedFile } from '~~/shared/resource'
import { formatBytes } from '~/utils/format'
import { errorMessage, itemsFromDrop, pathOf, uploadFiles, type UploadItem } from '~/utils/uploader'

const props = defineProps<{
  slug: string
  category: ResourceCategory
  files: PublicResourceFile[]
  coverUrl: string | null
  canEdit: boolean
}>()
const emit = defineEmits<{ changed: [] }>()

const def = computed(() => CATEGORY_DEFS[props.category])
const allowFolder = computed(() => def.value.upload.kind === 'folder' || def.value.upload.kind === 'folder-or-file')
const allowMultiple = computed(() => def.value.upload.kind !== 'single-file')
const accept = computed(() => def.value.upload.accept.filter(a => a !== '*').join(','))
const totalSize = computed(() => props.files.reduce((s, f) => s + f.size, 0))

const fileInput = ref<HTMLInputElement | null>(null)
const folderInput = ref<HTMLInputElement | null>(null)
const coverInput = ref<HTMLInputElement | null>(null)

const pending = ref<UploadItem[]>([])
const busy = ref<'files' | 'cover' | null>(null)
const progress = ref({ loaded: 0, total: 0 })
const message = ref<{ kind: 'ok' | 'error'; text: string } | null>(null)
const coverVersion = ref(0)
let controller: AbortController | null = null

const percent = computed(() => (progress.value.total ? Math.round(progress.value.loaded / progress.value.total * 100) : 0))

function stage(items: UploadItem[]): void {
  const ok = items.filter(i => isAcceptedFile(props.category, i.path) && i.file.size > 0)
  const max = def.value.upload.maxFiles
  pending.value = (allowMultiple.value ? ok : ok.slice(0, 1)).slice(0, max)
  message.value = ok.length < items.length
    ? { kind: 'error', text: `${items.length - ok.length} file(s) skipped: not accepted for ${def.value.label}.` }
    : null
}

function onPick(e: Event): void {
  const input = e.target as HTMLInputElement
  stage(Array.from(input.files ?? []).map(file => ({ file, path: pathOf(file) })))
  input.value = ''
}

async function onDrop(e: DragEvent): Promise<void> {
  if (!props.canEdit || busy.value) return
  stage(await itemsFromDrop(e))
}

async function replaceFiles(): Promise<void> {
  if (pending.value.length === 0 || busy.value) return
  busy.value = 'files'
  message.value = null
  controller = new AbortController()
  progress.value = { loaded: 0, total: pending.value.reduce((s, i) => s + i.file.size, 0) }
  try {
    const uploadId = await uploadFiles({
      purpose: 'replace',
      slug: props.slug,
      items: pending.value,
      signal: controller.signal,
      onProgress: (p) => { progress.value = p }
    })
    await $fetch(`/api/admin/uploads/${uploadId}/commit`, { method: 'POST', body: {} })
    pending.value = []
    message.value = { kind: 'ok', text: 'Files replaced. Direct URLs now point to the new files where the file names match.' }
    emit('changed')
  } catch (err) {
    message.value = { kind: 'error', text: errorMessage(err, 'Replacing the files failed.') }
  } finally {
    busy.value = null
    controller = null
  }
}

async function onPickCover(e: Event): Promise<void> {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  busy.value = 'cover'
  message.value = null
  try {
    await $fetch(`/api/admin/resources/${props.slug}/cover`, {
      method: 'PUT',
      body: file,
      headers: { 'content-type': file.type || 'application/octet-stream' }
    })
    coverVersion.value += 1
    message.value = { kind: 'ok', text: 'Cover updated.' }
    emit('changed')
  } catch (err) {
    message.value = { kind: 'error', text: errorMessage(err, 'The cover could not be uploaded.') }
  } finally {
    busy.value = null
  }
}

async function removeCover(): Promise<void> {
  busy.value = 'cover'
  message.value = null
  try {
    await $fetch(`/api/admin/resources/${props.slug}/cover`, { method: 'DELETE' })
    message.value = { kind: 'ok', text: 'Cover removed.' }
    emit('changed')
  } catch (err) {
    message.value = { kind: 'error', text: errorMessage(err) }
  } finally {
    busy.value = null
  }
}

function cancel(): void {
  controller?.abort()
}

onBeforeUnmount(() => controller?.abort())
</script>

<template>
  <section class="media" @dragover.prevent @drop.prevent="onDrop">
    <div class="media__col">
      <header class="media__head">
        <h2 class="media__title">Files</h2>
        <span class="media__meta">{{ files.length }} {{ files.length === 1 ? 'file' : 'files' }} · {{ formatBytes(totalSize) }}</span>
      </header>

      <ul class="media__files">
        <li v-for="f in files" :key="f.index" class="media__file">
          <a :href="f.url" target="_blank" rel="noopener" class="media__file-name truncate" :title="f.path">{{ f.path }}</a>
          <span class="media__file-size">{{ formatBytes(f.size) }}</span>
        </li>
      </ul>

      <template v-if="canEdit">
        <div v-if="pending.length" class="media__pending">
          <p class="media__pending-title">
            Replace with {{ pending.length }} {{ pending.length === 1 ? 'file' : 'files' }}
            ({{ formatBytes(pending.reduce((s, i) => s + i.file.size, 0)) }})
          </p>
          <ul class="media__files media__files--pending">
            <li v-for="p in pending.slice(0, 8)" :key="p.path" class="media__file">
              <span class="media__file-name truncate">{{ p.path }}</span>
              <span class="media__file-size">{{ formatBytes(p.file.size) }}</span>
            </li>
            <li v-if="pending.length > 8" class="media__file media__file--more">and {{ pending.length - 8 }} more</li>
          </ul>
          <div v-if="busy === 'files'" class="progress" role="progressbar" :aria-valuenow="percent" aria-valuemin="0" aria-valuemax="100">
            <div class="progress__bar"><div class="progress__fill" :style="{ width: `${percent}%` }" /></div>
            <span class="progress__text">{{ percent }}% · {{ formatBytes(progress.loaded) }} / {{ formatBytes(progress.total) }}</span>
          </div>
          <div class="media__actions">
            <button type="button" class="btn btn--primary btn--sm" :disabled="busy !== null" @click="replaceFiles">
              {{ busy === 'files' ? 'Uploading…' : 'Replace files' }}
            </button>
            <button v-if="busy === 'files'" type="button" class="btn btn--ghost btn--sm" @click="cancel">Cancel</button>
            <button v-else type="button" class="btn btn--ghost btn--sm" @click="pending = []">Discard</button>
          </div>
        </div>
        <div v-else class="media__actions">
          <button type="button" class="btn btn--ghost btn--sm" :disabled="busy !== null" @click="fileInput?.click()">Replace with files…</button>
          <button v-if="allowFolder" type="button" class="btn btn--ghost btn--sm" :disabled="busy !== null" @click="folderInput?.click()">Replace with folder…</button>
          <span class="media__hint">or drop files here</span>
        </div>
        <input ref="fileInput" type="file" hidden :accept="accept" :multiple="allowMultiple" @change="onPick">
        <input ref="folderInput" type="file" hidden webkitdirectory multiple @change="onPick">
      </template>
    </div>

    <div class="media__col media__col--cover">
      <header class="media__head">
        <h2 class="media__title">Cover</h2>
      </header>
      <div class="media__cover">
        <img v-if="coverUrl" :src="`${coverUrl}?v=${coverVersion}`" alt="Current cover">
        <span v-else class="media__cover-empty">No cover</span>
      </div>
      <div v-if="canEdit" class="media__actions">
        <button type="button" class="btn btn--ghost btn--sm" :disabled="busy !== null" @click="coverInput?.click()">
          {{ busy === 'cover' ? 'Saving…' : coverUrl ? 'Change' : 'Add cover' }}
        </button>
        <button v-if="coverUrl" type="button" class="btn btn--ghost btn--sm" :disabled="busy !== null" @click="removeCover">Remove</button>
        <input ref="coverInput" type="file" hidden accept="image/png,image/jpeg,image/webp,image/gif" @change="onPickCover">
      </div>
      <p class="media__hint">PNG, JPEG, WebP or GIF, up to 10 MB. Used as the card thumbnail, album art and video poster.</p>
    </div>

    <p v-if="message" class="media__message" :class="`media__message--${message.kind}`" role="status">{{ message.text }}</p>
  </section>
</template>

<style scoped lang="scss">
.media {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 16rem;
  gap: 1.5rem;
  padding: 1.25rem;
  background: var(--bg-elevated);
  border: 1px solid var(--line);
  border-radius: var(--radius-lg);

  @media (max-width: 760px) { grid-template-columns: 1fr; }
}

.media__col { min-width: 0; display: flex; flex-direction: column; gap: 0.75rem; }

.media__head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 1rem;
}

.media__title {
  font-size: 0.68rem;
  font-weight: 500;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--fg-dim);
}

.media__meta { font-family: var(--font-mono); font-size: 0.68rem; color: var(--fg-muted); }

.media__files {
  list-style: none;
  max-height: 14rem;
  overflow-y: auto;
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);

  &--pending { max-height: 10rem; }
}

.media__file {
  display: flex;
  justify-content: space-between;
  gap: 1rem;
  padding: 0.45rem 0.75rem;
  font-family: var(--font-mono);
  font-size: 0.72rem;
  border-bottom: 1px solid var(--line);

  &:last-child { border-bottom: 0; }
  &--more { color: var(--fg-dim); }
}

.media__file-name { min-width: 0; color: var(--fg); }
a.media__file-name:hover { text-decoration: underline; text-underline-offset: 2px; }
.media__file-size { flex-shrink: 0; color: var(--fg-muted); }

.media__pending {
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
  padding: 0.75rem;
  border: 1px dashed var(--line-strong);
  border-radius: var(--radius-sm);
}

.media__pending-title { font-size: 0.75rem; }

.media__actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
}

.media__hint { font-size: 0.68rem; color: var(--fg-dim); }

.media__cover {
  display: grid;
  place-items: center;
  aspect-ratio: 16 / 10;
  overflow: hidden;
  background: #111113;
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);

  img { width: 100%; height: 100%; object-fit: cover; }
}

.media__cover-empty { font-size: 0.72rem; color: var(--fg-dim); }

.media__message {
  grid-column: 1 / -1;
  padding: 0.6rem 0.85rem;
  font-size: 0.75rem;
  border-radius: var(--radius-sm);
  border: 1px solid;

  &--ok { color: var(--success); border-color: rgba(110, 231, 183, 0.3); background: rgba(110, 231, 183, 0.05); }
  &--error { color: var(--danger); border-color: rgba(248, 113, 113, 0.3); background: rgba(248, 113, 113, 0.05); }
}

.progress__bar { height: 5px; background: var(--bg-hover); border-radius: 3px; overflow: hidden; }
.progress__fill { height: 100%; background: var(--fg); transition: width 0.2s linear; }
.progress__text { display: block; margin-top: 0.3rem; font-family: var(--font-mono); font-size: 0.66rem; color: var(--fg-muted); }

.btn {
  display: inline-flex;
  align-items: center;
  padding: 0.5rem 0.9rem;
  font-size: 0.74rem;
  font-weight: 500;
  border: 1px solid transparent;
  border-radius: var(--radius-sm);
  cursor: pointer;

  &:disabled { opacity: 0.5; cursor: default; }
  &--primary { color: var(--bg); background: var(--fg); }
  &--ghost { color: var(--fg); background: transparent; border-color: var(--line-strong); }
  &--ghost:hover:not(:disabled) { background: var(--bg-hover); }
  &--sm { padding: 0.4rem 0.75rem; font-size: 0.7rem; }
}
</style>
