<script setup lang="ts">
import { useTemplateRef } from 'vue'
import { provideThreeScene } from '@/composables/useThreeScene'

/**
 * Hosts the single WebGL canvas of the whole experience (carousel and ritual
 * experiences alike) and provides it to the scenes rendered in its slot. It is
 * fixed to the viewport, so the ritual pages scroll over it.
 */
const canvas = useTemplateRef<HTMLCanvasElement>('canvas')
const { supported } = provideThreeScene(canvas)
</script>

<template>
  <div class="experience-stage">
    <canvas v-if="supported" ref="canvas" class="experience-stage__canvas" aria-hidden="true" />
    <slot />
  </div>
</template>

<style scoped lang="scss">
.experience-stage {
  position: fixed;
  inset: 0;
  z-index: 1;
  overflow: hidden;
  background: var(--color-night);
}

.experience-stage__canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  z-index: 1;
  pointer-events: none;
}
</style>
