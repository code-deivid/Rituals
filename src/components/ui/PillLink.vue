<script setup lang="ts">
defineProps<{
  href: string
  /** Read after the visible text by screen readers. */
  context: string
}>()
</script>

<template>
  <a class="pill-link" :href="href" target="_blank" rel="noopener noreferrer">
    <span><slot /></span>
    <span class="pill-link__icon" aria-hidden="true">↗</span>
    <span class="visually-hidden">{{ context }}</span>
  </a>
</template>

<style scoped lang="scss">
@use '@/styles/mixins';

.pill-link {
  @include mixins.pill;
}

.pill-link__icon {
  font-size: 0.85em;
  opacity: 0.55;
  transform: translateY(-0.05em);
}
</style>
