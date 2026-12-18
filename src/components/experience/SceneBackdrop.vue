<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import type { CoverRect, SceneAnchor } from '@/experience/choreography'
import { lookLayers } from '@/experience/backdropLook'
import type { BackdropLook } from '@/experience/compositionSchema'
import { contactShadow, type ShadowBox } from '@/experience/contactShadow'
import { previewOf } from '@/experience/imageSizes'
import { choosePhotoFile } from '@/experience/photoVariants'
import { isDarkInk } from '@/experience/sceneInk'
import type { ExperienceScene, SceneFraming, SceneImage } from '@/types/experience'

/**
 * Background of the final scene, drawn behind the WebGL canvas.
 *
 * It is laid out with the same cover rectangle (`coverRect`) that places the
 * product on the pedestal, so picture and product line up at every resolution.
 *
 * - With a photograph (`image`), the photograph is shown. It contains the
 *   empty pedestal; the 3D product stands on it.
 * - Without one, a provisional set is drawn in CSS: a dark warm wall, a soft
 *   beam of light, the table line and a vignette. The pedestal is then drawn in
 *   3D (ScenePedestal). No file is requested.
 * - Without WebGL (`drawPedestal`), the provisional pedestal is drawn here in
 *   CSS, under the fallback silhouette.
 *
 * The contact shadow is drawn here too, over the picture and under the
 * product: an occlusion line where the base meets the surface and a soft cast
 * shadow away from the light, both flattened with the perspective of the
 * pedestal's top (`surfaceRatio`). It appears as the product lands: the
 * choreography sets the opacity of the `[data-contact]` elements (0–1).
 *
 * A background without pedestal (`scene.pedestal === false`, zone
 * ingredients) draws its photograph from the optimised variants
 * (`scene.photo`: the portrait one when it covers the screen, else the
 * landscape one, else the source if a variant fails), a scrim behind the texts
 * and no contact shadow. The picture fades in once decoded, never pops in.
 * A scene with a pedestal may also set a scrim (Yozakura's closing: the words
 * over the blossom of the night garden); Ayurveda's scenes have none.
 */
const props = withDefaults(
  defineProps<{
    scene: ExperienceScene
    image: SceneImage | null
    framing: SceneFraming
    rect: CoverRect
    drawPedestal?: boolean
    anchor: SceneAnchor
    productWidth: number
    viewport: { width: number; height: number }
    narrow: boolean
    /** Look of the photograph only (Scene Editor, per screen class): neutral when absent. */
    look?: BackdropLook | null
    /**
     * Whether the photograph may be requested now (Phase 4.5: the ritual loads
     * its zones in order). Absent: at once.
     */
    load?: boolean
    /**
     * Whether the light preview may be requested now (Phase 4.5.1: one zone
     * ahead of the real pictures). Null: together with the photograph.
     */
    preview?: boolean | null
  }>(),
  { load: true, look: null, preview: null },
)

const emit = defineEmits<{
  /** The photograph is decoded (or there is none to wait for, or every file failed). */
  ready: []
  /** Something can stand for the photograph: its preview or itself is decoded (or neither exists). */
  previewReady: []
}>()

/** Filter and overlays of the photograph's look (none when neutral). */
const layers = computed(() => lookLayers(props.look))

const hasPedestal = computed(() => props.scene.pedestal !== false)

/** Strength of the veil behind the texts on this orientation (0: none). */
const scrim = computed(() => {
  const value = props.scene.scrim
  if (value === undefined) return 0
  return typeof value === 'number' ? value : props.narrow ? value.narrow : value.wide
})
/** Dark words over a bright photograph get an ivory veil instead of a dark one. */
const lightVeil = computed(() => isDarkInk(props.scene.palette.text))

