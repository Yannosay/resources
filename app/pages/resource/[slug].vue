<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { CATEGORY_DEFS } from '~~/shared/resource'
import type { PublicResourceDetail } from '~~/shared/resource'
import ResourceViewer from '~/components/viewer/ResourceViewer.vue'
import CategoryIcon from '~/components/ui/CategoryIcon.vue'
import ResourceCard from '~/components/ui/ResourceCard.vue'
import type { PublicResourceSummary } from '~~/shared/resource'
import { STATUS_LABELS, VISIBILITY_LABELS, formatBytes, formatCount, formatDate } from '~/utils/format'

const route = useRoute()
const config = useRuntimeConfig()
const slug = computed(() => String(route.params.slug ?? ''))

const { data: resource, error } = await useFetch<PublicResourceDetail>(() => `/api/public/resources/${slug.value}`, {
  key: () => `resource-${slug.value}`
})

if (error.value || !resource.value) {
  throw createError({ statusCode: 404, statusMessage: 'Resource not found', fatal: true })
}

const r = computed(() => resource.value!)
const selected = ref(r.value.files[0]?.index ?? 0)
watch(slug, () => { selected.value = r.value.files[0]?.index ?? 0 })

const currentFile = computed(() => r.value.files.find(f => f.index === selected.value) ?? r.value.files[0])
const categoryDef = computed(() => CATEGORY_DEFS[r.value.category])
const siteUrl = String(config.public.siteUrl).replace(/\/+$/, '')

/** Absolute, stable URL of the file being viewed. This is the link to embed elsewhere. */
const directUrl = computed(() => (currentFile.value ? `${siteUrl}${currentFile.value.url}` : ''))
const showDirectUrl = computed(() => r.value.viewer.canDownload && r.value.visibility !== 'closed' && r.value.status === 'published')
const isMultiFile = computed(() => r.value.files.length > 1)

const metadataEntries = computed(() => {
  const labels = new Map(categoryDef.value.fields.map(f => [f.key, f.label]))
  const options = new Map(categoryDef.value.fields.flatMap(f => (f.options ?? []).map(o => [`${f.key}:${o.value}`, o.label])))
  return Object.entries(r.value.metadata ?? {})
    .filter(([key, v]) => key !== 'altText' && key !== 'sampleText' && v != null && String(v).length > 0)
    .map(([key, v]) => ({ key, label: labels.get(key) ?? key, value: options.get(`${key}:${v}`) ?? String(v) }))
})

const copied = ref<'url' | 'html' | null>(null)
async function copy(kind: 'url' | 'html'): Promise<void> {
  const file = currentFile.value
  if (!file) return
  let text = directUrl.value
  if (kind === 'html') {
    if (file.kind === 'image') text = `<img src="${directUrl.value}" alt="${r.value.title.replace(/"/g, '&quot;')}">`
    else if (file.kind === 'audio') text = `<audio src="${directUrl.value}" controls></audio>`
    else if (file.kind === 'video') text = `<video src="${directUrl.value}" controls playsinline></video>`
    else text = `<a href="${directUrl.value}">${file.name}</a>`
  }
  try {
    await navigator.clipboard.writeText(text)
    copied.value = kind
    setTimeout(() => { copied.value = null }, 1800)
  } catch {
    copied.value = null
  }
}

// useFetch unwraps refs and computeds in `query`, not plain functions.
const relatedCategory = computed(() => r.value.category)
const { data: relatedData } = useFetch<{ resources: PublicResourceSummary[] }>('/api/public/resources', {
  key: () => `related-${relatedCategory.value}`,
  query: { category: relatedCategory, limit: 5 },
  lazy: true,
  default: () => ({ resources: [] })
})
const related = computed(() => (relatedData.value?.resources ?? []).filter(x => x.slug !== r.value.slug).slice(0, 4))

const avatarFailed = ref(false)
const ownerInitial = computed(() => (r.value.ownerDisplayName || r.value.ownerUsername || '?').charAt(0).toUpperCase())

useHead(() => ({ title: r.value.title }))
useSeoMeta({
  description: () => r.value.description.slice(0, 160) || `${categoryDef.value.label} resource from Yannosay Productions.`,
  ogTitle: () => r.value.title,
  ogDescription: () => r.value.description.slice(0, 160),
  ogImage: () => (r.value.visibility === 'general' && r.value.thumbnailUrl ? `${siteUrl}${r.value.thumbnailUrl}` : undefined),
  robots: () => (r.value.visibility === 'general' && r.value.status === 'published' ? 'index, follow' : 'noindex, nofollow')
})
useHead({ link: [{ rel: 'canonical', href: `${siteUrl}/resource/${slug.value}` }] })
</script>

