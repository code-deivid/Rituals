<script setup lang="ts">
withDefaults(defineProps<{ variant?: 'solid' | 'outline'; icon?: 'forward' | 'back' | null }>(), {
  variant: 'solid',
  icon: null,
})
defineEmits<{ press: [] }>()
</script>

<template>
  <button type="button" class="pill-button" :data-variant="variant" @click="$emit('press')">
    <svg
      v-if="icon === 'back'"
      class="pill-button__icon"
      viewBox="0 0 16 16"
      width="14"
      height="14"
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="M13 8H3m4-4L3 8l4 4"
        fill="none"
        stroke="currentColor"
        stroke-width="1.3"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
    </svg>
    <span><slot /></span>
    <svg
      v-if="icon === 'forward'"
      class="pill-button__icon"
      viewBox="0 0 16 16"
      width="14"
      height="14"
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="M3 8h10m-4-4 4 4-4 4"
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

.pill-button {
  @include mixins.pill;

  &[data-variant='outline'] {
    @include mixins.pill-outline;
  }
}

.pill-button__icon {
  opacity: 0.6;
}
</style>
