<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { onBeforeRouteLeave, useRouter } from 'vue-router'
import type { FieldErrors, ResourceCategory } from '~~/shared/resource'
import {
  CATEGORY_DEFS,
  RESOURCE_CATEGORIES,
  UPLOAD_LIMITS,
  fileKindFor,
  isAcceptedFile,
  slugProblem,
  slugify,
  validateResourceDraft
} from '~~/shared/resource'
import ResourceDetailsForm, { type ResourceDetails } from '~/components/resource/ResourceDetailsForm.vue'
import CategoryIcon from '~/components/ui/CategoryIcon.vue'
import PillButton from '~/components/ui/PillButton.vue'
import { formatBytes } from '~/utils/format'
import { errorMessage as describeError, itemsFromDrop, pathOf, uploadFiles, type UploadItem } from '~/utils/uploader'
import { generateThumbnail } from '~/utils/thumbnail'

definePageMeta({ layout: 'admin', middleware: 'admin-auth' })
useHead({ title: 'Upload', meta: [{ name: 'robots', content: 'noindex, nofollow' }] })

const router = useRouter()
const config = useRuntimeConfig()
const siteUrl = String(config.public.siteUrl).replace(/\/+$/, '')

const category = ref<ResourceCategory | null>(null)
const def = computed(() => (category.value ? CATEGORY_DEFS[category.value] : null))

function emptyDetails(): ResourceDetails {
  return { title: '', description: '', visibility: '', status: 'published', license: 'All Rights Reserved', tags: '', attribution: '', metadata: {} }
}
const details = ref<ResourceDetails>(emptyDetails())

/* ---------------- Category ---------------- */

