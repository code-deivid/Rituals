<script setup lang="ts">
/**
 * DEVELOPMENT TOOL — the background photograph of the zone being edited, in
 * every zone (carousel, ingredients, properties, closing), Scene Editor.
 *
 * - «Fondo y encuadre»: which file this screen class draws and the position
 *   and zoom of the picture (`staging[…].backdrop`: focusX, focusY, zoom).
 *   The picture always keeps its proportions (`cover` plus zoom).
 * - «Ajustes visuales del fondo»: brightness, contrast, saturation,
 *   temperature and a veil (`staging[…].look`), on the photograph only, never
 *   on the 3D product, the decor or the texts. Neutral = absent from the file.
 * - Zone ingredients only: the photograph itself (`background.src`), its text
 *   colours and the veil behind the texts. The light on the 3D product is in
 *   the product's own panel («Iluminación del producto 3D»).
 *
 * Every value belongs to this collection, zone and screen class only.
 *
 * Only photographs found by the image pipeline can be chosen (never a path
 * typed by hand): put the file in public/images/scenes/<collection>/ as
 * ingredients.webp or ingredients-<name>.webp and press «Buscar fotografías».
 */
import { computed, onBeforeUnmount, ref } from 'vue'
import {
  BREAKPOINTS,
  LIMITS,
  type BackdropFraming,
  type BackdropLook,
  type Breakpoint,
  type ZoneBackground,
} from '@/experience/compositionSchema'
import { ownPhoto } from '@/experience/zoneBackground'
import NumberField from './NumberField.vue'
import {
  BREAKPOINT_LABELS,
  availableBackgrounds,
  breakpoint,
  capabilities,
  copyStagingFrom,
  currentBackground,
  currentDocument,
  currentFramingDefaults,
  currentLook,
  currentMobilePicture,
  currentStaging,
  editor,
  frameApi,
  resetBackdrop,
  resetBackground,
  resetLook,
  round,
  scanBackgrounds,
  stagingInheritance,
  updateBackdrop,
  updateBackground,
  updateLook,
} from './store'

const AUTO = '@auto'
const NONE = '@none'

const can = computed(() => capabilities())
const background = computed(() => (can.value.background ? currentBackground() : null))
const photos = computed(() => availableBackgrounds())
const own = computed(() => ownPhoto(editor.collection, editor.zone))
/** The composition sets its own background (otherwise: automatic). */
const custom = computed(() => Boolean(currentDocument()?.composition.background))
const shown = computed(() => can.value.backdrop)
const backdrop = computed(() => currentStaging().backdrop)
const defaults = computed(() => currentFramingDefaults())
const look = computed(() => currentLook())
const picture = computed(() => currentMobilePicture())
const others = computed(() => BREAKPOINTS.filter((entry) => entry !== breakpoint()))
/** The screen class whose framing and look this one shows until edited, if any. */
const inherited = computed(() => stagingInheritance())
const fileName = (src: string) => src.split('/').pop() ?? src

