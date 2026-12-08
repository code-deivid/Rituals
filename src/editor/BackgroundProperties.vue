<script setup lang="ts">
/**
 * DEVELOPMENT TOOL — the photographic background of a zone without pedestal
 * (zone ingredients), in the Scene Editor.
 *
 * - Photograph, light, text colours, scrim and light pool: the composition's
 *   `background`, the same on every screen class.
 * - Position and scale of the picture: `staging[…].backdrop` (focusX, focusY,
 *   zoom), per screen class, with the usual inheritance.
 *
 * Only photographs found by the image pipeline can be chosen (never a path
 * typed by hand): put the file in public/images/scenes/<collection>/ as
 * ingredients.webp or ingredients-<name>.webp and press «Buscar fotografías».
 */
import { computed } from 'vue'
import { LIMITS, type BackdropFraming, type ZoneBackground } from '@/experience/compositionSchema'
import { ownPhoto } from '@/experience/zoneBackground'
import NumberField from './NumberField.vue'
import {
  BREAKPOINT_LABELS,
  availableBackgrounds,
  breakpoint,
  capabilities,
  currentBackground,
  currentDocument,
  currentStaging,
  editor,
  inheritStaging,
  resetBackdrop,
  resetBackground,
  round,
  scanBackgrounds,
  stagingInheritance,
  updateBackdrop,
  updateBackground,
} from './store'

const AUTO = '@auto'
const NONE = '@none'

const background = computed(() => currentBackground())
const photos = computed(() => availableBackgrounds())
const own = computed(() => ownPhoto(editor.collection, editor.zone))
/** The composition sets its own background (otherwise: automatic). */
const custom = computed(() => Boolean(currentDocument()?.composition.background))
const shown = computed(() => capabilities().backdrop)
const backdrop = computed(() => currentStaging().backdrop)
const inherits = computed(() => stagingInheritance())

const fileName = (src: string) => src.split('/').pop() ?? src

const choice = computed(() => {
  if (!custom.value) return AUTO
  return background.value?.src ?? NONE
})

const autoLabel = computed(() =>
  own.value
    ? `Automática: ${fileName(own.value)}`
    : `Automática: fondo negro (no hay ${editor.zone}.webp)`,
)

/** The chosen file is gone from the manifest: the zone shows the black stage. */
const missing = computed(() => {
  const src = background.value?.src
  return Boolean(custom.value && src && !photos.value.includes(src))
})

function choose(value: string) {
  if (value === AUTO) resetBackground()
  else updateBackground({ src: value === NONE ? null : value }, 'background:src')
}

function framingValue(key: 'focusX' | 'focusY' | 'zoom'): number {
  return backdrop.value[key] ?? (key === 'zoom' ? 1 : 0.5)
}

function setFraming(key: keyof BackdropFraming, value: number) {
  updateBackdrop({ [key]: round(value, 4) })
}

function setLight(key: keyof ZoneBackground['lighting'], value: number | string) {
  updateBackground({
    lighting: { [key]: typeof value === 'number' ? round(value, 3) : value },
  })
}

function setPalette(key: keyof ZoneBackground['palette'], value: string) {
  updateBackground({ palette: { [key]: value } })
}