function pickCategory(key: ResourceCategory): void {
  const previous = category.value
  category.value = key
  details.value = { ...details.value, metadata: {} }
  if (previous && files.value.length) {
    const kept = files.value.filter(i => isAcceptedFile(key, i.path))
    skipped.value = files.value.filter(i => !kept.includes(i)).map(i => i.path)
    files.value = kept
  }
  if (!CATEGORY_DEFS[key].upload.cover) clearCover()
  void nextTick(() => document.getElementById('upload-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
}

/* ---------------- Files ---------------- */

const files = ref<UploadItem[]>([])
const skipped = ref<string[]>([])
const dragging = ref(false)
const fileInput = ref<HTMLInputElement | null>(null)
const folderInput = ref<HTMLInputElement | null>(null)

const allowFolder = computed(() => def.value?.upload.kind === 'folder' || def.value?.upload.kind === 'folder-or-file')
const allowMultiple = computed(() => def.value?.upload.kind !== 'single-file')
const maxFiles = computed(() => Math.min(def.value?.upload.maxFiles ?? 1, UPLOAD_LIMITS.MAX_FILES))
const acceptAttr = computed(() => (def.value?.upload.accept ?? []).filter(a => a !== '*').join(','))
const totalBytes = computed(() => files.value.reduce((s, i) => s + i.file.size, 0))
const LIST_LIMIT = 200

function addItems(items: UploadItem[]): void {
  if (!category.value) return
  const cat = category.value
  const problems: string[] = []
  const accepted = items.filter((i) => {
    if (i.file.size === 0) { problems.push(`${i.path} (empty)`); return false }
    if (i.file.size > UPLOAD_LIMITS.MAX_FILE_BYTES) { problems.push(`${i.path} (over ${formatBytes(UPLOAD_LIMITS.MAX_FILE_BYTES)})`); return false }
    if (!isAcceptedFile(cat, i.path)) { problems.push(i.path); return false }
    return true
  })
  const merged = allowMultiple.value ? [...files.value, ...accepted] : accepted.slice(-1)
  const byPath = new Map<string, UploadItem>()
  for (const item of merged) byPath.set(item.path, item)
  let next = [...byPath.values()].sort((a, b) => a.path.localeCompare(b.path))
  if (next.length > maxFiles.value) {
    problems.push(`${next.length - maxFiles.value} file(s) over the limit of ${maxFiles.value}`)
    next = next.slice(0, maxFiles.value)
  }
  files.value = next
  skipped.value = problems

  const first = files.value[0]
  if (first && !details.value.title) {
    const root = first.path.includes('/') ? first.path.split('/')[0]! : first.file.name.replace(/\.[^.]+$/, '')
    details.value = { ...details.value, title: root.replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim() }
  }
}

function onPick(e: Event): void {
  const input = e.target as HTMLInputElement
  addItems(Array.from(input.files ?? []).map(file => ({ file, path: pathOf(file) })))
  input.value = ''
}

async function onDrop(e: DragEvent): Promise<void> {
  dragging.value = false
  if (!category.value || busy.value) return
  addItems(await itemsFromDrop(e))
}

function removeFile(path: string): void {
  files.value = files.value.filter(i => i.path !== path)
}

/* ---------------- Cover ---------------- */

const COVER_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif']
const coverFile = ref<File | null>(null)
const coverPreview = ref<string | null>(null)
const coverError = ref<string | null>(null)
const coverInput = ref<HTMLInputElement | null>(null)

function clearCover(): void {
  if (coverPreview.value) URL.revokeObjectURL(coverPreview.value)
  coverFile.value = null
  coverPreview.value = null
  coverError.value = null
}

function onPickCover(e: Event): void {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  if (!COVER_TYPES.includes(file.type)) { coverError.value = 'Use a PNG, JPEG, WebP or GIF image.'; return }
  if (file.size > UPLOAD_LIMITS.MAX_COVER_BYTES) { coverError.value = `Covers can be at most ${formatBytes(UPLOAD_LIMITS.MAX_COVER_BYTES)}.`; return }
  clearCover()
  coverFile.value = file
  coverPreview.value = URL.createObjectURL(file)
}

/* ---------------- Slug ---------------- */

const slug = ref('')
const slugEdited = ref(false)
const slugState = ref<'idle' | 'checking' | 'available' | 'taken'>('idle')
const slugMessage = ref<string | null>(null)
let slugTimer: ReturnType<typeof setTimeout> | undefined
let slugRequest = 0

watch(() => details.value.title, (t) => {
  if (!slugEdited.value) slug.value = slugify(t)
})

function onSlugInput(e: Event): void {
  slugEdited.value = true
  const input = e.target as HTMLInputElement
  slug.value = slugify(input.value, { final: false })
  input.value = slug.value
}

function onSlugBlur(): void {
  slug.value = slugify(slug.value)
  touchedSlug.value = true
  if (!slug.value) slugEdited.value = false
}

watch(slug, (value) => {
  clearTimeout(slugTimer)
  const final = slugify(value)
  if (!final || slugProblem(final)) { slugState.value = 'idle'; slugMessage.value = null; return }
  slugState.value = 'checking'
  slugTimer = setTimeout(async () => {
    const id = ++slugRequest
    try {
      const r = await $fetch<{ available: boolean; reason: string | null }>(`/api/admin/slugs/${final}`)
      if (id !== slugRequest) return
      slugState.value = r.available ? 'available' : 'taken'
      slugMessage.value = r.reason
    } catch {
      if (id === slugRequest) slugState.value = 'idle'
    }
  }, 350)
})

/* ---------------- Validation ---------------- */

const touchedSlug = ref(false)
const submitAttempted = ref(false)
const serverErrors = ref<FieldErrors>({})

const errors = computed<FieldErrors>(() => {
  if (!category.value) return {}
  const e: FieldErrors = {
    ...validateResourceDraft(category.value, details.value),
    ...serverErrors.value
  }
  const finalSlug = slugify(slug.value)
  const problem = slugProblem(finalSlug)
  if (problem) e.slug = problem
  else if (slugState.value === 'taken') e.slug = slugMessage.value ?? 'Another resource already uses this slug.'
  if (files.value.length === 0) e.files = `Add at least one file.`
  if (totalBytes.value > UPLOAD_LIMITS.MAX_RESOURCE_BYTES) e.files = `Total size is over ${formatBytes(UPLOAD_LIMITS.MAX_RESOURCE_BYTES)}.`
  return e
})

watch(details, () => { serverErrors.value = {} }, { deep: true })

const errorCount = computed(() => Object.keys(errors.value).length)
const showSlugError = computed(() => (submitAttempted.value || touchedSlug.value) && errors.value.slug)

/* ---------------- Submit ---------------- */

const busy = ref(false)
const phase = ref<'uploading' | 'finishing' | null>(null)
const progress = ref({ loaded: 0, total: 0 })
const failure = ref<string | null>(null)
let controller: AbortController | null = null
const percent = computed(() => (progress.value.total ? Math.round(progress.value.loaded / progress.value.total * 100) : 0))

async function submit(): Promise<void> {
  if (!category.value || busy.value) return
  submitAttempted.value = true
  failure.value = null
  slug.value = slugify(slug.value)
  if (errorCount.value > 0) {
    await nextTick()
    document.querySelector<HTMLElement>('[aria-invalid="true"], .is-invalid')?.focus()
    document.querySelector('.field--invalid, .is-invalid')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    return
  }

  busy.value = true
  phase.value = 'uploading'
  controller = new AbortController()
  progress.value = { loaded: 0, total: totalBytes.value }
  try {
    const uploadId = await uploadFiles({
      purpose: 'create',
      slug: slug.value,
      category: category.value,
      items: files.value,
      signal: controller.signal,
      onProgress: (p) => { progress.value = p }
    })
    phase.value = 'finishing'
    const d = details.value
    const result = await $fetch<{ slug: string }>(`/api/admin/uploads/${uploadId}/commit`, {
      method: 'POST',
      body: {
        title: d.title.trim(),
        description: d.description.trim(),
        visibility: d.visibility,
        status: d.status,
        license: d.license,
        tags: d.tags,
        attribution: d.attribution.trim(),
        metadata: d.metadata
      }
    })

    let notice: string | undefined
    if (coverFile.value) {
      try {
        await $fetch(`/api/admin/resources/${result.slug}/cover`, {
          method: 'PUT',
          body: coverFile.value,
          headers: { 'content-type': coverFile.value.type }
        })
      } catch (err) {
        notice = `Uploaded, but the cover failed: ${describeError(err)}`
      }
    }
    const visual = coverFile.value && !notice
      ? { file: coverFile.value, kind: 'image' as const }
      : files.value.map(i => ({ file: i.file, kind: fileKindFor(i.path) }))
          .find((c): c is { file: File; kind: 'image' | 'video' } => c.kind === 'image' || c.kind === 'video')
    if (visual) {
      const url = URL.createObjectURL(visual.file)
      try { await generateThumbnail(result.slug, { url, kind: visual.kind }) } finally { URL.revokeObjectURL(url) }
    }

    completed.value = true
    await router.push({ path: `/admin/resource/${result.slug}`, query: notice ? { notice } : { created: '1' } })
  } catch (err) {
    const data = (err as { data?: { data?: { fields?: FieldErrors } } }).data?.data
    if (data?.fields) serverErrors.value = data.fields
    const status = (err as { status?: number; statusCode?: number }).status ?? (err as { statusCode?: number }).statusCode
    if (status === 409) {
      slugState.value = 'taken'
      slugMessage.value = 'Another resource took this slug while you were uploading.'
    }
    failure.value = describeError(err, 'The upload failed. Check your connection and try again.')
  } finally {
    busy.value = false
    phase.value = null
    controller = null
  }
}

function cancel(): void {
  controller?.abort()
}

/* ---------------- Leaving the page ---------------- */

const completed = ref(false)
const hasWork = computed(() => !completed.value && (busy.value || files.value.length > 0 || details.value.title.trim().length > 0))

function onBeforeUnload(e: BeforeUnloadEvent): void {
  if (hasWork.value) e.preventDefault()
}

onBeforeRouteLeave(() => {
  if (!hasWork.value) return true
  const message = busy.value
    ? 'An upload is in progress. Leaving cancels it.'
    : 'You have files or details that have not been uploaded. Leave anyway?'
  if (!window.confirm(message)) return false
  controller?.abort()
  return true
})

if (import.meta.client) window.addEventListener('beforeunload', onBeforeUnload)
onBeforeUnmount(() => {
  window.removeEventListener('beforeunload', onBeforeUnload)
  clearTimeout(slugTimer)
  controller?.abort()
  if (coverPreview.value) URL.revokeObjectURL(coverPreview.value)
})
</script>

<template>
  <div class="upload">
    <header class="upload__head">
      <h1 class="display display--section">Upload</h1>
      <p class="lede">Choose what you are uploading. The form adapts to the category: accepted files, required details and previews.</p>
    </header>

    <section class="step" aria-labelledby="step-category">
      <h2 id="step-category" class="step__title"><span class="step__num">01</span> Category</h2>
      <div class="categories" role="radiogroup" aria-label="Category">
        <label
          v-for="key in RESOURCE_CATEGORIES"
          :key="key"
          class="category"
          :class="{ 'category--active': category === key }"
        >
          <input
            type="radio"
            name="category"
            class="visually-hidden"
            :value="key"
            :checked="category === key"
            :disabled="busy"
            @change="pickCategory(key)"
          >
          <CategoryIcon :category="key" :size="22" />
          <span class="category__text">
            <span class="category__label">{{ CATEGORY_DEFS[key].label }}</span>
            <span class="category__desc">{{ CATEGORY_DEFS[key].upload.hint }}</span>
          </span>
        </label>
      </div>
    </section>

    <form v-if="category && def" id="upload-form" class="layout" novalidate @submit.prevent="submit">
      <section class="step" aria-labelledby="step-files">
        <h2 id="step-files" class="step__title"><span class="step__num">02</span> Files</h2>

        <div
          class="drop"
          :class="{ 'drop--active': dragging, 'is-invalid': submitAttempted && errors.files }"
          tabindex="-1"
          @dragover.prevent="dragging = true"
          @dragleave.self="dragging = false"
          @drop.prevent="onDrop"
        >
          <p class="drop__title">
            {{ files.length ? 'Drop more here, or' : allowFolder ? 'Drop files or a folder here, or' : allowMultiple ? 'Drop files here, or' : 'Drop the file here, or' }}
          </p>
          <div class="drop__actions">
            <PillButton size="sm" :disabled="busy" @click="fileInput?.click()">{{ allowMultiple ? 'Choose files' : 'Choose file' }}</PillButton>
            <PillButton v-if="allowFolder" size="sm" :disabled="busy" @click="folderInput?.click()">Choose folder</PillButton>
          </div>
          <p class="drop__hint">{{ def.upload.hint }}. Up to {{ maxFiles }} {{ maxFiles === 1 ? 'file' : 'files' }}, {{ formatBytes(UPLOAD_LIMITS.MAX_FILE_BYTES) }} each</p>
        </div>
        <input ref="fileInput" type="file" hidden :accept="acceptAttr" :multiple="allowMultiple" @change="onPick">
        <input ref="folderInput" type="file" hidden webkitdirectory multiple @change="onPick">

        <p v-if="submitAttempted && errors.files" class="error" role="alert">{{ errors.files }}</p>
        <p v-if="skipped.length" class="warning" role="status">
          Skipped: {{ skipped.slice(0, 4).join(', ') }}<template v-if="skipped.length > 4"> and {{ skipped.length - 4 }} more</template>.
          {{ def.label }} accepts {{ def.upload.hint }}.
        </p>

        <div v-if="files.length" class="files">
          <div class="files__head">
            <span>{{ files.length }} {{ files.length === 1 ? 'file' : 'files' }}, {{ formatBytes(totalBytes) }}</span>
            <button type="button" class="link" :disabled="busy" @click="files = []">Remove all</button>
          </div>
          <ul class="files__list">
            <li v-for="item in files.slice(0, LIST_LIMIT)" :key="item.path" class="files__row">
              <span class="files__name" :title="item.path">{{ item.path }}</span>
              <span class="files__size">{{ formatBytes(item.file.size) }}</span>
              <button type="button" class="files__remove" :disabled="busy" :aria-label="`Remove ${item.path}`" @click="removeFile(item.path)">×</button>
            </li>
            <li v-if="files.length > LIST_LIMIT" class="files__row files__row--more">and {{ files.length - LIST_LIMIT }} more</li>
          </ul>
        </div>

        <div v-if="def.upload.cover" class="cover">
          <h3 class="cover__title">Cover <span class="cover__opt">optional</span></h3>
          <div class="cover__body">
            <button type="button" class="cover__frame" :disabled="busy" :aria-label="coverFile ? 'Change cover image' : 'Add a cover image'" @click="coverInput?.click()">
              <img v-if="coverPreview" :src="coverPreview" alt="">
              <span v-else>Add image</span>
            </button>
            <div class="cover__text">
              <p>Shown on cards, as album art and as the video poster.</p>
              <p class="cover__meta">PNG, JPEG, WebP or GIF, up to {{ formatBytes(UPLOAD_LIMITS.MAX_COVER_BYTES) }}.</p>
              <button v-if="coverFile" type="button" class="link" :disabled="busy" @click="clearCover">Remove cover</button>
              <p v-if="coverError" class="error">{{ coverError }}</p>
            </div>
          </div>
          <input ref="coverInput" type="file" hidden accept="image/png,image/jpeg,image/webp,image/gif" @change="onPickCover">
        </div>
      </section>

      <section class="step" aria-labelledby="step-details">
        <h2 id="step-details" class="step__title"><span class="step__num">03</span> Details</h2>

        <div class="slug" :class="{ 'field--invalid': showSlugError }">
          <label for="f-slug" class="slug__label">Address <span class="slug__req" aria-hidden="true">*</span></label>
          <div class="slug__control">
            <span class="slug__prefix" aria-hidden="true">/resource/</span>
            <input
              id="f-slug"
              :value="slug"
              type="text"
              inputmode="url"
              autocomplete="off"
              spellcheck="false"
              :maxlength="64"
              placeholder="your-resource"
              :disabled="busy"
              aria-required="true"
              :aria-invalid="showSlugError ? 'true' : undefined"
              aria-describedby="f-slug-status"
              @input="onSlugInput"
              @blur="onSlugBlur"
            >
          </div>
          <p id="f-slug-status" class="slug__status" :class="`slug__status--${showSlugError ? 'error' : slugState}`" aria-live="polite">
            <template v-if="showSlugError">{{ errors.slug }}</template>
            <template v-else-if="slugState === 'checking'">Checking…</template>
            <template v-else-if="slugState === 'available'">Available: {{ siteUrl }}/resource/{{ slugify(slug) }}</template>
            <template v-else-if="slugState === 'taken'">{{ slugMessage }}</template>
            <template v-else>Lowercase letters, digits and hyphens. Spaces become hyphens. Filled in from the title until you edit it.</template>
          </p>
        </div>

        <ResourceDetailsForm
          v-model="details"
          :category="category"
          :errors="errors"
          :show-all-errors="submitAttempted"
          :disabled="busy"
        />
      </section>

      <div class="bar" role="region" aria-label="Upload">
        <div class="bar__inner">
          <div v-if="busy" class="bar__progress" role="progressbar" :aria-valuenow="percent" aria-valuemin="0" aria-valuemax="100">
            <div class="bar__track"><div class="bar__fill" :style="{ width: `${percent}%` }" /></div>
            <span class="bar__text">{{ phase === 'finishing' ? 'Finishing…' : `${percent}%, ${formatBytes(progress.loaded)} of ${formatBytes(progress.total)}` }}</span>
          </div>
          <p v-else-if="failure" class="bar__msg bar__msg--error" role="alert">{{ failure }}</p>
          <p v-else-if="submitAttempted && errorCount" class="bar__msg bar__msg--error" role="alert">
            {{ errorCount === 1 ? '1 field needs attention.' : `${errorCount} fields need attention.` }}
          </p>
          <p v-else class="bar__msg">
            {{ files.length ? `${files.length} ${files.length === 1 ? 'file' : 'files'}, ${formatBytes(totalBytes)}` : 'No files yet' }}
          </p>
          <div class="bar__actions">
            <PillButton v-if="busy" size="sm" :disabled="phase === 'finishing'" @click="cancel">Cancel</PillButton>
            <PillButton variant="filled" type="submit" :disabled="busy">
              {{ busy ? 'Uploading…' : details.status === 'published' ? 'Upload and publish' : details.status === 'draft' ? 'Upload as draft' : 'Upload and archive' }}
            </PillButton>
          </div>
        </div>
      </div>
    </form>
  </div>
</template>

<style lang="scss" scoped>
.upload {
  max-width: 64rem;
  margin: 0 auto;
}

.upload__head {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  margin-bottom: 3rem;
}

.step {
  padding: 2rem 0;
  border-top: 1px solid var(--line);

  &__title {
    display: flex;
    align-items: baseline;
    gap: 0.85rem;
    margin-bottom: 1.5rem;
    font-size: 1.15rem;
    font-weight: 700;
    letter-spacing: -0.02em;
  }

  &__num {
    font-family: var(--font-mono);
    font-size: 0.7rem;
    font-weight: 400;
    color: var(--fg-dim);
  }
}

.categories {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 17rem), 1fr));
  gap: 0.6rem;
}

