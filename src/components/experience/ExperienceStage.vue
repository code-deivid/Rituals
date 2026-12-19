<script setup lang="ts">
import { computed, defineAsyncComponent, useTemplateRef, watch } from 'vue'
import { provideThreeScene } from '@/composables/useThreeScene'
import { RENDER_LAB_ENABLED, renderLab } from '@/three/core/renderQuality'

/**
 * Hosts the single WebGL canvas of the whole experience (carousel and ritual
 * experiences alike) and provides it to the scenes rendered in its slot. It is
 * fixed to the viewport, so the ritual pages scroll over it.
 */
const canvas = useTemplateRef<HTMLCanvasElement>('canvas')
const { supported, world } = provideThreeScene(canvas)

/**
 * Development and measurement builds only (Phase 4.6): the diagnostic panel
 * (`?diag=1`) and `window.__rituals3d` for the measurement scripts. In a
 * production build `RENDER_LAB_ENABLED` is false: neither exists.
 */
const RenderDiagnostics = __RENDER_LAB__
  ? defineAsyncComponent(() => import('@/dev/RenderDiagnostics.vue'))
  : null
const showDiagnostics = RENDER_LAB_ENABLED && renderLab().diagnostics
const stage = computed(() => world.value?.stage ?? null)
if (__RENDER_LAB__) {
  watch(stage, async (current) => {
    if (!current) return
    const { renderReport } = await import('@/three/core/renderReport')
    window.__rituals3d = {
      report: () => renderReport(current),
      reset: () => {
        current.stats.reset()
      },
    }
  })
}
</script>

<template>
  <div class="experience-stage">
    <canvas v-if="supported" ref="canvas" class="experience-stage__canvas" aria-hidden="true" />
    <slot />
    <component :is="RenderDiagnostics" v-if="RenderDiagnostics && showDiagnostics" :stage="stage" />
  </div>
</template>

<style scoped lang="scss">
.experience-stage {
  position: fixed;
  inset: 0;
  z-index: 1;
  overflow: hidden;
  // Transparent: the page behind is already night-black, and the final scene of
  // a ritual experience is drawn behind the canvas.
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