<template>
  <div class="page">
    <nav class="crumbs" aria-label="Breadcrumb">
      <NuxtLink to="/browse">Browse</NuxtLink>
      <span aria-hidden="true">/</span>
      <NuxtLink :to="`/browse/${r.category}`">{{ categoryDef.label }}</NuxtLink>
    </nav>

    <header class="head">
      <div class="head__icon" aria-hidden="true">
        <CategoryIcon :category="r.category" :size="22" />
      </div>
      <div class="head__text">
        <h1 class="head__title">{{ r.title }}</h1>
        <div class="head__badges">
          <span class="badge" :class="`badge--${r.visibility}`">{{ VISIBILITY_LABELS[r.visibility] }}</span>
          <span v-if="r.status !== 'published'" class="badge badge--status">{{ STATUS_LABELS[r.status] }}</span>
          <span class="head__facts">
            {{ formatBytes(r.size) }}
            <template v-if="isMultiFile"> · {{ r.fileCount }} files</template>
            · {{ formatCount(r.downloads) }} {{ r.downloads === 1 ? 'download' : 'downloads' }}
          </span>
        </div>
      </div>
    </header>

    <div v-if="r.visibility === 'intern'" class="callout callout--intern" role="note">
      <strong>Internal resource.</strong> This page is only visible to team members. The file itself is public at its
      direct URL so company sites can embed it, so don't put confidential material here.
    </div>
    <div v-else-if="r.visibility === 'closed'" class="callout callout--closed" role="note">
      <strong>Closed resource.</strong> Only the owner and admins can see this page and its files.
    </div>

    <ResourceViewer v-model:selected="selected" :resource="r" class="viewer" />

    <div class="layout">
      <main class="main">
        <section v-if="r.description" class="section">
          <h2 class="section__title">About</h2>
          <p class="description">{{ r.description }}</p>
        </section>

        <section v-if="metadataEntries.length || r.attribution" class="section">
          <h2 class="section__title">Details</h2>
          <dl class="facts">
            <div v-for="entry in metadataEntries" :key="entry.key" class="facts__row">
              <dt>{{ entry.label }}</dt>
              <dd>{{ entry.value }}</dd>
            </div>
            <div v-if="r.attribution" class="facts__row">
              <dt>Attribution</dt>
              <dd class="facts__pre">{{ r.attribution }}</dd>
            </div>
          </dl>
        </section>

        <section v-if="r.tags.length" class="section">
          <h2 class="section__title">Tags</h2>
          <ul class="tags">
            <li v-for="tag in r.tags" :key="tag" class="tag">{{ tag }}</li>
          </ul>
        </section>
      </main>

      <aside class="side">
        <div class="panel">
          <a v-if="r.viewer.canDownload" :href="r.downloadUrl" class="btn btn--primary" download>
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M12 3v12" /><path d="m7 10 5 5 5-5" /><path d="M5 21h14" />
            </svg>
            {{ isMultiFile ? `Download all (.zip)` : 'Download' }}
          </a>
          <a v-if="r.viewer.canDownload && isMultiFile && currentFile" :href="currentFile.downloadUrl" class="btn btn--ghost" download>
            Download {{ currentFile.name }}
          </a>
          <NuxtLink v-if="r.viewer.canEdit" :to="`/admin/resource/${r.slug}`" class="btn btn--ghost">Edit resource</NuxtLink>

          <dl class="facts facts--compact">
            <div class="facts__row"><dt>License</dt><dd>{{ r.license }}</dd></div>
            <div class="facts__row"><dt>Category</dt><dd>{{ categoryDef.label }}</dd></div>
            <div v-if="r.publishedAt" class="facts__row"><dt>Published</dt><dd>{{ formatDate(r.publishedAt) }}</dd></div>
            <div v-if="r.updatedAt !== r.uploadedAt" class="facts__row"><dt>Updated</dt><dd>{{ formatDate(r.updatedAt) }}</dd></div>
          </dl>
        </div>

        <div v-if="showDirectUrl && currentFile" class="panel">
          <h2 class="panel__title">Direct URL</h2>
          <p class="panel__hint">Stable link to <span class="mono">{{ currentFile.name }}</span>. Use it to embed or fetch the file from other sites.</p>
          <label class="url">
            <span class="visually-hidden">Direct URL</span>
            <input :value="directUrl" readonly @focus="($event.target as HTMLInputElement).select()">
          </label>
          <div class="panel__row">
            <button type="button" class="btn btn--ghost btn--sm" @click="copy('url')">{{ copied === 'url' ? 'Copied' : 'Copy URL' }}</button>
            <button type="button" class="btn btn--ghost btn--sm" @click="copy('html')">{{ copied === 'html' ? 'Copied' : 'Copy HTML' }}</button>
            <a :href="currentFile.url" target="_blank" rel="noopener" class="btn btn--ghost btn--sm">Open</a>
          </div>
        </div>

        <NuxtLink v-if="r.ownerUsername" :to="`/u/${r.ownerUsername}`" class="panel owner">
          <span class="owner__avatar">
            <img
              v-if="r.ownerHasAvatar && !avatarFailed"
              :src="`/api/public/users/${r.ownerUsername}/avatar`"
              alt=""
              @error="avatarFailed = true"
            >
            <span v-else>{{ ownerInitial }}</span>
          </span>
          <span class="owner__text">
            <span class="owner__label">Published by</span>
            <span class="owner__name">{{ r.ownerDisplayName }}</span>
            <span class="owner__handle">@{{ r.ownerUsername }}</span>
          </span>
        </NuxtLink>
      </aside>
    </div>

    <section v-if="related.length" class="related" aria-labelledby="related-title">
      <div class="related__head">
        <h2 id="related-title" class="section__title">More {{ categoryDef.label.toLowerCase() }}</h2>
        <NuxtLink :to="`/browse/${r.category}`" class="related__all">View all &rarr;</NuxtLink>
      </div>
      <div class="related__grid">
        <ResourceCard v-for="item in related" :key="item.slug" :resource="item" />
      </div>
    </section>
  </div>
