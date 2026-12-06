<template>
  <header class="page-header">
    <h1 class="display">{{ title }}<em v-if="!/[.!?]$/.test(title)">.</em></h1>
    <p v-if="lede" class="lede">{{ lede }}</p>
    <div v-if="$slots.actions" class="page-header__actions">
      <slot name="actions" />
    </div>
  </header>
</template>

<script setup lang="ts">
defineProps<{
  title: string
  lede?: string
}>()
</script>

<style scoped>
.page-header {
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
  margin-bottom: 3rem;
}

.page-header__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.6rem;
  margin-top: 0.5rem;
}
</style>