const COLOR = /^(?:#[0-9a-f]{3,8}|rgba?\([0-9 .,%/]+\))$/i
function setColor(event: Event, apply: (value: string) => void) {
  const input = event.target as HTMLInputElement
  const value = input.value.trim()
  if (COLOR.test(value)) apply(value)
  else input.value = input.defaultValue
}
</script>

<template>
  <section class="panel__section props" data-editor="background-properties">
    <h2>Fondo de la zona</h2>
    <p class="panel__note">
      Fotografía sin pedestal: el producto conserva la pose de la zona. Sin fotografía, la zona
      mantiene el fondo negro.
    </p>

    <label class="row">
      <span>Fotografía</span>
      <select
        :value="choice"
        data-editor="background-photo"
        @change="choose(($event.target as HTMLSelectElement).value)"
      >
        <option :value="AUTO">{{ autoLabel }}</option>
        <option :value="NONE">Fondo negro</option>
        <option v-for="src in photos" :key="src" :value="src">{{ fileName(src) }}</option>
      </select>
    </label>
    <p v-if="missing" class="panel__note is-error">
      {{ fileName(background?.src ?? '') }} no está en el manifiesto: se muestra el fondo negro.
      Pulsa «Buscar fotografías».
    </p>
    <p class="row row--buttons">
      <button type="button" data-editor="background-scan" @click="scanBackgrounds()">
        Buscar fotografías
      </button>
      <button v-if="custom" type="button" data-editor="background-reset" @click="resetBackground()">
        Restablecer
      </button>
    </p>
    <p class="panel__note">
      Archivos en <code>public/images/scenes/{{ editor.collection }}/</code>:
      <code>{{ editor.zone }}.webp</code> (automática) o <code>{{ editor.zone }}-nombre.webp</code>.
      «Buscar fotografías» genera sus variantes optimizadas.
    </p>

    <template v-if="shown && background">
      <h3>Encuadre · {{ BREAKPOINT_LABELS[breakpoint()] }}</h3>
      <p v-if="inherits" class="panel__note">
        Hereda de {{ BREAKPOINT_LABELS[inherits] }}. El primer cambio crea una versión propia.
      </p>
      <p v-else-if="breakpoint() !== 'desktop'" class="panel__note">
        Versión propia.
        <button type="button" class="link" @click="inheritStaging()">Volver a heredar</button>
      </p>
      <NumberField
        label="Posición X"
        hint="parte visible"
        :value="framingValue('focusX')"
        :min="LIMITS.focus[0]"
        :max="LIMITS.focus[1]"
        :step="0.005"
        @update="setFraming('focusX', $event)"
      />
      <NumberField
        label="Posición Y"
        hint="parte visible"
        :value="framingValue('focusY')"
        :min="LIMITS.focus[0]"
        :max="LIMITS.focus[1]"
        :step="0.005"
        @update="setFraming('focusY', $event)"
      />
      <NumberField
        label="Escala"
        hint="sobre cubrir"
        :value="framingValue('zoom')"
        :min="LIMITS.zoom[0]"
        :max="2"
        :step="0.005"
        :scale="100"
        unit="%"
        @update="setFraming('zoom', $event)"
      />
      <p class="row row--buttons">
        <button type="button" data-editor="background-framing-reset" @click="resetBackdrop()">
          Encuadre original
        </button>
      </p>

      <h3>Iluminación del producto</h3>
      <NumberField
        label="Exposición"
        :value="background.lighting.exposure"
        :min="LIMITS.exposure[0]"
        :max="1.6"
        :step="0.01"
        @update="setLight('exposure', $event)"
      />
      <NumberField
        label="Luz principal"
        :value="background.lighting.key"
        :min="0"
        :max="2"
        :step="0.01"
        @update="setLight('key', $event)"
      />
      <NumberField
        label="Contraluces"
        :value="background.lighting.rim"
        :min="0"
        :max="2"
        :step="0.01"
        @update="setLight('rim', $event)"
      />
      <NumberField
        label="Acento"
        :value="background.lighting.accentIntensity"
        :min="0"
        :max="2"
        :step="0.01"
        @update="setLight('accentIntensity', $event)"
      />
      <label class="row">
        <span>Color principal</span>
        <input
          :key="background.lighting.keyTint"
          :value="background.lighting.keyTint"
          data-editor="background-key-tint"
          @change="setColor($event, (value) => setLight('keyTint', value))"
        />
      </label>
      <label class="row">
        <span>Color contraluz</span>
        <input
          :key="background.lighting.rimTint"
          :value="background.lighting.rimTint"
          @change="setColor($event, (value) => setLight('rimTint', value))"
        />
      </label>
      <NumberField
        label="Resplandor"
        hint="luz bajo el producto"
        :value="background.glow"
        :min="LIMITS.glow[0]"
        :max="LIMITS.glow[1]"
        :step="0.01"
        :scale="100"
        unit="%"
        @update="updateBackground({ glow: round($event, 3) })"
      />

      <h3>Textos</h3>
      <NumberField
        label="Velo"
        hint="oscurece tras los textos"
        :value="background.scrim"
        :min="LIMITS.scrim[0]"
        :max="LIMITS.scrim[1]"
        :step="0.01"
        :scale="100"
        unit="%"
        @update="updateBackground({ scrim: round($event, 3) })"
      />
      <label class="row">
        <span>Texto</span>
        <input
          :key="background.palette.text"
          :value="background.palette.text"
          @change="setColor($event, (value) => setPalette('text', value))"
        />
      </label>
      <label class="row">
        <span>Secundario</span>
        <input
          :key="background.palette.muted"
          :value="background.palette.muted"
          @change="setColor($event, (value) => setPalette('muted', value))"
        />
      </label>
      <label class="row">
        <span>Acento</span>
        <input
          :key="background.palette.accent"
          :value="background.palette.accent"
          @change="setColor($event, (value) => setPalette('accent', value))"
        />
      </label>
      <p class="panel__note">
        Los elementos decorativos con parallax se añaden desde la Biblioteca, como en las demás
        escenas.
      </p>
    </template>
  </section>
</template>
