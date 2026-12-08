<script setup lang="ts">
defineProps<{
  direction: 'previous' | 'next'
  label: string
}>()
defineEmits<{ press: [] }>()
</script>

<template>
  <button type="button" class="arrow-button" :aria-label="label" @click="$emit('press')">
    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false">
      <path
        :d="direction === 'previous' ? 'M10 3 5 8l5 5' : 'm6 3 5 5-5 5'"
        fill="none"
        stroke="currentColor"
        stroke-width="1.3"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
    </svg>
  </button>
</template>

<style scoped lang="scss">
@use '@/styles/mixins';

.arrow-button {
  display: grid;
  place-items: center;
  width: var(--tap-target);
  height: var(--tap-target);
  border-radius: 50%;
  border: 1px solid var(--stage-control-border, var(--color-ivory-faint));
  // Over a photograph (carousel settings) a faint fill keeps it legible.
  background-color: var(--stage-control, transparent);
  color: var(--color-ivory);
  transition:
    border-color 0.4s var(--ease-fade),
    background-color 0.4s var(--ease-fade),
    transform 0.5s var(--ease-out);

  @include mixins.focus-ring(var(--color-ivory));

  @media (hover: hover) {
    &:hover {
      border-color: var(--color-ivory);
      background-color: var(--stage-control-hover, rgb(243 238 230 / 6%));
    }
  }

  &:active {
    transform: scale(0.96);
  }
}
</style>