</template>

<style scoped lang="scss">
.page {
  max-width: 78rem;
  margin: 0 auto;
  padding: 2rem 1.5rem 6rem;

  @media (min-width: 768px) { padding: 2.5rem 2rem 6rem; }
}

.crumbs {
  display: flex;
  gap: 0.5rem;
  font-size: 0.72rem;
  color: var(--fg-dim);
  margin-bottom: 1.25rem;

  a { color: var(--fg-muted); transition: color 0.15s; }
  a:hover { color: var(--fg); }
}

.head {
  display: flex;
  align-items: flex-start;
  gap: 1rem;
  margin-bottom: 1.5rem;
}

.head__icon {
  flex-shrink: 0;
  width: 2.75rem;
  height: 2.75rem;
  display: grid;
  place-items: center;
  background: var(--bg-elevated);
  border: 1px solid var(--line);
  border-radius: var(--radius);
}

.head__text { min-width: 0; }

.head__title {
  font-size: clamp(1.4rem, 3.2vw, 2.1rem);
  overflow-wrap: anywhere;
}

.head__badges {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
  margin-top: 0.6rem;
}

.head__facts {
  font-size: 0.72rem;
  color: var(--fg-muted);
}

.badge {
  padding: 0.15rem 0.55rem;
  font-size: 0.62rem;
  font-weight: 500;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  border: 1px solid currentColor;
  border-radius: 999px;

  &--general { color: var(--success); }
  &--intern { color: var(--warning); }
  &--closed { color: var(--danger); }
  &--status { color: var(--fg-muted); }
}

.callout {
  margin-bottom: 1.25rem;
  padding: 0.85rem 1rem;
  font-size: 0.78rem;
  line-height: 1.6;
  border-radius: var(--radius);
  border: 1px solid;

  strong { font-weight: 600; }

  &--intern {
    color: #fde68a;
    background: rgba(251, 191, 36, 0.06);
    border-color: rgba(251, 191, 36, 0.25);
  }

  &--closed {
    color: #fecaca;
    background: rgba(248, 113, 113, 0.06);
    border-color: rgba(248, 113, 113, 0.25);
  }
}

.viewer { margin-bottom: 2.5rem; }

.layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 20rem;
  gap: 2.5rem;
  align-items: start;

  @media (max-width: 960px) {
    grid-template-columns: 1fr;
  }
}

.main {
  display: flex;
  flex-direction: column;
  gap: 2.25rem;
  min-width: 0;

  @media (max-width: 960px) { order: 2; }
}