/** The file the scene draws right now (asked to the page in the viewport). */
const drawn = ref<string | null>(null)
const poll = window.setInterval(() => {
  drawn.value = frameApi()?.photoFile() ?? null
}, 500)
onBeforeUnmount(() => {
  window.clearInterval(poll)
})
const drawnLabel = computed(() => {
  const src = drawn.value
  if (!src) return '—'
  const parts = src.split('/')
  const name = parts.pop() ?? src
  const folder = parts.pop() ?? ''
  const isCustom = picture.value?.src === src
  return `${folder}/${name}${isCustom ? ' · personalizado' : ''}`
})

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
  return backdrop.value[key] ?? defaults.value?.[key] ?? (key === 'zoom' ? 1 : 0.5)
}
function setFraming(key: keyof BackdropFraming, value: number) {
  updateBackdrop({ [key]: round(value, 4) })
}
const framed = computed(
  () =>
    backdrop.value.focusX !== null ||
    backdrop.value.focusY !== null ||
    backdrop.value.zoom !== null,
)
const adjusted = computed(() => Boolean(currentStaging().look))
function setLook(key: keyof BackdropLook, value: number | string) {
  updateLook({ [key]: typeof value === 'number' ? round(value, 3) : value })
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
function copyFrom(source: Breakpoint) {
  copyStagingFrom(source)
}
</script>

<template>
  <section class="panel__section props" data-editor="background-properties">
    <h2>Fondo · {{ BREAKPOINT_LABELS[breakpoint()] }}</h2>
    <p v-if="shown" class="panel__note" data-editor="background-device-note">
      <template v-if="inherited">
        Muestra el encuadre y los ajustes de {{ BREAKPOINT_LABELS[inherited] }} hasta que edites:
        entonces {{ BREAKPOINT_LABELS[breakpoint()] }} tendrá los suyos.
      </template>
      <template v-else
        >Encuadre y ajustes propios de {{ BREAKPOINT_LABELS[breakpoint()] }}.</template
      >
    </p>

    <template v-if="can.background">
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
        <button
          v-if="custom"
          type="button"
          data-editor="background-reset"
          @click="resetBackground()"
        >
          Restablecer
        </button>
      </p>
    </template>

    <p v-if="!shown" class="panel__note">Esta zona no tiene fotografía de fondo.</p>

    <template v-if="shown">
      <h3>Fondo y encuadre</h3>
      <p class="panel__note" data-editor="background-file">
        Archivo en pantalla: <code>{{ drawnLabel }}</code>
        <template v-if="breakpoint() === 'mobile' && picture">
          <br />Fondo móvil propio ({{ picture.width }} × {{ picture.height }}): las posiciones de
          Móvil se miden sobre él.
        </template>
      </p>
      <NumberField
        label="Posición X"
        hint="izquierda ↔ derecha"
        :value="framingValue('focusX')"
        :min="LIMITS.focus[0]"
        :max="LIMITS.focus[1]"
        :step="0.005"
        @update="setFraming('focusX', $event)"
      />
      <NumberField
        label="Posición Y"
        hint="arriba ↔ abajo"
        :value="framingValue('focusY')"
        :min="LIMITS.focus[0]"
        :max="LIMITS.focus[1]"
        :step="0.005"
        @update="setFraming('focusY', $event)"
      />
      <NumberField
        label="Zoom"
        hint="100 % = cubre justo"
        :value="framingValue('zoom')"
        :min="LIMITS.zoom[0]"
        :max="2"
        :step="0.005"
        :scale="100"
        unit="%"
        @update="setFraming('zoom', $event)"
      />
      <p class="panel__note">
        La foto nunca se deforma: siempre cubre la pantalla. Si un eje no se mueve es que no sobra
        foto en esa dirección; sube el zoom para poder desplazarla.
      </p>
      <p class="row row--buttons">
        <button
          type="button"
          :disabled="!framed"
          data-editor="background-framing-reset"
          @click="resetBackdrop()"
        >
          Encuadre original
        </button>
      </p>

      <h3>Ajustes visuales del fondo</h3>
      <p class="panel__note">
        Solo la fotografía: no cambian el producto, la decoración ni los textos.
      </p>
      <NumberField
        label="Brillo"
        :value="look.brightness"
        :min="0.3"
        :max="1.7"
        :step="0.01"
        :scale="100"
        unit="%"
        @update="setLook('brightness', $event)"
      />
      <NumberField
        label="Contraste"
        :value="look.contrast"
        :min="0.5"
        :max="1.5"
        :step="0.01"
        :scale="100"
        unit="%"
        @update="setLook('contrast', $event)"
      />
      <NumberField
        label="Saturación"
        :value="look.saturation"
        :min="0"
        :max="2"
        :step="0.01"
        :scale="100"
        unit="%"
        @update="setLook('saturation', $event)"
      />
      <NumberField
        label="Temperatura"
        hint="− fría · + cálida"
        :value="look.temperature"
        :min="LIMITS.temperature[0]"
        :max="LIMITS.temperature[1]"
        :step="0.01"
        :scale="100"
        @update="setLook('temperature', $event)"
      />
      <NumberField
        label="Velo"
        hint="color de encima"
        :value="look.veil"
        :min="LIMITS.veil[0]"
        :max="0.9"
        :step="0.01"
        :scale="100"
        unit="%"
        @update="setLook('veil', $event)"
      />
      <label class="row">
        <span>Color del velo</span>
        <span class="row__pair">
          <input
            :key="look.veilColor"
            :value="look.veilColor"
            data-editor="look-veil-color"
            @change="setColor($event, (value) => setLook('veilColor', value))"
          />
          <input
            type="color"
            class="swatch"
            :value="/^#[0-9a-f]{6}$/i.test(look.veilColor) ? look.veilColor : '#000000'"
            aria-label="Elegir el color del velo"
            @input="setLook('veilColor', ($event.target as HTMLInputElement).value)"
          />
        </span>
      </label>
      <p class="row row--buttons">
        <button type="button" :disabled="!adjusted" data-editor="look-reset" @click="resetLook()">
          Ajustes neutros
        </button>
      </p>
      <h3>Desde otro dispositivo</h3>
      <p class="row row--buttons">
        <button
          v-for="source in others"
          :key="source"
          type="button"
          :data-editor="`copy-staging-${source}`"
          :title="`Copia una vez el encuadre, los ajustes y el producto de ${BREAKPOINT_LABELS[source]}`"
          @click="copyFrom(source)"
        >
          Copiar encuadre y producto de {{ BREAKPOINT_LABELS[source] }}
        </button>
      </p>
    </template>

    <template v-if="background">
      <h3>Textos</h3>
      <NumberField
        label="Velo de textos"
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
        Archivos en <code>public/images/scenes/{{ editor.collection }}/</code>:
        <code>{{ editor.zone }}.webp</code> (automática) o
        <code>{{ editor.zone }}-nombre.webp</code>. La iluminación del producto 3D está en su propio
        panel.
      </p>
    </template>
  </section>
</template>
