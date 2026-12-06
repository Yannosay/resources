<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { CATEGORY_DEFS } from '~~/shared/resource'
import type { PublicResourceDetail } from '~~/shared/resource'
import ResourceViewer from '~/components/viewer/ResourceViewer.vue'
import CategoryIcon from '~/components/ui/CategoryIcon.vue'
import ResourceCard from '~/components/ui/ResourceCard.vue'
import PillButton from '~/components/ui/PillButton.vue'
import type { PublicResourceSummary } from '~~/shared/resource'
import { STATUS_LABELS, VISIBILITY_LABELS, formatBytes, formatDate } from '~/utils/format'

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
  <div class="container page">
    <nav class="crumbs" aria-label="Breadcrumb">
      <NuxtLink to="/browse">Library</NuxtLink>
      <span aria-hidden="true">/</span>
      <NuxtLink :to="`/browse/${r.category}`">{{ categoryDef.label }}</NuxtLink>
    </nav>

    <header class="head">
      <h1 class="head__title">{{ r.title }}</h1>
      <p class="head__meta">
        <CategoryIcon :category="r.category" :size="14" />
        <span>{{ categoryDef.label }}</span>
        <span v-if="r.visibility !== 'general'">· {{ VISIBILITY_LABELS[r.visibility] }}</span>
        <span v-if="r.status !== 'published'">· {{ STATUS_LABELS[r.status] }}</span>
        <span>· {{ formatBytes(r.size) }}</span>
        <span v-if="isMultiFile">· {{ r.fileCount }} files</span>
        <span>· {{ r.downloads }} {{ r.downloads === 1 ? 'download' : 'downloads' }}</span>
      </p>
    </header>

    <p v-if="r.visibility === 'intern'" class="note" role="note">
      This page is visible to the team only. The file itself is public at its direct link so company sites can embed it,
      so nothing confidential belongs here.
    </p>
    <p v-else-if="r.visibility === 'closed'" class="note" role="note">
      Closed: only the owner and admins can see this page and its files.
    </p>

    <ResourceViewer v-model:selected="selected" :resource="r" class="viewer" />

    <div class="layout">
      <div class="main">
        <section v-if="r.description" class="block">
          <h2 class="block__title">About</h2>
          <p class="description">{{ r.description }}</p>
        </section>

        <section class="block">
          <h2 class="block__title">Details</h2>
          <dl class="facts">
            <div class="facts__row"><dt>License</dt><dd><NuxtLink to="/legal/license" class="facts__link">{{ r.license }}</NuxtLink></dd></div>
            <div v-if="r.attribution" class="facts__row"><dt>Attribution</dt><dd class="facts__pre">{{ r.attribution }}</dd></div>
            <div v-for="entry in metadataEntries" :key="entry.key" class="facts__row"><dt>{{ entry.label }}</dt><dd>{{ entry.value }}</dd></div>
            <div v-if="r.publishedAt" class="facts__row"><dt>Published</dt><dd>{{ formatDate(r.publishedAt) }}</dd></div>
            <div v-if="r.updatedAt !== r.uploadedAt" class="facts__row"><dt>Updated</dt><dd>{{ formatDate(r.updatedAt) }}</dd></div>
            <div v-if="r.ownerUsername" class="facts__row">
              <dt>Published by</dt>
              <dd>
                <NuxtLink :to="`/u/${r.ownerUsername}`" class="owner">
                  <span class="owner__avatar">
                    <img v-if="r.ownerHasAvatar && !avatarFailed" :src="`/api/public/users/${r.ownerUsername}/avatar`" alt="" @error="avatarFailed = true">
                    <span v-else aria-hidden="true">{{ ownerInitial }}</span>
                  </span>
                  {{ r.ownerDisplayName }}
                </NuxtLink>
              </dd>
            </div>
          </dl>
        </section>

        <section v-if="r.tags.length" class="block">
          <h2 class="block__title">Tags</h2>
          <ul class="tags" role="list">
            <li v-for="tag in r.tags" :key="tag"><NuxtLink :to="{ path: '/browse', query: { q: tag } }" class="tag">{{ tag }}</NuxtLink></li>
          </ul>
        </section>
      </div>

      <aside class="side">
        <div class="panel">
          <PillButton v-if="r.viewer.canDownload" variant="filled" :href="r.downloadUrl" download class="panel__wide">
            {{ isMultiFile ? 'Download all as ZIP' : 'Download' }}
          </PillButton>
          <PillButton v-if="r.viewer.canDownload && isMultiFile && currentFile" :href="currentFile.downloadUrl" download class="panel__wide">
            Download this file
          </PillButton>
          <PillButton v-if="r.viewer.canEdit" :to="`/admin/resource/${r.slug}`" class="panel__wide">Edit</PillButton>
        </div>

        <div v-if="showDirectUrl && currentFile" class="panel">
          <h2 class="panel__title">Direct link</h2>
          <p class="panel__hint">Stable address of <span class="mono">{{ currentFile.name }}</span> for embedding or fetching from other sites.</p>
          <label class="url">
            <span class="visually-hidden">Direct link</span>
            <input :value="directUrl" readonly @focus="($event.target as HTMLInputElement).select()">
          </label>
          <div class="panel__row">
            <PillButton size="sm" @click="copy('url')">{{ copied === 'url' ? 'Copied' : 'Copy link' }}</PillButton>
            <PillButton size="sm" @click="copy('html')">{{ copied === 'html' ? 'Copied' : 'Copy HTML' }}</PillButton>
            <PillButton size="sm" :href="currentFile.url">Open</PillButton>
          </div>
        </div>
      </aside>
    </div>

    <section v-if="related.length" class="related" aria-labelledby="related-title">
      <header class="related__head">
        <h2 id="related-title" class="display display--section">More {{ categoryDef.label.toLowerCase() }}<em>.</em></h2>
        <NuxtLink :to="`/browse/${r.category}`" class="related__all">View all &rarr;</NuxtLink>
      </header>
      <div class="related__grid">
        <ResourceCard v-for="item in related" :key="item.slug" :resource="item" />
      </div>
    </section>
  </div>
