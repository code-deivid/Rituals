<script setup lang="ts">
import type { ExperienceView } from '@/composables/useExperienceNavigation'

/**
 * The carousel is the home, so the header is just the wordmark. Inside a
 * ritual experience it also offers the way back to the collections.
 */
defineProps<{ view: ExperienceView; busy: boolean }>()
defineEmits<{ back: [] }>()
</script>

<template>
  <header class="site-header">
    <button
      v-if="view === 'ritual'"
      type="button"
      class="site-header__brand"
      :disabled="busy"
      @click="$emit('back')"
    >
      RITUALS<span aria-hidden="true">...</span>
      <span class="visually-hidden">: volver a las colecciones</span>
    </button>
    <p v-else class="site-header__brand">RITUALS<span aria-hidden="true">...</span></p>

    <Transition name="header-back">
      <button
        v-if="view === 'ritual'"
        type="button"
        class="site-header__back"
        :disabled="busy"
        @click="$emit('back')"
      >
        <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" focusable="false">
          <path
            d="M13 8H3m4-4L3 8l4 4"
            fill="none"
            stroke="currentColor"
            stroke-width="1.3"
            stroke-linecap="round"
            stroke-linejoin="round"
          />
        </svg>
        <span>Colecciones</span>
      </button>
    </Transition>
  </header>
</template>

<style scoped lang="scss">
@use '@/styles/mixins';

.site-header {
  position: fixed;
  inset: 0 0 auto;
  z-index: 20;
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 44px;
  padding: max(14px, calc(26 * var(--u))) max(16px, calc(40 * var(--u)));
  // Dark over a bright scene photograph (set by the experience on <html>).
  color: var(--header-ink, var(--color-ivory));
  transition: color 0.6s var(--ease-fade);
  font-family: var(--font-sans);
  font-size: 11px;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  pointer-events: none;

  button {
    min-height: 44px;
    pointer-events: auto;
    @include mixins.focus-ring;

    &:disabled {
      cursor: default;
    }
  }
}

.site-header__brand {
  display: flex;
  align-items: center;
  min-height: 44px;
  font-weight: 500;
  letter-spacing: 0.32em;
}

.site-header__back {
  display: flex;
  align-items: center;
  gap: 0.9em;
  padding: 0 4px;
  opacity: 0.72;
  transition: opacity 0.4s var(--ease-fade);

  @media (hover: hover) {
    &:hover {
      opacity: 1;
    }
  }
}

.header-back-enter-active {
  transition: opacity 0.8s var(--ease-fade) 0.9s;
}

.header-back-leave-active {
  transition: opacity 0.3s var(--ease-fade);
}

.header-back-enter-from,
.header-back-leave-to {
  opacity: 0;
}
</style>
