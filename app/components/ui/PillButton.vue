<script setup lang="ts">
import { computed } from 'vue'

const props = withDefaults(defineProps<{
  to?: string
  href?: string
  variant?: 'ghost' | 'filled'
  size?: 'md' | 'sm'
  type?: 'button' | 'submit'
  disabled?: boolean
  download?: boolean
}>(), {
  variant: 'ghost',
  size: 'md',
  type: 'button'
})

const isExternal = computed(() => Boolean(props.href && /^https?:\/\//.test(props.href)))
const classes = computed(() => ['pill', `pill--${props.variant}`, `pill--${props.size}`])
</script>

<template>
  <NuxtLink v-if="to" :to="to" :class="classes">
    <slot />
  </NuxtLink>
  <a
    v-else-if="href"
    :href="href"
    :class="classes"
    :download="download || undefined"
    :target="isExternal ? '_blank' : undefined"
    :rel="isExternal ? 'noopener noreferrer' : undefined"
  >
    <slot />
  </a>
  <button v-else :type="type" :class="classes" :disabled="disabled">
    <slot />
  </button>
</template>

<style scoped>
.pill {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.55rem;
  padding: 0.8rem 1.4rem;
  border-radius: 999px;
  font-family: inherit;
  font-size: 0.66rem;
  font-weight: 400;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  text-decoration: none;
  white-space: nowrap;
  cursor: pointer;
  user-select: none;
  transition: background-color 0.2s var(--ease), border-color 0.2s var(--ease), color 0.2s var(--ease), transform 0.15s var(--ease);
}

.pill:active:not(:disabled) { transform: scale(0.97); }

.pill:disabled {
  opacity: 0.45;
  cursor: default;
}

.pill--sm {
  padding: 0.55rem 1rem;
  font-size: 0.6rem;
}

.pill--ghost {
  background: transparent;
  color: var(--fg);
  border: 1px solid var(--line-strong);
}

.pill--ghost:hover:not(:disabled) { border-color: var(--fg); }

.pill--filled {
  background: var(--fg);
  color: var(--bg);
  border: 1px solid var(--fg);
}

.pill--filled:hover:not(:disabled) { background: #ffffff; }

@media (prefers-reduced-motion: reduce) {
  .pill:active:not(:disabled) { transform: none; }
}
</style>