/** Files of the photograph that failed to load (the next candidate is used). */
const failed = ref(new Set<string>())
const loaded = ref(false)
const file = computed(() =>
  props.scene.photo
    ? choosePhotoFile(props.scene.photo, props.rect, props.viewport, props.narrow, failed.value)
    : null,
)
const deferred = computed(() => !props.load)
watch(
  () => file.value?.src,
  () => {
    loaded.value = false
  },
)

// --- Phase 4.5.1: the light preview, under the photograph until it has faded in. ---

const previewSrc = computed(() => (file.value ? previewOf(file.value) : null))
const previewAllowed = computed(() => props.preview ?? props.load)
const previewDecoded = ref(false)
/** Removed once the photograph has faded in over it (frees its memory). */
const previewDone = ref(false)
let previewTimer = 0
watch(previewSrc, () => {
  previewDecoded.value = false
  previewDone.value = false
})
watch(loaded, (value) => {
  window.clearTimeout(previewTimer)
  if (value) {
    previewTimer = window.setTimeout(() => {
      previewDone.value = true
    }, 700)
  } else previewDone.value = false
})
onBeforeUnmount(() => {
  window.clearTimeout(previewTimer)
})
const showPreview = computed(
  () => Boolean(previewSrc.value) && previewAllowed.value && !previewDone.value,
)

async function handlePreviewLoad(event: Event) {
  await (event.target as HTMLImageElement).decode().catch(() => undefined)
  previewDecoded.value = true
}

watch(
  () =>
    (previewAllowed.value || !deferred.value) &&
    (previewDecoded.value || loaded.value || !previewSrc.value || !file.value),
  (ready) => {
    if (ready) emit('previewReady')
  },
  { immediate: true },
)

/** Ready when decoded, or with nothing to load (no photograph, or every file failed). */
watch(
  () => !deferred.value && (loaded.value || !file.value || !props.scene.photo),
  (ready) => {
    if (ready) emit('ready')
  },
  { immediate: true },
)

async function handleLoad(event: Event) {
  const image = event.target as HTMLImageElement
  try {
    await image.decode()
  } catch {
    // Already decoded, or not decodable here: show it anyway.
  }
  loaded.value = true
}

function handleError(event: Event, src: string) {
  // The file that failed may be one of the copies in `srcset`: neither is tried again.
  const current = (event.target as HTMLImageElement).currentSrc
  const next = new Set(failed.value).add(src)
  if (current) next.add(new URL(current, window.location.href).pathname)
  failed.value = next
}

const shadowStyles = computed(() => {
  const { anchor, productWidth: width } = props
  const { occlusion, cast } = contactShadow(
    {
      x: anchor.x,
      y: anchor.y,
      width,
      surfaceRatio: props.framing.surfaceRatio,
      lift: anchor.lift,
      lean: anchor.lean,
      amount: anchor.shadowAmount,
    },
    props.scene.shadow,
  )
  const style = (box: ShadowBox) => ({
    left: `${box.left.toFixed(1)}px`,
    top: `${box.top.toFixed(1)}px`,
    width: `${box.width.toFixed(1)}px`,
    height: `${box.height.toFixed(1)}px`,
    '--strength': box.strength.toFixed(3),
    '--blur': `${box.blur.toFixed(1)}px`,
  })
  return { occlusion: style(occlusion), cast: style(cast) }
})

const frameStyle = computed(() => ({
  left: `${props.rect.left}px`,
  top: `${props.rect.top}px`,
  width: `${props.rect.width}px`,
  height: `${props.rect.height}px`,
  '--horizon': `${props.framing.horizon * 100}%`,
  '--contact-x': `${props.framing.contactX * 100}%`,
  '--contact-y': `${props.framing.contactY * 100}%`,
  '--wall': props.scene.provisional.wall,
  '--wall-light': props.scene.provisional.wallLight,
  '--table': props.scene.provisional.table,
  '--beam': props.scene.provisional.beam,
  '--wood': props.scene.provisional.wood,
  '--pedestal-width': `${props.framing.pedestalWidth * 100}%`,
}))
</script>

