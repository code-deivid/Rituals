<script setup lang="ts">
import { useTemplateRef } from 'vue'
import { provideThreeScene } from '@/composables/useThreeScene'

/**
 * Hosts the single WebGL canvas of the experience and provides it to the scenes
 * rendered in its slot. The canvas sits between the scene backdrops and the
 * scene interfaces.
 */
defineProps<{ canvasVisible: boolean }>()

const canvas = useTemplateRef<HTMLCanvasElement>('canvas')
const { supported } = provideThreeScene(canvas)
</script>

<template>
  <div class="experience-stage">
    <canvas
      v-if="supported"
      ref="canvas"
      class="experience-stage__canvas"
      :class="{ 'is-visible': canvasVisible }"
      aria-hidden="true"
    />
    <slot />
  </div>
</template>

<style scoped lang="scss">
.experience-stage {
  position: fixed;
  inset: 0;
  overflow: hidden;
}

.experience-stage__canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  z-index: 1;
  pointer-events: none;
  opacity: 0;
  transition: opacity calc(var(--scene-duration) * 0.6) var(--ease-fade);

  &.is-visible {
    opacity: 1;
    transition-delay: calc(var(--scene-duration) * 0.25);
  }
}
</style>
