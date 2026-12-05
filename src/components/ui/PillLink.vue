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
    <span class="pill-link__external" aria-hidden="true">↗</span>
    <span class="visually-hidden">{{ context }}</span>
  </a>
</template>

<style scoped lang="scss">
@use '@/styles/mixins';

.pill-link {
  display: inline-flex;
  align-items: center;
  gap: 0.55em;
  min-height: var(--tap-target);
  padding: 0 1.9em;
  border-radius: 999px;
  background: var(--color-pill);
  color: var(--color-ink);
  font-family: var(--font-sans);
  font-size: max(14px, calc(15 * var(--u)));
  font-weight: 500;
  letter-spacing: 0.01em;
  text-decoration: none;
  white-space: nowrap;
  transition:
    background-color 0.4s var(--ease-fade),
    transform 0.5s var(--ease-out);

  @include mixins.focus-ring(var(--color-ivory));

  @media (hover: hover) {
    &:hover {
      background: #fff;
    }
  }

  &:active {
    transform: scale(0.98);
  }
}

.pill-link__external {
  font-size: 0.85em;
  opacity: 0.55;
  transform: translateY(-0.05em);
}
</style>
