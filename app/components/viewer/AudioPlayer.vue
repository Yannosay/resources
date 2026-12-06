<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { PublicResourceFile } from '~~/shared/resource'
import { formatBytes, formatDuration } from '~/utils/format'

const props = defineProps<{
  file: PublicResourceFile
  title: string
  coverUrl: string | null
}>()

// Waveforms are computed by downloading and decoding the file in the
// browser. Beyond this size that costs more than it is worth.
const WAVEFORM_MAX_BYTES = 20 * 1024 * 1024
const BARS = 160

const audio = ref<HTMLAudioElement | null>(null)
const canvas = ref<HTMLCanvasElement | null>(null)
const playing = ref(false)
const current = ref(0)
const duration = ref(0)
const buffered = ref(0)
const volume = ref(1)
const loop = ref(false)
const error = ref<string | null>(null)
const peaks = ref<number[] | null>(null)
const waveformState = ref<'idle' | 'loading' | 'ready' | 'skipped' | 'failed'>('idle')
const coverFailed = ref(false)

const progress = computed(() => (duration.value > 0 ? current.value / duration.value : 0))

function toggle(): void {
  const el = audio.value
  if (!el) return
  if (el.paused) void el.play().catch(() => { error.value = 'Playback was blocked by the browser.' })
  else el.pause()
}

function seekTo(fraction: number): void {
  const el = audio.value
  if (!el || !Number.isFinite(el.duration)) return
  el.currentTime = Math.max(0, Math.min(1, fraction)) * el.duration
}

function onSeekClick(e: MouseEvent): void {
  const rect = (e.currentTarget as HTMLElement).getBoundingClientRect()
  seekTo((e.clientX - rect.left) / rect.width)
}

function onSeekKey(e: KeyboardEvent): void {
  const el = audio.value
  if (!el) return
  const step = e.shiftKey ? 10 : 5
  if (e.key === 'ArrowRight') { el.currentTime = Math.min(el.duration || 0, el.currentTime + step); e.preventDefault() }
  else if (e.key === 'ArrowLeft') { el.currentTime = Math.max(0, el.currentTime - step); e.preventDefault() }
  else if (e.key === 'Home') { el.currentTime = 0; e.preventDefault() }
  else if (e.key === ' ' || e.key === 'Enter') { toggle(); e.preventDefault() }
}

function onTimeUpdate(): void {
  const el = audio.value
  if (!el) return
  current.value = el.currentTime
  if (el.buffered.length > 0 && el.duration > 0) {
    buffered.value = el.buffered.end(el.buffered.length - 1) / el.duration
  }
}

watch(volume, v => { if (audio.value) audio.value.volume = v })
watch(loop, v => { if (audio.value) audio.value.loop = v })

async function buildWaveform(): Promise<void> {
  if (props.file.size > WAVEFORM_MAX_BYTES) {
    waveformState.value = 'skipped'
    return
  }
  waveformState.value = 'loading'
  try {
    const response = await fetch(props.file.url)
    if (!response.ok) throw new Error(String(response.status))
    const data = await response.arrayBuffer()
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    const ctx = new Ctx()
    const decoded = await ctx.decodeAudioData(data)
    void ctx.close()
    const channel = decoded.getChannelData(0)
    const block = Math.max(1, Math.floor(channel.length / BARS))
    const out: number[] = []
    for (let i = 0; i < BARS; i += 1) {
      let max = 0
      const start = i * block
      for (let j = 0; j < block; j += 1) {
        const v = Math.abs(channel[start + j] ?? 0)
        if (v > max) max = v
      }
      out.push(max)
    }
    const top = Math.max(...out, 0.0001)
    peaks.value = out.map(v => v / top)
    waveformState.value = 'ready'
    await nextTick()
    draw()
  } catch {
    waveformState.value = 'failed'
  }
}

function draw(): void {
  const el = canvas.value
  if (!el || !peaks.value) return
  const dpr = window.devicePixelRatio || 1
  const width = el.clientWidth
  const height = el.clientHeight
  el.width = Math.round(width * dpr)
  el.height = Math.round(height * dpr)
  const ctx = el.getContext('2d')
  if (!ctx) return
  ctx.scale(dpr, dpr)
  ctx.clearRect(0, 0, width, height)
  const gap = 2
  const barWidth = Math.max(1, width / peaks.value.length - gap)
  const playedUntil = progress.value * width
  peaks.value.forEach((peak, i) => {
    const x = i * (barWidth + gap)
    const h = Math.max(2, peak * (height - 4))
    ctx.fillStyle = x < playedUntil ? 'rgba(245, 245, 246, 0.95)' : 'rgba(245, 245, 246, 0.22)'
    ctx.fillRect(x, (height - h) / 2, barWidth, h)
  })
}

watch(progress, () => { if (waveformState.value === 'ready') draw() })
watch(() => props.file.url, () => {
  playing.value = false
  current.value = 0
  error.value = null
  peaks.value = null
  void buildWaveform()
})

let resizeObserver: ResizeObserver | null = null

onMounted(() => {
  // Metadata may have loaded before hydration attached the listeners.
  const el = audio.value
  if (el && el.readyState >= 1 && Number.isFinite(el.duration)) duration.value = el.duration
  if (el?.error) error.value = 'This audio file could not be loaded or is not supported by your browser.'
  void buildWaveform()
  if (canvas.value) {
    resizeObserver = new ResizeObserver(() => draw())
    resizeObserver.observe(canvas.value)
  }
})

onBeforeUnmount(() => {
  resizeObserver?.disconnect()
  audio.value?.pause()
})
</script>