.category {
  display: flex;
  align-items: flex-start;
  gap: 0.9rem;
  padding: 1rem 1.1rem;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: var(--radius-lg);
  cursor: pointer;
  transition: border-color 0.2s var(--ease), background-color 0.2s var(--ease);

  &:hover { border-color: var(--line-strong); background: var(--surface-2); }
  &:has(input:focus-visible) { outline: 2px solid var(--fg); outline-offset: 2px; }

  &--active {
    border-color: var(--fg);
    background: var(--surface-2);
  }

  &__text { display: flex; flex-direction: column; gap: 0.2rem; min-width: 0; }
  &__label { font-size: 0.82rem; font-weight: 500; }
  &__desc { font-size: 0.66rem; line-height: 1.55; color: var(--fg-muted); }
}

.layout { scroll-margin-top: calc(var(--header-h) + 1rem); }

.drop {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.9rem;
  padding: 2.25rem 1.5rem;
  text-align: center;
  background: var(--surface);
  border: 1px dashed var(--line-strong);
  border-radius: var(--radius-lg);
  transition: border-color 0.2s var(--ease), background-color 0.2s var(--ease);

  &--active { border-color: var(--fg); background: var(--surface-2); }
  &.is-invalid { border-color: rgba(248, 113, 113, 0.6); }

  &__title { font-size: 0.85rem; }
  &__actions { display: flex; flex-wrap: wrap; justify-content: center; gap: 0.5rem; }
  &__hint { font-size: 0.66rem; color: var(--fg-dim); }
}