.section__title,
.panel__title {
  margin-bottom: 0.85rem;
  font-size: 0.68rem;
  font-weight: 500;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--fg-dim);
}

.description {
  max-width: 68ch;
  white-space: pre-line;
  font-size: 0.88rem;
  line-height: 1.8;
  color: rgba(245, 245, 246, 0.78);
}

.facts {
  display: grid;
}

.facts__row {
  display: grid;
  grid-template-columns: 11rem 1fr;
  gap: 1rem;
  padding: 0.7rem 0;
  border-bottom: 1px solid var(--line);
  font-size: 0.8rem;

  &:first-child { border-top: 1px solid var(--line); }

  dt { color: var(--fg-muted); }
  dd { overflow-wrap: anywhere; }

  @media (max-width: 520px) { grid-template-columns: 1fr; gap: 0.2rem; }
}

.facts__pre { white-space: pre-line; }

.facts--compact {
  margin-top: 0.75rem;

  .facts__row {
    grid-template-columns: 6rem 1fr;
    padding: 0.55rem 0;
    font-size: 0.74rem;

    &:first-child { border-top: 0; }
    &:last-child { border-bottom: 0; }
  }
}

.tags {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
  list-style: none;
}

.tag {
  padding: 0.25rem 0.7rem;
  font-size: 0.7rem;
  color: var(--fg-muted);
  border: 1px solid var(--line-strong);
  border-radius: 999px;
}

.side {
  display: flex;
  flex-direction: column;
  gap: 1rem;

  @media (min-width: 961px) {
    position: sticky;
    top: 4.5rem;
  }
}

.panel {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  padding: 1.1rem;
  background: var(--bg-elevated);
  border: 1px solid var(--line);
  border-radius: var(--radius-lg);
}

.panel__title { margin-bottom: 0; }

.panel__hint {
  font-size: 0.72rem;
  line-height: 1.55;
  color: var(--fg-muted);
}

.panel__row {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
}

.mono { font-family: var(--font-mono); color: var(--fg); overflow-wrap: anywhere; }

.url input {
  width: 100%;
  padding: 0.5rem 0.65rem;
  font-family: var(--font-mono);
  font-size: 0.68rem;
  color: var(--fg);
  background: var(--bg);
  border: 1px solid var(--line-strong);
  border-radius: var(--radius-sm);
}

.btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  padding: 0.7rem 1rem;
  font-size: 0.78rem;
  font-weight: 500;
  border: 1px solid transparent;
  border-radius: var(--radius-sm);
  cursor: pointer;
  transition: background-color 0.15s, border-color 0.15s, color 0.15s;
  overflow-wrap: anywhere;
  text-align: center;

  &--primary {
    color: var(--bg);
    background: var(--fg);

    &:hover { background: rgba(245, 245, 246, 0.85); }
  }

  &--ghost {
    color: var(--fg);
    background: transparent;
    border-color: var(--line-strong);

    &:hover { background: var(--bg-hover); border-color: rgba(245, 245, 246, 0.3); }
  }

  &--sm {
    padding: 0.4rem 0.7rem;
    font-size: 0.7rem;
  }
}

.related {
  margin-top: 4rem;
  padding-top: 2.5rem;
  border-top: 1px solid var(--line);
}

.related__head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  margin-bottom: 0.5rem;
}

.related__all {
  font-size: 0.75rem;
  color: var(--fg-muted);

  &:hover { color: var(--fg); }
}

.related__grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 15rem), 1fr));
  gap: 1.25rem;
}

.owner {
  flex-direction: row;
  align-items: center;
  gap: 0.85rem;
  transition: border-color 0.15s;

  &:hover { border-color: var(--line-strong); }
}

.owner__avatar {
  flex-shrink: 0;
  display: grid;
  place-items: center;
  width: 2.5rem;
  height: 2.5rem;
  overflow: hidden;
  font-weight: 500;
  background: var(--bg-hover);
  border-radius: 50%;

  img { width: 100%; height: 100%; object-fit: cover; }
}

.owner__text { display: flex; flex-direction: column; min-width: 0; }
.owner__label { font-size: 0.62rem; letter-spacing: 0.08em; text-transform: uppercase; color: var(--fg-dim); }
.owner__name { font-size: 0.82rem; }
.owner__handle { font-family: var(--font-mono); font-size: 0.68rem; color: var(--fg-muted); }
</style>
