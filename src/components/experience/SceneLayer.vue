<script setup lang="ts">
/**
 * Full-screen wrapper for one scene. Inactive scenes are faded out, made inert
 * (no focus, no clicks, hidden from assistive tech) and skipped by the renderer.
 */
defineProps<{ active: boolean; direction: 1 | -1 }>()
</script>

<template>
  <div
    class="scene-layer"
    :class="{ 'is-active': active, 'is-before': !active && direction > 0 }"
    :inert="!active"
    :aria-hidden="!active"
  >
    <slot />
  </div>
</template>

<style scoped lang="scss">
.scene-layer {
  position: absolute;
  inset: 0;
  z-index: 2;
  opacity: 0;
  visibility: hidden;
  transform: translateY(32px);
  transition:
    opacity calc(var(--scene-duration) * 0.55) var(--ease-fade),
    transform var(--scene-duration) var(--ease-surface),
    visibility 0s linear var(--scene-duration);

  &.is-before {
    transform: translateY(-32px);
  }

  &.is-active {
    opacity: 1;
    visibility: visible;
    transform: none;
    transition:
      opacity calc(var(--scene-duration) * 0.6) var(--ease-fade) calc(var(--scene-duration) * 0.3),
      transform var(--scene-duration) var(--ease-surface) calc(var(--scene-duration) * 0.15),
      visibility 0s;
  }
}

@media (prefers-reduced-motion: reduce) {
  .scene-layer,
  .scene-layer.is-before,
  .scene-layer.is-active {
    transform: none;
  }
}
</style>