<template>
  <div class="backdrop__frame" :style="frameStyle">
    <img
      v-if="file && showPreview"
      :key="`preview:${previewSrc}`"
      class="backdrop__photo backdrop__photo--variant backdrop__photo--preview"
      :class="{ 'is-loaded': previewDecoded }"
      :src="previewSrc ?? undefined"
      :width="file.width"
      :height="file.height"
      :style="{ ...file.box, objectFit: file.fit, filter: layers.filter }"
      alt=""
      decoding="async"
      data-preview
      fetchpriority="high"
      @load="handlePreviewLoad"
      @error="previewDone = true"
    />
    <img
      v-if="file && !deferred"
      :key="file.src"
      class="backdrop__photo backdrop__photo--variant"
      :class="{ 'is-loaded': loaded }"
      :src="file.src"
      :srcset="file.srcset"
      :sizes="file.srcset ? `${Math.round(rect.width)}px` : undefined"
      :width="file.width"
      :height="file.height"
      :style="{ ...file.box, objectFit: file.fit, filter: layers.filter }"
      :data-file="file.src"
      alt=""
      decoding="async"
      @load="handleLoad"
      @error="handleError($event, file.src)"
    />
    <img
      v-else-if="image && !scene.photo"
      class="backdrop__photo"
      :style="{ filter: layers.filter }"
      :src="image.src"
      :srcset="image.srcset"
      :width="image.width"
      :height="image.height"
      alt=""
      decoding="async"
    />
    <template v-else-if="!scene.photo">
      <div class="backdrop__wall" />
      <div class="backdrop__beam" />
      <div class="backdrop__table" />
      <div class="backdrop__vignette" />
    </template>
    <div v-if="drawPedestal && !image && hasPedestal" class="backdrop__pedestal" />
    <!-- The look of the photograph (temperature, veil): inside its frame, under everything else. -->
    <div
      v-if="layers.temperature"
      class="backdrop__tint"
      data-look="temperature"
      :style="{ background: layers.temperature.color, opacity: layers.temperature.opacity }"
    />
    <div
      v-if="layers.veil"
      class="backdrop__veil"
      data-look="veil"
      :style="{ background: layers.veil.color, opacity: layers.veil.opacity }"
    />
  </div>
  <!-- Legibility of the texts over a background: darker at the top, where they sit. -->
  <div
    v-if="scrim"
    class="backdrop__scrim"
    :class="{ 'backdrop__scrim--light': lightVeil }"
    :style="{ '--scrim': scrim }"
  />
  <template v-if="hasPedestal">
    <div class="backdrop__shadow backdrop__shadow--cast" :style="shadowStyles.cast" data-contact />
    <div
      class="backdrop__shadow backdrop__shadow--occlusion"
      :style="shadowStyles.occlusion"
      data-contact
    />
  </template>
</template>

<style scoped lang="scss">
.backdrop__frame {
  position: absolute;
  overflow: hidden;
}

.backdrop__photo {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}

// A variant covers its own crop of the source rectangle (`box`).
.backdrop__photo--variant {
  inset: auto;
  max-width: none;
  opacity: 0;
  transition: opacity 0.5s var(--ease-fade);

  &.is-loaded {
    opacity: 1;
  }
}

// The light preview (Phase 4.5.1) fades in quickly: the photograph then fades in over it.
.backdrop__photo--preview {
  transition-duration: 0.25s;
}

.backdrop__tint,
.backdrop__veil {
  position: absolute;
  inset: 0;
  pointer-events: none;
}

.backdrop__tint {
  mix-blend-mode: soft-light;
}

