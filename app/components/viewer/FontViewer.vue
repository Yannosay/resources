<script setup lang="ts">
import { computed, markRaw, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { PublicResourceFile } from '~~/shared/resource'

const props = defineProps<{
  fonts: PublicResourceFile[]
  sampleText?: string
}>()
const selected = defineModel<number>('selected', { required: true })

interface LoadedFont {
  index: number
  family: string
  label: string
  state: 'loading' | 'ready' | 'error'
  face?: FontFace
}

const loaded = ref<LoadedFont[]>([])
const sample = ref(props.sampleText || 'The quick brown fox jumps over the lazy dog')
const size = ref(48)
const view = ref<'specimen' | 'glyphs'>('specimen')

const active = computed(() => loaded.value.find(f => f.index === selected.value) ?? loaded.value[0])
const glyphs = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!?&@#%$€£*()[]{}<>/\\|.,:;\'"-–—_+=~^ÄÖÜäöüßÆØÅæøåÇçÉéÈèÑñ'.split('')
const waterfall = [12, 16, 20, 28, 36, 48, 64]

function labelFor(name: string): string {
  return name.replace(/\.(ttf|otf|woff2?|eot)$/i, '').replace(/[-_]+/g, ' ')
}

let token = 0

async function loadAll(): Promise<void> {
  const run = ++token
  unload()
  loaded.value = props.fonts.map(f => ({
    index: f.index,
    family: `yr-preview-${f.index}-${Math.random().toString(36).slice(2, 8)}`,
    label: labelFor(f.name),
    state: 'loading' as const
  }))
  await Promise.all(loaded.value.map(async (entry, i) => {
    const file = props.fonts[i]!
    try {
      const face = new FontFace(entry.family, `url("${file.url}")`)
      await face.load()
      if (run !== token) return
      document.fonts.add(face)
      entry.face = markRaw(face)
      entry.state = 'ready'
    } catch {
      if (run === token) entry.state = 'error'
    }
  }))
}

function unload(): void {
  for (const f of loaded.value) {
    if (f.face) document.fonts.delete(f.face)
  }
}

watch(() => props.fonts.map(f => f.url).join('|'), () => { void loadAll() })
onMounted(() => { void loadAll() })
onBeforeUnmount(unload)
</script>

<template>
  <div class="fonts">
    <div class="controls">
      <label class="controls__sample">
        <span class="visually-hidden">Sample text</span>
        <input v-model="sample" type="text" placeholder="Type to preview…" maxlength="200">
      </label>
      <label class="controls__size">
        <span>{{ size }}px</span>
        <input v-model.number="size" type="range" min="12" max="160" step="1" aria-label="Font size">
      </label>
      <div class="segmented" role="group" aria-label="View">
        <button type="button" :class="{ active: view === 'specimen' }" :aria-pressed="view === 'specimen'" @click="view = 'specimen'">Specimen</button>
        <button type="button" :class="{ active: view === 'glyphs' }" :aria-pressed="view === 'glyphs'" @click="view = 'glyphs'">Glyphs</button>
      </div>
    </div>

    <ul v-if="loaded.length > 1" class="family" aria-label="Styles in this family">
      <li v-for="f in loaded" :key="f.index">
        <button
          type="button"
          class="family__item"
          :class="{ 'family__item--active': f.index === active?.index }"
          :aria-pressed="f.index === active?.index"
          @click="selected = f.index"
        >
          <span class="family__label">{{ f.label }}</span>
          <span
            v-if="f.state === 'ready'"
            class="family__sample truncate"
            :style="{ fontFamily: `'${f.family}', var(--font-sans)` }"
          >{{ sample || 'Aa' }}</span>
          <span v-else-if="f.state === 'error'" class="family__error">Cannot be previewed</span>
          <span v-else class="family__loading">Loading…</span>
        </button>
      </li>
    </ul>

    <div v-if="active" class="stage">
      <p v-if="active.state === 'loading'" class="stage__status">Loading font…</p>
      <p v-else-if="active.state === 'error'" class="stage__status stage__status--error">
        This font format cannot be previewed in the browser. Download it to install.
      </p>
      <template v-else-if="view === 'specimen'">
        <p class="stage__hero" :style="{ fontFamily: `'${active.family}'`, fontSize: `${size}px` }">
          {{ sample || 'The quick brown fox jumps over the lazy dog' }}
        </p>
        <div class="waterfall">
          <div v-for="s in waterfall" :key="s" class="waterfall__row">
            <span class="waterfall__size">{{ s }}</span>
            <span class="waterfall__text truncate" :style="{ fontFamily: `'${active.family}'`, fontSize: `${s}px` }">
              {{ sample || 'The quick brown fox jumps over the lazy dog' }}
            </span>
          </div>
        </div>
      </template>
      <div v-else class="glyphs" :style="{ fontFamily: `'${active.family}'` }">
        <span v-for="g in glyphs" :key="g" class="glyphs__cell" :title="`U+${g.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')}`">{{ g }}</span>
      </div>
    </div>
  </div>
</template>

<style scoped lang="scss">
.fonts {
  display: flex;
  flex-direction: column;
}

.controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.75rem 1rem;
  padding: 0.75rem 1rem;
  border-bottom: 1px solid var(--line);
  background: var(--bg-elevated);
}