.error,
.warning {
  margin-top: 0.75rem;
  font-size: 0.72rem;
  line-height: 1.6;
}

.error { color: var(--danger); }
.warning { color: var(--warning); }

.link {
  padding: 0;
  font-family: inherit;
  font-size: 0.68rem;
  color: var(--fg-muted);
  text-decoration: underline;
  text-underline-offset: 2px;
  background: none;
  border: 0;
  cursor: pointer;

  &:hover:not(:disabled) { color: var(--fg); }
  &:disabled { opacity: 0.5; cursor: default; }
}

.files {
  margin-top: 1.25rem;
  border: 1px solid var(--line);
  border-radius: var(--radius-lg);
  overflow: hidden;

  &__head {
    display: flex;
    justify-content: space-between;
    padding: 0.75rem 1rem;
    font-size: 0.7rem;
    color: var(--fg-muted);
    background: var(--surface);
    border-bottom: 1px solid var(--line);
  }

  &__list {
    max-height: 18rem;
    overflow-y: auto;
    list-style: none;
  }

  &__row {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto auto;
    align-items: center;
    gap: 1rem;
    padding: 0.5rem 0.6rem 0.5rem 1rem;
    font-family: var(--font-mono);
    font-size: 0.7rem;
    border-bottom: 1px solid var(--line);

    &:last-child { border-bottom: 0; }
    &--more { display: block; color: var(--fg-dim); }
  }

  &__name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  &__size { color: var(--fg-muted); }

  &__remove {
    width: 1.6rem;
    height: 1.6rem;
    font-size: 0.9rem;
    color: var(--fg-dim);
    background: none;
    border: 0;
    border-radius: 50%;
    cursor: pointer;

    &:hover:not(:disabled) { color: var(--fg); background: var(--bg-hover); }
  }
}