.backdrop__scrim {
  position: absolute;
  inset: 0;
  background: linear-gradient(
    to bottom,
    rgb(0 0 0 / calc(var(--scrim) * 100%)) 0%,
    rgb(0 0 0 / calc(var(--scrim) * 70%)) 35%,
    rgb(0 0 0 / calc(var(--scrim) * 20%)) 65%,
    transparent 100%
  );

  &--light {
    background: linear-gradient(
      to bottom,
      rgb(252 244 240 / calc(var(--scrim) * 100%)) 0%,
      rgb(252 244 240 / calc(var(--scrim) * 70%)) 35%,
      rgb(252 244 240 / calc(var(--scrim) * 20%)) 65%,
      transparent 100%
    );
  }
}

// ---------- Contact shadow ----------

.backdrop__shadow {
  position: absolute;
  // Set by the choreography as the product lands.
  opacity: 0;
  mix-blend-mode: multiply;
}

.backdrop__shadow--cast {
  background: radial-gradient(
    closest-side,
    rgb(0 0 0 / calc(var(--strength) * 100%)) 0%,
    rgb(0 0 0 / calc(var(--strength) * 55%)) 45%,
    transparent 100%
  );
  filter: blur(var(--blur, 6px));
}

// Where the base meets the wood: dense and tight, mostly hidden by the jar.
.backdrop__shadow--occlusion {
  background: radial-gradient(
    closest-side,
    rgb(0 0 0 / calc(var(--strength) * 100%)) 72%,
    transparent 100%
  );
  filter: blur(var(--blur, 1.5px));
}

// ---------- Provisional set ----------

.backdrop__wall {
  position: absolute;
  inset: 0;
  background:
    radial-gradient(
      ellipse 60% 55% at var(--contact-x) 46%,
      color-mix(in srgb, var(--wall-light) 70%, transparent) 0%,
      transparent 70%
    ),
    linear-gradient(
      to bottom,
      var(--wall) 0%,
      color-mix(in srgb, var(--wall-light) 45%, var(--wall)) 100%
    );
}

// A soft beam of light falling from the upper right onto the table.
.backdrop__beam {
  position: absolute;
  left: 52%;
  top: -10%;
  width: 22%;
  height: 120%;
  background: linear-gradient(
    to bottom,
    transparent 0%,
    color-mix(in srgb, var(--beam) 16%, transparent) 45%,
    color-mix(in srgb, var(--beam) 6%, transparent) 85%,
    transparent 100%
  );
  filter: blur(28px);
  transform: rotate(28deg);
  transform-origin: top center;
  mix-blend-mode: screen;
}

.backdrop__table {
  position: absolute;
  inset: var(--horizon) 0 0;
  background:
    radial-gradient(
      ellipse 45% 40% at var(--contact-x) 18%,
      color-mix(in srgb, var(--beam) 22%, transparent) 0%,
      transparent 75%
    ),
    linear-gradient(
      to bottom,
      color-mix(in srgb, var(--table) 100%, #fff 6%) 0%,
      var(--table) 30%,
      color-mix(in srgb, var(--table) 55%, #000) 100%
    );
  box-shadow: 0 -1px 0 color-mix(in srgb, var(--beam) 18%, transparent);
}

// Without WebGL: a flat wooden disc whose top centre is the contact point.
.backdrop__pedestal {
  position: absolute;
  left: var(--contact-x);
  top: var(--contact-y);
  width: var(--pedestal-width);
  aspect-ratio: 1 / 0.36;
  translate: -50% -14%;
  border-radius: 50% / 40%;
  background:
    radial-gradient(
      ellipse 50% 38% at 50% 14%,
      color-mix(in srgb, var(--wood) 80%, #fff 12%) 0 98%,
      transparent 100%
    ),
    linear-gradient(to bottom, var(--wood), color-mix(in srgb, var(--wood) 50%, #000));
  box-shadow: 0 18px 40px rgb(0 0 0 / 45%);
}

.backdrop__vignette {
  position: absolute;
  inset: 0;
  background: radial-gradient(ellipse 85% 80% at 50% 55%, transparent 55%, rgb(0 0 0 / 55%) 100%);
}
</style>
