<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import type { PublicResourceFile } from '~~/shared/resource'
import { formatBytes } from '~/utils/format'
import { highlight, loadMarkdown } from '~/utils/highlight'

const props = defineProps<{
  slug: string
  file: PublicResourceFile
}>()

interface TextPayload {
  path: string
  language: string
  text: string
  truncated: boolean
  size: number
}

const state = ref<'loading' | 'ready' | 'error'>('loading')
const errorMessage = ref('')
const payload = ref<TextPayload | null>(null)
const html = ref('')
const markdownHtml = ref('')
const wrap = ref(false)
const copied = ref(false)
const isMarkdown = computed(() => props.file.kind === 'markdown')
const mode = ref<'rendered' | 'source'>('rendered')

const lineCount = computed(() => {
  const text = payload.value?.text ?? ''
  if (!text) return 0
  return text.split('\n').length - (text.endsWith('\n') ? 1 : 0)
})

async function load(): Promise<void> {
  state.value = 'loading'
  html.value = ''
  markdownHtml.value = ''
  try {
    const data = await $fetch<TextPayload>(`/api/public/resources/${props.slug}/text`, { query: { file: props.file.index } })
    payload.value = data
    const tasks: Promise<void>[] = [highlight(data.text, data.language).then((h) => { html.value = h })]
    if (isMarkdown.value) {
      tasks.push(loadMarkdown().then((render) => { markdownHtml.value = render(data.text) }))
    }
    await Promise.all(tasks)
    state.value = 'ready'
  } catch (err) {
    const status = (err as { statusCode?: number }).statusCode
    errorMessage.value = status === 415 ? 'This file is binary and cannot be shown as text.' : 'The file could not be loaded.'
    state.value = 'error'
  }
}

async function copy(): Promise<void> {
  if (!payload.value) return
  try {
    await navigator.clipboard.writeText(payload.value.text)
    copied.value = true
    setTimeout(() => { copied.value = false }, 1600)
  } catch {
    copied.value = false
  }
}

watch(() => props.file.url, load)
onMounted(load)
</script>

<template>
  <div class="text-viewer">
    <div class="toolbar">
      <span class="toolbar__path truncate">{{ file.path }}</span>
      <div class="toolbar__actions">
        <span v-if="payload" class="toolbar__meta">{{ lineCount.toLocaleString('en') }} lines, {{ formatBytes(payload.size) }}</span>
        <div v-if="isMarkdown" class="segmented" role="group" aria-label="Display mode">
          <button type="button" :class="{ active: mode === 'rendered' }" :aria-pressed="mode === 'rendered'" @click="mode = 'rendered'">Preview</button>
          <button type="button" :class="{ active: mode === 'source' }" :aria-pressed="mode === 'source'" @click="mode = 'source'">Source</button>
        </div>
        <button v-if="!isMarkdown || mode === 'source'" type="button" class="tool" :aria-pressed="wrap" @click="wrap = !wrap">Wrap</button>
        <button type="button" class="tool" :disabled="!payload" @click="copy">{{ copied ? 'Copied' : 'Copy' }}</button>
      </div>
    </div>

    <div v-if="state === 'loading'" class="status">Loading…</div>
    <div v-else-if="state === 'error'" class="status status--error">{{ errorMessage }}</div>

    <template v-else>
      <!-- markdown-it runs with html disabled, so the rendered output contains no raw HTML from the file. -->
      <!-- eslint-disable-next-line vue/no-v-html -->
      <article v-if="isMarkdown && mode === 'rendered'" class="markdown prose" v-html="markdownHtml" />
      <div v-else class="code" :class="{ 'code--wrap': wrap }">
        <ol class="code__gutter" aria-hidden="true">
          <li v-for="n in lineCount" :key="n">{{ n }}</li>
        </ol>
        <!-- highlight.js escapes the source text. -->
        <!-- eslint-disable-next-line vue/no-v-html -->
        <pre class="code__body"><code class="hljs" v-html="html" /></pre>
      </div>
      <p v-if="payload?.truncated" class="truncated">
        Showing the first 256 KB. <a :href="file.downloadUrl">Download the full file</a>.
      </p>
    </template>
  </div>
</template>

<style scoped lang="scss">
.text-viewer {
  display: flex;
  flex-direction: column;
  min-width: 0;
  background: #0c0c0e;
}

.toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  padding: 0.55rem 0.75rem 0.55rem 1rem;
  border-bottom: 1px solid var(--line);
  background: var(--bg-elevated);
}

.toolbar__path {
  font-family: var(--font-mono);
  font-size: 0.75rem;
  color: var(--fg);
  min-width: 0;
}

.toolbar__actions {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  flex-shrink: 0;
}

.toolbar__meta {
  font-family: var(--font-mono);
  font-size: 0.68rem;
  color: var(--fg-dim);
  margin-right: 0.25rem;

  @media (max-width: 640px) { display: none; }
}

.tool,
.segmented button {
  padding: 0.3rem 0.65rem;
  font-size: 0.7rem;
  color: var(--fg-muted);
  background: transparent;
  border: 1px solid var(--line-strong);
  border-radius: var(--radius-sm);
  cursor: pointer;
  transition: color 0.15s, background-color 0.15s;

  &:hover:not(:disabled) { color: var(--fg); }
  &[aria-pressed='true'],
  &.active {
    color: var(--bg);
    background: var(--fg);
    border-color: var(--fg);
  }
  &:disabled { opacity: 0.5; cursor: default; }
}

.segmented {
  display: inline-flex;

  button:first-child { border-radius: var(--radius-sm) 0 0 var(--radius-sm); }
  button:last-child { border-radius: 0 var(--radius-sm) var(--radius-sm) 0; border-left: 0; }
}

.status {
  padding: 3rem 1rem;
  text-align: center;
  font-size: 0.8rem;
  color: var(--fg-muted);

  &--error { color: var(--danger); }
}

.code {
  display: flex;
  max-height: 70vh;
  overflow: auto;
  font-family: var(--font-mono);
  font-size: 0.78rem;
  line-height: 1.6;
}

.code__gutter {
  position: sticky;
  left: 0;
  flex-shrink: 0;
  margin: 0;
  padding: 1rem 0.75rem 1rem 1rem;
  list-style: none;
  text-align: right;
  color: var(--fg-dim);
  background: #0c0c0e;
  border-right: 1px solid var(--line);
  user-select: none;

  li { min-width: 2ch; }
}

.code__body {
  flex: 1;
  margin: 0;
  padding: 1rem 1.25rem;
  white-space: pre;
  tab-size: 2;

  .code--wrap & {
    white-space: pre-wrap;
    word-break: break-word;
  }
}

.markdown {
  max-height: 75vh;
  overflow: auto;
  padding: 2rem clamp(1rem, 4vw, 3rem);
  font-family: var(--font-sans);
  font-size: 0.9rem;
}

.truncated {
  padding: 0.65rem 1rem;
  border-top: 1px solid var(--line);
  font-size: 0.72rem;
  color: var(--fg-muted);

  a { color: var(--fg); text-decoration: underline; text-underline-offset: 2px; }
}

/* Syntax theme in the brand palette: neutral base, restrained accents. */
:deep(.hljs) { color: #d4d4d8; }
:deep(.hljs-comment),
:deep(.hljs-quote) { color: #71717a; font-style: italic; }
:deep(.hljs-keyword),
:deep(.hljs-selector-tag),
:deep(.hljs-built_in),
:deep(.hljs-meta .hljs-keyword) { color: #f5f5f6; font-weight: 600; }
:deep(.hljs-string),
:deep(.hljs-attr-value),
:deep(.hljs-template-string),
:deep(.hljs-regexp) { color: #6ee7b7; }
:deep(.hljs-number),
:deep(.hljs-literal),
:deep(.hljs-symbol) { color: #fbbf24; }
:deep(.hljs-title),
:deep(.hljs-title.function_),
:deep(.hljs-section) { color: #93c5fd; }
:deep(.hljs-type),
:deep(.hljs-title.class_),
:deep(.hljs-name) { color: #f9a8d4; }
:deep(.hljs-attr),
:deep(.hljs-attribute),
:deep(.hljs-property),
:deep(.hljs-variable),
:deep(.hljs-params) { color: #c4c4cc; }
:deep(.hljs-meta),
:deep(.hljs-tag) { color: #a1a1aa; }
:deep(.hljs-addition) { color: #6ee7b7; }
:deep(.hljs-deletion) { color: #f87171; }
</style>
