<script setup lang="ts">
import type { SceneId } from '@/utils/sceneMachine'

defineProps<{ scene: SceneId }>()
</script>

<template>
  <div class="scene-backdrop" :data-scene="scene" aria-hidden="true" />
</template>

<style scoped lang="scss">
.scene-backdrop {
  position: absolute;
  inset: 0;
  z-index: 0;
  background-color: var(--color-ivory);
  transition: background-color var(--scene-duration) var(--ease-surface);

  &[data-scene='collections'] {
    background-color: var(--color-night);
  }

  &[data-scene='story'] {
    background-color: var(--color-sand);
  }
}
</style>