</template>

<style scoped lang="scss">
.page {
  padding-top: clamp(2.5rem, 6vw, 4rem);
  padding-bottom: 6rem;
}

.crumbs {
  display: flex;
  gap: 0.5rem;
  margin-bottom: 2rem;
  font-size: 0.7rem;
  color: var(--fg-dim);

  a { color: var(--fg-muted); transition: color 0.2s; }
  a:hover { color: var(--fg); }
}

.head {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  margin-bottom: 2rem;

  &__title {
    max-width: 22ch;
    font-size: clamp(2rem, 5vw, 3.6rem);
    font-weight: 900;
    letter-spacing: -0.04em;
    line-height: 1;
    overflow-wrap: anywhere;
  }

  &__meta {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.35rem;
    font-size: 0.74rem;
    color: var(--fg-muted);
  }
}

.note {
  max-width: 70ch;
  margin-bottom: 1.5rem;
  padding: 0.9rem 1.1rem;
  font-size: 0.74rem;
  line-height: 1.7;
  color: var(--fg-muted);
  border: 1px solid var(--line-strong);
  border-radius: var(--radius);
}

.viewer { margin-bottom: 3rem; }

.layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 20rem;
  gap: 3rem;
  align-items: start;

  @media (max-width: 960px) { grid-template-columns: 1fr; }
}

.main {
  display: flex;
  flex-direction: column;
  gap: 2.5rem;
  min-width: 0;

  @media (max-width: 960px) { order: 2; }
}

.block__title {
  margin-bottom: 1rem;
  font-size: 1.05rem;
  font-weight: 700;
  letter-spacing: -0.02em;
}

.description {
  max-width: 68ch;
  font-size: 0.86rem;
  font-weight: 300;
  line-height: 1.85;
  white-space: pre-line;
  color: rgba(245, 245, 246, 0.82);
}

.facts {
  border-top: 1px solid var(--line);

  &__row {
    display: grid;
    grid-template-columns: 10rem minmax(0, 1fr);
    gap: 1.5rem;
    padding: 0.9rem 0;
    font-size: 0.78rem;
    border-bottom: 1px solid var(--line);

    dt { color: var(--fg-muted); font-weight: 300; }
    dd { overflow-wrap: anywhere; }

    @media (max-width: 520px) { grid-template-columns: 1fr; gap: 0.25rem; }
  }

  &__pre { white-space: pre-line; }

  &__link {
    text-decoration: underline;
    text-decoration-color: var(--line-strong);
    text-underline-offset: 3px;

    &:hover { text-decoration-color: var(--fg); }
  }
}

.owner {
  display: inline-flex;
  align-items: center;
  gap: 0.6rem;

  &:hover { text-decoration: underline; text-underline-offset: 3px; }

  &__avatar {
    display: grid;
    place-items: center;
    width: 1.6rem;
    height: 1.6rem;
    overflow: hidden;
    font-size: 0.62rem;
    background: var(--surface-2);
    border-radius: 50%;

    img { width: 100%; height: 100%; object-fit: cover; }
  }
}

.tags {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
  list-style: none;
}

.tag {
  display: inline-block;
  padding: 0.35rem 0.85rem;
  font-size: 0.7rem;
  color: var(--fg-muted);
  border: 1px solid var(--line-strong);
  border-radius: 999px;
  transition: color 0.2s, border-color 0.2s;

  &:hover { color: var(--fg); border-color: var(--fg); }
}

.side {
  display: flex;
  flex-direction: column;
  gap: 1rem;

  @media (min-width: 961px) {
    position: sticky;
    top: calc(var(--header-h) + 1.5rem);
  }
}

.panel {
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
  padding: 1.25rem;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: var(--radius-lg);

  &__wide { width: 100%; }

  &__title {
    font-size: 0.9rem;
    font-weight: 700;
    letter-spacing: -0.02em;
  }

  &__hint {
    font-size: 0.7rem;
    line-height: 1.6;
    color: var(--fg-muted);
  }

  &__row {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
  }
}

.mono {
  font-family: var(--font-mono);
  color: var(--fg);
  overflow-wrap: anywhere;
}

.url input {
  width: 100%;
  padding: 0.6rem 0.75rem;
  font-family: var(--font-mono);
  font-size: 0.66rem;
  color: var(--fg);
  background: var(--bg);
  border: 1px solid var(--line-strong);
  border-radius: var(--radius-sm);

  &:focus { outline: none; border-color: var(--fg); }
}

.related {
  margin-top: 5rem;
  padding-top: 3rem;
  border-top: 1px solid var(--line);

  &__head {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    justify-content: space-between;
    gap: 1rem;
    margin-bottom: 2rem;
  }

  &__all {
    font-size: 0.72rem;
    color: var(--fg-muted);

    &:hover { color: var(--fg); }
  }

  &__grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 16rem), 1fr));
    gap: 1.25rem;
  }
}
</style>
