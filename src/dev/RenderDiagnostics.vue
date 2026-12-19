<script setup lang="ts">
/**
 * Diagnostic panel of the WebGL canvas (Phase 4.6), `?diag=1`. Development
 * (and measurement builds, VITE_RENDER_LAB=1) only: a production build never
 * contains it. Open the dev server on the phone (`npm run dev -- --host`, then
 * http://<this computer's address>:5173/?diag=1) to read, on the phone itself:
 * the effective pixel ratio, the canvas's resolution, frame times while
 * something animates (p95/p99, frames over 16.7 and 33.3 ms), draw calls,
 * triangles and estimated graphics memory. «Reiniciar» starts a new
 * measurement (e.g. before a transition).
 */
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import type { Stage } from '@/three/core/Stage'
import { renderReport, type RenderReport } from '@/three/core/renderReport'

const props = defineProps<{ stage: Stage | null }>()

const report = ref<RenderReport | null>(null)
const open = ref(true)
let timer = 0

function refresh() {
  if (props.stage) report.value = renderReport(props.stage)
}

onMounted(() => {
  refresh()
  timer = window.setInterval(refresh, 500)
})
onBeforeUnmount(() => {
  window.clearInterval(timer)
})

function reset() {
  props.stage?.stats.reset()
  refresh()
}

const ms = (value: number) => value.toFixed(1)
const lines = computed(() => {
  const r = report.value
  if (!r) return ['Sin WebGL todavía']
  const f = r.frames
  return [
    `${r.screenClass} · DPR pantalla ${r.devicePixelRatio} → canvas ${r.pixelRatio.toFixed(2)} (tope ${r.maxPixelRatio})`,
    `CSS ${r.css.width}×${r.css.height} · canvas ${r.canvas.width}×${r.canvas.height}`,
    `AA ${r.antialias ? `sí (${r.samples}×)` : 'no'} · PBR ${r.pbr}${r.adaptive ? ` · adaptativo ${r.adaptive.cap}${r.adaptive.pending ? ` → ${r.adaptive.pending}` : ''}` : ''}`,
    `${f.frames} fotogramas animados · media ${ms(f.meanMs)} ms`,
    `p95 ${ms(f.p95Ms)} · p99 ${ms(f.p99Ms)} ms · >16,7: ${f.over16} · >33,3: ${f.over33}`,
    `render (CPU) media ${ms(f.renderMeanMs)} · p95 ${ms(f.renderP95Ms)} ms`,
    `${r.calls} draw calls · ${Math.round(r.triangles / 1000)} k triángulos · ${r.programs} shaders`,
    `memoria estimada: buffer ${r.memoryMB.drawingBuffer.toFixed(1)} MB · texturas ${r.memoryMB.textures.toFixed(0)} MB (${r.textures})`,
  ]
})
</script>

<template>
  <div class="render-diag" :class="{ 'is-closed': !open }">
    <button type="button" class="render-diag__toggle" @click="open = !open">
      {{ open ? '×' : 'diag' }}
    </button>
    <template v-if="open">
      <p v-for="line in lines" :key="line" class="render-diag__line">{{ line }}</p>
      <button type="button" class="render-diag__reset" @click="reset">Reiniciar</button>
    </template>
  </div>
</template>

<style scoped lang="scss">
.render-diag {
  position: fixed;
  left: max(8px, env(safe-area-inset-left));
  bottom: max(8px, env(safe-area-inset-bottom));
  z-index: 10000;
  max-width: min(92vw, 420px);
  padding: 8px 10px;
  border-radius: 6px;
  background: rgb(0 0 0 / 78%);
  color: #e8f5e8;
  font:
    11px/1.45 ui-monospace,
    Menlo,
    Consolas,
    monospace;
  pointer-events: auto;

  &.is-closed {
    padding: 0;
    background: none;
  }
}

.render-diag__line {
  margin: 0;
}

.render-diag__toggle,
.render-diag__reset {
  padding: 2px 8px;
  border: 1px solid rgb(255 255 255 / 40%);
  border-radius: 4px;
  background: rgb(0 0 0 / 60%);
  color: inherit;
  font: inherit;
}

.render-diag__toggle {
  float: right;
}

.render-diag__reset {
  margin-top: 6px;
}
</style>