<template>
  <div class="player">
    <div class="player__art">
      <img v-if="coverUrl && !coverFailed" :src="coverUrl" :alt="`Cover for ${title}`" @error="coverFailed = true">
      <svg v-else viewBox="0 0 24 24" width="40" height="40" fill="none" stroke="currentColor" stroke-width="1.25" aria-hidden="true">
        <path d="M9 18V5l12-2v13" /><circle cx="6" cy="18" r="3" /><circle cx="18" cy="16" r="3" />
      </svg>
    </div>

    <div class="player__body">
      <div class="player__head">
        <button
          type="button"
          class="player__play"
          :aria-label="playing ? 'Pause' : 'Play'"
          @click="toggle"
        >
          <svg v-if="!playing" viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.6-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z" /></svg>
          <svg v-else viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1" /><rect x="14" y="5" width="4" height="14" rx="1" /></svg>
        </button>
        <div class="player__titles">
          <span class="player__name truncate">{{ file.name }}</span>
          <span class="player__meta">{{ formatDuration(current) }} / {{ formatDuration(duration) }}<span class="player__size">{{ formatBytes(file.size) }}</span></span>
        </div>
      </div>

      <div
        class="player__track"
        role="slider"
        tabindex="0"
        aria-label="Seek"
        :aria-valuemin="0"
        :aria-valuemax="Math.round(duration)"
        :aria-valuenow="Math.round(current)"
        :aria-valuetext="`${formatDuration(current)} of ${formatDuration(duration)}`"
        @click="onSeekClick"
        @keydown="onSeekKey"
      >
        <canvas v-show="waveformState === 'ready'" ref="canvas" class="player__wave" aria-hidden="true" />
        <div v-if="waveformState !== 'ready'" class="player__bar" aria-hidden="true">
          <div class="player__bar-buffer" :style="{ width: `${buffered * 100}%` }" />
          <div class="player__bar-fill" :style="{ width: `${progress * 100}%` }" />
          <span v-if="waveformState === 'loading'" class="player__bar-note">Generating waveform…</span>
        </div>
      </div>

      <div class="player__controls">
        <label class="player__toggle">
          <input v-model="loop" type="checkbox">
          <span>Loop</span>
        </label>
        <label class="player__volume">
          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M11 5 6 9H2v6h4l5 4V5z" /><path d="M15.5 8.5a5 5 0 0 1 0 7" /></svg>
          <span class="visually-hidden">Volume</span>
          <input v-model.number="volume" type="range" min="0" max="1" step="0.01">
        </label>
      </div>

      <p v-if="error" class="player__error" role="alert">{{ error }}</p>
    </div>

    <audio
      ref="audio"
      :src="file.url"
      preload="metadata"
      @play="playing = true"
      @pause="playing = false"
      @ended="playing = false"
      @timeupdate="onTimeUpdate"
      @progress="onTimeUpdate"
      @loadedmetadata="duration = audio?.duration ?? 0"
      @error="error = 'This audio file could not be loaded or is not supported by your browser.'"
    />
  </div>
</template>

<style scoped lang="scss">
.player {
  display: grid;
  grid-template-columns: 9rem 1fr;
  gap: 1.5rem;
  padding: 1.5rem;
  align-items: center;

  @media (max-width: 640px) {
    grid-template-columns: 1fr;
  }
}

.player__art {
  aspect-ratio: 1;
  display: grid;
  place-items: center;
  overflow: hidden;
  color: var(--fg-dim);
  background: linear-gradient(135deg, rgba(244, 114, 182, 0.16), rgba(244, 114, 182, 0.03));
  border: 1px solid var(--line);
  border-radius: var(--radius);

  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  @media (max-width: 640px) {
    width: 7rem;
  }
}

.player__body {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  min-width: 0;
}

.player__head {
  display: flex;
  align-items: center;
  gap: 1rem;
  min-width: 0;
}

.player__play {
  flex-shrink: 0;
  display: grid;
  place-items: center;
  width: 3rem;
  height: 3rem;
  color: var(--bg);
  background: var(--fg);
  border: 0;
  border-radius: 50%;
  cursor: pointer;
  transition: transform 0.1s, background-color 0.15s;

  &:hover { background: rgba(245, 245, 246, 0.85); }
  &:active { transform: scale(0.96); }
}

.player__titles {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.player__name {
  font-size: 0.9rem;
  font-weight: 500;
}

.player__meta {
  font-family: var(--font-mono);
  font-size: 0.72rem;
  color: var(--fg-muted);
}

.player__size { margin-left: 1rem; color: var(--fg-dim); }

.player__track {
  position: relative;
  height: 4rem;
  cursor: pointer;
  border-radius: var(--radius-sm);
}

.player__wave {
  width: 100%;
  height: 100%;
  display: block;
}

.player__bar {
  position: absolute;
  inset: 50% 0 auto;
  height: 4px;
  transform: translateY(-50%);
  background: rgba(245, 245, 246, 0.1);
  border-radius: 2px;
  overflow: visible;
}

.player__bar-buffer,
.player__bar-fill {
  position: absolute;
  inset: 0 auto 0 0;
  border-radius: 2px;
}

.player__bar-buffer { background: rgba(245, 245, 246, 0.18); }
.player__bar-fill { background: var(--fg); }

.player__bar-note {
  position: absolute;
  top: 0.75rem;
  left: 0;
  font-size: 0.68rem;
  color: var(--fg-dim);
}

.player__controls {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  font-size: 0.75rem;
  color: var(--fg-muted);
}

.player__toggle,
.player__volume {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  cursor: pointer;
}

.player__toggle input {
  accent-color: var(--fg);
}

.player__volume input {
  width: 6rem;
  accent-color: var(--fg);
}

.player__error {
  font-size: 0.75rem;
  color: var(--danger);
}
</style>
