<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { onBeforeRouteLeave, useRouter } from 'vue-router'
import type { FieldErrors, PublicResourceFile, ResourceCategory, ResourceStatus, ResourceVisibility } from '~~/shared/resource'
import { CATEGORY_DEFS, parseTags, validateResourceDraft } from '~~/shared/resource'
import ResourceDetailsForm, { type ResourceDetails } from '~/components/resource/ResourceDetailsForm.vue'
import ResourceMediaPanel from '~/components/admin/ResourceMediaPanel.vue'
import CategoryIcon from '~/components/ui/CategoryIcon.vue'
import PillButton from '~/components/ui/PillButton.vue'
import { STATUS_LABELS, VISIBILITY_LABELS, formatBytes, formatDate } from '~/utils/format'
import { errorMessage as describeError } from '~/utils/uploader'
import { generateThumbnail } from '~/utils/thumbnail'

definePageMeta({ layout: 'admin', middleware: 'admin-auth' })
useHead({ title: 'Edit resource', meta: [{ name: 'robots', content: 'noindex, nofollow' }] })

interface AdminResource {
  slug: string
  title: string
  description: string
  category: ResourceCategory
  visibility: ResourceVisibility
  status: ResourceStatus
  license: string
  tags: string[]
  attribution: string
  metadata: Record<string, string | number>
  size: number
  fileCount: number
  downloads: number
  ownerUsername: string
  ownerDisplayName: string
  uploadedAt: string
  updatedAt: string
  publishedAt: string | null
  files: PublicResourceFile[]
  coverUrl: string | null
  hasThumbnail: boolean
  thumbnailSource: { url: string; kind: 'image' | 'video' } | null
}

const route = useRoute()
const router = useRouter()
const slug = computed(() => String(route.params.id ?? ''))
const { user, isAdmin } = useTeamSession()

const { data: resource, pending, error, refresh } = await useFetch<AdminResource>(
  () => `/api/admin/resources/${slug.value}`,
  { key: () => `admin-resource-${slug.value}` }
)

const loadError = computed(() => {
  const status = (error.value as { statusCode?: number } | null)?.statusCode
  if (status === 403) return 'You do not have permission to edit this resource.'
  if (status === 404) return 'This resource does not exist or was deleted.'
  return 'This resource could not be loaded.'
})

const canEdit = computed(() => Boolean(resource.value) && (isAdmin.value || resource.value!.ownerUsername === user.value?.username))
const category = computed<ResourceCategory>(() => resource.value?.category ?? 'other')

function toDetails(r: AdminResource): ResourceDetails {
  return {
    title: r.title,
    description: r.description ?? '',
    visibility: r.visibility,
    status: r.status,
    license: r.license,
    tags: (r.tags ?? []).join(', '),
    attribution: r.attribution ?? '',
    metadata: { ...(r.metadata ?? {}) }
  }
}

const details = ref<ResourceDetails | null>(resource.value ? toDetails(resource.value) : null)
const saved = ref<string>(details.value ? JSON.stringify(details.value) : '')

// Filled when a resource loads and after saving, not on background refreshes
// (thumbnail, cover, files), which would discard unsaved edits.
watch(() => resource.value?.slug, () => {
  if (!resource.value) return
  details.value = toDetails(resource.value)
  saved.value = JSON.stringify(details.value)
})

const isDirty = computed(() => details.value !== null && JSON.stringify(details.value) !== saved.value)

/* ---------------- Validation and saving ---------------- */

const submitAttempted = ref(false)
const serverErrors = ref<FieldErrors>({})
const errors = computed<FieldErrors>(() => (details.value
  ? { ...validateResourceDraft(category.value, details.value), ...serverErrors.value }
  : {}))
const errorCount = computed(() => Object.keys(errors.value).length)
watch(details, () => { serverErrors.value = {} }, { deep: true })

const saving = ref(false)
const message = ref<{ kind: 'ok' | 'error'; text: string } | null>(null)

if (route.query.created === '1') message.value = { kind: 'ok', text: 'Uploaded. Check the details below, then view the page.' }
if (typeof route.query.notice === 'string') message.value = { kind: 'error', text: route.query.notice.slice(0, 300) }

async function save(): Promise<void> {
  if (!details.value || !canEdit.value || saving.value) return
  submitAttempted.value = true
  if (errorCount.value > 0) {
    message.value = { kind: 'error', text: errorCount.value === 1 ? '1 field needs attention.' : `${errorCount.value} fields need attention.` }
    await nextTick()
    document.querySelector('.field--invalid')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    return
  }
  saving.value = true
  message.value = null
  const d = details.value
  try {
    await $fetch(`/api/admin/resources/${slug.value}`, {
      method: 'PATCH',
      body: {
        title: d.title.trim(),
        description: d.description.trim(),
        visibility: d.visibility,
        status: d.status,
        license: d.license,
        tags: parseTags(d.tags),
        attribution: d.attribution.trim(),
        metadata: d.metadata
      }
    })
    await refresh()
    if (resource.value) {
      details.value = toDetails(resource.value)
      saved.value = JSON.stringify(details.value)
    }
    submitAttempted.value = false
    message.value = { kind: 'ok', text: 'Saved.' }
  } catch (err) {
    const fields = (err as { data?: { data?: { fields?: FieldErrors } } }).data?.data?.fields
    if (fields) serverErrors.value = fields
    message.value = { kind: 'error', text: describeError(err, 'Saving failed.') }
  } finally {
    saving.value = false
  }
}

