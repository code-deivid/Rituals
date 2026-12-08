<script setup lang="ts">
/**
 * DEVELOPMENT TOOL — the 3D product and the photograph's framing (Scene
 * Editor). The values are offsets over the scene's own pose, stored in the
 * composition's `staging` for the screen class being edited; the GLB is never
 * touched.
 */
import { computed } from 'vue'
import { rituals } from '@/data/rituals'
import type { BackdropFraming, ProductTransform } from '@/experience/compositionSchema'
import { LIMITS } from '@/experience/compositionSchema'
import { carouselFraming } from '@/three/carousel/carouselStage'
import NumberField from './NumberField.vue'
import {
  BREAKPOINT_LABELS,
  breakpoint,
  capabilities,
  currentStaging,
  editor,
  inheritStaging,
  realignProduct,
  resetBackdrop,
  resetProduct,
  round,
  stagingInheritance,
  updateBackdrop,
  updateProduct,
} from './store'

const emit = defineEmits<{ gizmo: [mode: 'translate' | 'rotate' | 'scale'] }>()

const staging = computed(() => currentStaging())
const product = computed(() => staging.value.product)
const backdrop = computed(() => staging.value.backdrop)
const inherits = computed(() => stagingInheritance())
const can = computed(() => capabilities())
// On a pedestal the offsets are fractions of the photograph; otherwise (black
// stage, or a background without pedestal) of the screen.
const unitHint = computed(() =>
  can.value.pedestal ? 'fracción de la foto' : 'fracción de la pantalla',
)

/** The photograph's own framing on this viewport: what `null` means. */
const defaults = computed(() => {
  // Carousel only: a zone background is framed in its own panel («Fondo»).
  if (editor.zone !== 'carousel') return null
  const scene = rituals.find((ritual) => ritual.id === editor.collection)?.carouselScene
  if (!scene) return null
  const framing = carouselFraming(scene, editor.viewport)
  return {
    focusX: framing.focusX,
    focusY: framing.focusY,
    zoom: framing.zoom ?? 1,
    contactX: framing.contactX,
    contactY: framing.contactY,
    shadow: 1,
  }
})

function setProduct(key: keyof ProductTransform, value: number, digits = 4) {
  updateProduct({ [key]: round(value, digits) })
}

function backdropValue(key: keyof BackdropFraming): number {
  return backdrop.value[key] ?? defaults.value?.[key] ?? 0
}

function setBackdrop(key: keyof BackdropFraming, value: number) {
  updateBackdrop({ [key]: round(value, 4) })
}
</script>

<template>
  <section class="panel__section props" data-editor="product-properties">
    <h2>Producto 3D</h2>
    <p class="panel__note">
      Desplazamientos sobre la pose de la escena, solo para
      {{ BREAKPOINT_LABELS[breakpoint()] }}. El GLB no se modifica.
    </p>
    <p v-if="inherits" class="panel__note">
      Hereda de {{ BREAKPOINT_LABELS[inherits] }}. El primer cambio crea una versión propia.
    </p>
    <p v-else-if="breakpoint() !== 'desktop'" class="panel__note">
      Versión propia.
      <button type="button" class="link" @click="inheritStaging()">Volver a heredar</button>
    </p>

    <div class="row row--buttons" role="group" aria-label="Gizmo 3D">
      <button
        v-for="mode in ['translate', 'rotate', 'scale'] as const"
        :key="mode"
        type="button"
        :aria-pressed="editor.gizmo === mode"
        :data-editor="`gizmo-${mode}`"
        @click="emit('gizmo', mode)"
      >
        {{ mode === 'translate' ? 'Mover' : mode === 'rotate' ? 'Rotar' : 'Escalar' }}
      </button>
    </div>

    <h3>Posición</h3>
    <NumberField
      label="X"
      :hint="unitHint"
      :value="product.x"
      :min="-0.5"
      :max="0.5"
      :step="0.001"
      @update="setProduct('x', $event)"
    />
    <NumberField
      label="Y"
      hint="negativo: elevar"
      :value="product.y"
      :min="-0.5"
      :max="0.5"
      :step="0.001"
      @update="setProduct('y', $event)"
    />
    <NumberField
      label="Z"
      hint="profundidad"
      :value="product.z"
      :min="LIMITS.productDepth[0]"
      :max="LIMITS.productDepth[1]"
      :step="0.01"
      @update="setProduct('z', $event, 3)"
    />

    <h3>Rotación</h3>
    <NumberField
      label="X"
      hint="inclinación"
      :value="product.rotateX"
      :min="LIMITS.productRotate[0]"
      :max="LIMITS.productRotate[1]"
      :step="0.5"
      unit="°"
      @update="setProduct('rotateX', $event, 2)"
    />
    <NumberField
      label="Y"
      hint="giro"
      :value="product.rotateY"
      :min="LIMITS.productRotate[0]"
      :max="LIMITS.productRotate[1]"
      :step="0.5"
      unit="°"
      @update="setProduct('rotateY', $event, 2)"
    />
    <NumberField
      label="Z"
      hint="ladeo"
      :value="product.rotateZ"
      :min="LIMITS.productRotate[0]"
      :max="LIMITS.productRotate[1]"
      :step="0.5"
      unit="°"
      @update="setProduct('rotateZ', $event, 2)"
    />

    <h3>Escala</h3>
    <NumberField
      label="Uniforme"
      :value="product.scale"
      :min="0.5"
      :max="2"
      :step="0.005"
      :scale="100"
      unit="%"
      @update="setProduct('scale', $event)"
    />

    <p class="row row--buttons">
      <button type="button" data-editor="product-realign" @click="realignProduct()">
        {{ can.pedestal ? 'Realinear con el pedestal' : 'Volver a la pose de la zona' }}
      </button>
      <button type="button" data-editor="product-reset" @click="resetProduct()">Restablecer</button>
    </p>

    <template v-if="can.backdrop && defaults">
      <h3>Fondo y apoyo</h3>
      <NumberField
        label="Encuadre X"
        :value="backdropValue('focusX')"
        :min="LIMITS.focus[0]"
        :max="LIMITS.focus[1]"
        :step="0.005"
        @update="setBackdrop('focusX', $event)"
      />
      <NumberField
        label="Encuadre Y"
        :value="backdropValue('focusY')"
        :min="LIMITS.focus[0]"
        :max="LIMITS.focus[1]"
        :step="0.005"
        @update="setBackdrop('focusY', $event)"
      />
      <NumberField
        label="Zoom"
        :value="backdropValue('zoom')"
        :min="LIMITS.zoom[0]"
        :max="2"
        :step="0.005"
        :scale="100"
        unit="%"
        @update="setBackdrop('zoom', $event)"
      />
      <NumberField
        label="Apoyo X"
        hint="en la foto"
        :value="backdropValue('contactX')"
        :min="0.3"
        :max="0.7"
        :step="0.001"
        @update="setBackdrop('contactX', $event)"
      />
      <NumberField
        label="Apoyo Y"
        hint="superficie"
        :value="backdropValue('contactY')"
        :min="0.4"
        :max="0.8"
        :step="0.001"
        @update="setBackdrop('contactY', $event)"
      />
      <NumberField
        label="Sombra"
        :value="backdropValue('shadow')"
        :min="LIMITS.shadowAmount[0]"
        :max="2"
        :step="0.01"
        :scale="100"
        unit="%"
        @update="setBackdrop('shadow', $event)"
      />
      <p class="row row--buttons">
        <button type="button" data-editor="backdrop-reset" @click="resetBackdrop()">
          Encuadre original
        </button>
      </p>
    </template>
  </section>
</template>