.controls__sample {
  flex: 1 1 16rem;

  input {
    width: 100%;
    padding: 0.5rem 0.75rem;
    font-size: 0.8rem;
    background: var(--bg);
    border: 1px solid var(--line-strong);
    border-radius: var(--radius-sm);
  }
}

.controls__size {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  font-family: var(--font-mono);
  font-size: 0.7rem;
  color: var(--fg-muted);

  span { min-width: 3.5ch; text-align: right; }
  input { width: 8rem; accent-color: var(--fg); }
}

.segmented {
  display: inline-flex;

  button {
    padding: 0.3rem 0.65rem;
    font-size: 0.7rem;
    color: var(--fg-muted);
    background: transparent;
    border: 1px solid var(--line-strong);
    cursor: pointer;

    &:first-child { border-radius: var(--radius-sm) 0 0 var(--radius-sm); }
    &:last-child { border-radius: 0 var(--radius-sm) var(--radius-sm) 0; border-left: 0; }
    &.active { color: var(--bg); background: var(--fg); border-color: var(--fg); }
  }
}

.family {
  list-style: none;
  margin: 0;
  padding: 0.5rem;
  display: grid;
  gap: 0.25rem;
  max-height: 16rem;
  overflow-y: auto;
  border-bottom: 1px solid var(--line);
}

.family__item {
  display: grid;
  grid-template-columns: 10rem 1fr;
  align-items: center;
  gap: 1rem;
  width: 100%;
  padding: 0.5rem 0.75rem;
  text-align: left;
  color: var(--fg);
  background: transparent;
  border: 1px solid transparent;
  border-radius: var(--radius-sm);
  cursor: pointer;

  &:hover { background: var(--bg-hover); }
  &--active { border-color: var(--line-strong); background: var(--bg-hover); }
}

.family__label {
  font-size: 0.7rem;
  color: var(--fg-muted);
  text-transform: capitalize;
}

.family__sample { font-size: 1.25rem; }
.family__error,
.family__loading { font-size: 0.7rem; color: var(--fg-dim); }

.stage {
  padding: clamp(1.25rem, 4vw, 2.5rem);
  min-height: 16rem;
}

.stage__status {
  color: var(--fg-muted);
  font-size: 0.8rem;

  &--error { color: var(--warning); }
}

.stage__hero {
  line-height: 1.15;
  overflow-wrap: anywhere;
  margin-bottom: 2rem;
}

.waterfall {
  display: grid;
  gap: 0.5rem;
  border-top: 1px solid var(--line);
  padding-top: 1.25rem;
}

.waterfall__row {
  display: grid;
  grid-template-columns: 2.5rem 1fr;
  align-items: baseline;
  gap: 1rem;
  min-width: 0;
}

.waterfall__size {
  font-family: var(--font-mono);
  font-size: 0.65rem;
  color: var(--fg-dim);
}

.glyphs {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(3.5rem, 1fr));
  gap: 1px;
  background: var(--line);
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
  overflow: hidden;
}

.glyphs__cell {
  display: grid;
  place-items: center;
  aspect-ratio: 1;
  font-size: 1.6rem;
  background: var(--bg);
}
</style>