function revert(): void {
  if (!resource.value) return
  details.value = toDetails(resource.value)
  submitAttempted.value = false
  message.value = null
}

function onKeydown(e: KeyboardEvent): void {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
    e.preventDefault()
    void save()
  }
}

/* ---------------- Delete ---------------- */

const deleting = ref(false)
const confirmText = ref('')
const deleteArmed = computed(() => confirmText.value.trim() === slug.value)

async function remove(): Promise<void> {
  if (!deleteArmed.value || deleting.value) return
  deleting.value = true
  try {
    await $fetch(`/api/admin/resources/${slug.value}`, { method: 'DELETE' })
    saved.value = JSON.stringify(details.value)
    await router.push('/admin')
  } catch (err) {
    message.value = { kind: 'error', text: describeError(err, 'Deleting failed.') }
  } finally {
    deleting.value = false
  }
}

/* ---------------- Thumbnails ---------------- */

const thumbnailBusy = ref(false)
async function ensureThumbnail(): Promise<void> {
  const r = resource.value
  if (!import.meta.client || !r || !canEdit.value || r.hasThumbnail || !r.thumbnailSource || thumbnailBusy.value) return
  thumbnailBusy.value = true
  try {
    if (await generateThumbnail(r.slug, r.thumbnailSource)) await refresh()
  } finally {
    thumbnailBusy.value = false
  }
}
watch(() => [resource.value?.hasThumbnail, resource.value?.thumbnailSource?.url], () => { void ensureThumbnail() })

/* ---------------- Leaving ---------------- */

function onBeforeUnload(e: BeforeUnloadEvent): void {
  if (isDirty.value) e.preventDefault()
}
onBeforeRouteLeave(() => !isDirty.value || window.confirm('You have unsaved changes. Leave without saving?'))

onMounted(() => {
  window.addEventListener('beforeunload', onBeforeUnload)
  window.addEventListener('keydown', onKeydown)
  void ensureThumbnail()
})
onBeforeUnmount(() => {
  window.removeEventListener('beforeunload', onBeforeUnload)
  window.removeEventListener('keydown', onKeydown)
})
</script>

<template>
  <div class="edit">
    <p v-if="pending && !resource" class="state">Loading…</p>
    <div v-else-if="error || !resource" class="state state--error">
      <p>{{ loadError }}</p>
      <PillButton to="/admin" size="sm">Back to dashboard</PillButton>
    </div>

    <template v-else-if="details">
      <nav class="crumbs" aria-label="Breadcrumb">
        <NuxtLink to="/admin">Dashboard</NuxtLink>
        <span aria-hidden="true">/</span>
        <span>{{ resource.slug }}</span>
      </nav>

      <header class="head">
        <h1 class="display display--section">{{ resource.title }}</h1>
        <p class="head__meta">
          <CategoryIcon :category="resource.category" :size="14" />
          <span>{{ CATEGORY_DEFS[resource.category].label }}</span>
          <span>{{ VISIBILITY_LABELS[resource.visibility] }}</span>
          <span>{{ STATUS_LABELS[resource.status] }}</span>
          <span>{{ formatBytes(resource.size) }}</span>
          <span>{{ resource.downloads }} {{ resource.downloads === 1 ? 'download' : 'downloads' }}</span>
        </p>
        <p class="head__meta head__meta--dim">
          Uploaded by {{ resource.ownerDisplayName }} on {{ formatDate(resource.uploadedAt) }}<template v-if="resource.updatedAt !== resource.uploadedAt">, last changed {{ formatDate(resource.updatedAt) }}</template>
        </p>
        <div class="head__actions">
          <PillButton :to="`/resource/${resource.slug}`" size="sm">View page</PillButton>
          <PillButton :href="`/d/${resource.slug}`" size="sm" download>Download</PillButton>
        </div>
      </header>

      <p v-if="!canEdit" class="notice">You can view this resource but only its owner and admins can change it.</p>

      <section class="section" aria-labelledby="media-title">
        <h2 id="media-title" class="section__title">Files and cover</h2>
        <ResourceMediaPanel
          :slug="resource.slug"
          :category="resource.category"
          :files="resource.files"
          :cover-url="resource.coverUrl"
          :can-edit="canEdit"
          @changed="refresh()"
        />
      </section>

      <form class="section" aria-labelledby="details-title" novalidate @submit.prevent="save">
        <h2 id="details-title" class="section__title">Details</h2>
        <ResourceDetailsForm
          v-model="details"
          :category="resource.category"
          :errors="errors"
          :show-all-errors="submitAttempted"
          :disabled="!canEdit || saving"
        />

        <div v-if="canEdit" class="bar">
          <p v-if="message" class="bar__msg" :class="`bar__msg--${message.kind}`" role="status">{{ message.text }}</p>
          <p v-else-if="isDirty" class="bar__msg bar__msg--dirty">Unsaved changes (Ctrl+S saves)</p>
          <p v-else class="bar__msg">All changes saved.</p>
          <div class="bar__actions">
            <PillButton v-if="isDirty" size="sm" :disabled="saving" @click="revert">Discard</PillButton>
            <PillButton variant="filled" type="submit" :disabled="saving || !isDirty">{{ saving ? 'Saving…' : 'Save changes' }}</PillButton>
          </div>
        </div>
      </form>

      <section v-if="canEdit" class="section danger" aria-labelledby="danger-title">
        <h2 id="danger-title" class="section__title">Delete</h2>
        <p class="danger__text">
          Removes the page, every file and the cover permanently. Direct links embedded on other sites stop working.
          Type <code>{{ resource.slug }}</code> to confirm.
        </p>
        <div class="danger__row">
          <input v-model="confirmText" class="danger__input" type="text" :placeholder="resource.slug" autocomplete="off" spellcheck="false" aria-label="Type the slug to confirm deletion">
          <button type="button" class="danger__btn" :disabled="!deleteArmed || deleting" @click="remove">
            {{ deleting ? 'Deleting…' : 'Delete resource' }}
          </button>
        </div>
      </section>
    </template>
  </div>