.cover {
  margin-top: 1.75rem;

  &__title { margin-bottom: 0.75rem; font-size: 0.78rem; font-weight: 500; }
  &__opt { margin-left: 0.4rem; font-weight: 300; color: var(--fg-dim); }

  &__body {
    display: flex;
    gap: 1.25rem;
    align-items: flex-start;
  }

  &__frame {
    flex-shrink: 0;
    display: grid;
    place-items: center;
    width: 10rem;
    aspect-ratio: 16 / 10;
    overflow: hidden;
    font-family: inherit;
    font-size: 0.68rem;
    color: var(--fg-muted);
    background: var(--surface);
    border: 1px dashed var(--line-strong);
    border-radius: var(--radius);
    cursor: pointer;

    img { width: 100%; height: 100%; object-fit: cover; }
    &:hover:not(:disabled) { border-color: var(--fg); }
  }

  &__text {
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
    font-size: 0.72rem;
    color: var(--fg-muted);
  }

  &__meta { color: var(--fg-dim); font-size: 0.66rem; }
}

.slug {
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
  margin-bottom: 1.5rem;

  &__label { font-size: 0.74rem; font-weight: 500; }
  &__req { color: var(--fg-muted); }

  &__control {
    display: flex;
    align-items: center;
    background: var(--surface);
    border: 1px solid var(--line-strong);
    border-radius: var(--radius);
    transition: border-color 0.15s var(--ease);

    &:focus-within { border-color: var(--fg); }

    .field--invalid & { border-color: rgba(248, 113, 113, 0.6); }

    input {
      flex: 1;
      min-width: 0;
      padding: 0.75rem 0.9rem 0.75rem 0;
      font-family: var(--font-mono);
      font-size: 0.78rem;
      background: transparent;
      border: 0;
      outline: none;

      &::placeholder { color: rgba(245, 245, 246, 0.28); }
    }
  }

  &__prefix {
    padding-left: 0.9rem;
    font-family: var(--font-mono);
    font-size: 0.78rem;
    color: var(--fg-dim);
  }

  &__status {
    font-size: 0.68rem;
    line-height: 1.6;
    color: var(--fg-dim);
    overflow-wrap: anywhere;

    &--checking { color: var(--fg-muted); }
    &--available { color: var(--success); }
    &--taken,
    &--error { color: var(--danger); }
  }
}

.bar {
  position: sticky;
  bottom: 0;
  z-index: 10;
  margin: 1rem calc(var(--gutter) * -1) 0;
  padding: 0 var(--gutter);
  background: rgba(10, 10, 11, 0.92);
  border-top: 1px solid var(--line);
  backdrop-filter: blur(12px);

  &__inner {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    padding: 0.9rem 0;
  }

  &__msg {
    font-size: 0.72rem;
    color: var(--fg-muted);

    &--error { color: var(--danger); }
  }

  &__progress {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 0.35rem;
    min-width: 12rem;
  }

  &__track { height: 4px; overflow: hidden; background: var(--bg-hover); border-radius: 2px; }
  &__fill { height: 100%; background: var(--fg); transition: width 0.2s linear; }
  &__text { font-family: var(--font-mono); font-size: 0.66rem; color: var(--fg-muted); }
  &__actions { display: flex; gap: 0.5rem; margin-left: auto; }
}
</style>