</template>

<style lang="scss" scoped>
.edit {
  max-width: 64rem;
  margin: 0 auto;
}

.state {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 1rem;
  padding: 4rem 0;
  color: var(--fg-muted);

  &--error p { color: var(--danger); }
}

.crumbs {
  display: flex;
  gap: 0.5rem;
  margin-bottom: 1.5rem;
  font-size: 0.7rem;
  color: var(--fg-dim);

  a { color: var(--fg-muted); }
  a:hover { color: var(--fg); }
  span:last-child { font-family: var(--font-mono); }
}

.head {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  margin-bottom: 2.5rem;

  &__meta {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.4rem 1rem;
    font-size: 0.74rem;
    color: var(--fg-muted);

    &--dim { color: var(--fg-dim); font-size: 0.68rem; }
  }

  &__actions { display: flex; flex-wrap: wrap; gap: 0.5rem; margin-top: 0.5rem; }
}

.notice {
  margin-bottom: 2rem;
  padding: 0.85rem 1rem;
  font-size: 0.75rem;
  color: var(--fg-muted);
  border: 1px solid var(--line);
  border-radius: var(--radius);
}

.section {
  padding: 2rem 0;
  border-top: 1px solid var(--line);

  &__title {
    margin-bottom: 1.5rem;
    font-size: 1.15rem;
    font-weight: 700;
    letter-spacing: -0.02em;
  }
}

.bar {
  position: sticky;
  bottom: 0;
  z-index: 10;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  margin: 2rem calc(var(--gutter) * -1) 0;
  padding: 0.9rem var(--gutter);
  background: rgba(10, 10, 11, 0.92);
  border-top: 1px solid var(--line);
  backdrop-filter: blur(12px);

  &__msg {
    font-size: 0.72rem;
    color: var(--fg-dim);

    &--ok { color: var(--success); }
    &--error { color: var(--danger); }
    &--dirty { color: var(--warning); }
  }

  &__actions { display: flex; gap: 0.5rem; margin-left: auto; }
}

.danger {
  &__text {
    max-width: 60ch;
    margin-bottom: 1rem;
    font-size: 0.75rem;
    line-height: 1.7;
    color: var(--fg-muted);

    code { font-family: var(--font-mono); color: var(--fg); }
  }

  &__row { display: flex; flex-wrap: wrap; gap: 0.5rem; }

  &__input {
    flex: 1 1 16rem;
    padding: 0.7rem 0.9rem;
    font-family: var(--font-mono);
    font-size: 0.75rem;
    background: var(--surface);
    border: 1px solid var(--line-strong);
    border-radius: var(--radius);

    &:focus { outline: none; border-color: var(--danger); }
  }

  &__btn {
    padding: 0.7rem 1.3rem;
    font-family: inherit;
    font-size: 0.62rem;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--danger);
    background: transparent;
    border: 1px solid rgba(248, 113, 113, 0.5);
    border-radius: 999px;
    cursor: pointer;

    &:hover:not(:disabled) { background: rgba(248, 113, 113, 0.08); }
    &:disabled { opacity: 0.4; cursor: default; }
  }
}
</style>
