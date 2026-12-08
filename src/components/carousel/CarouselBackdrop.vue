<script setup lang="ts">
/**
 * Photographic settings of the home carousel, drawn in HTML behind the single
 * WebGL canvas (never as textures).
 *
 * The carousel's continuous position drives everything, on the frames the 3D
 * carousel renders (`onMotion`), by direct style writes: no Vue state changes
 * per frame.
 * - Between two collections the incoming photograph fades in over the
 *   outgoing one, which stays fully opaque underneath: never a black frame in
 *   between. A collection without a photograph is the black studio, so the
 *   photograph fades out over it.
 * - The fade happens in the middle of the glide, while the products cross, so
 *   the two pedestals (measured at nearly the same place) are never seen
 *   apart.
 * - The contact shadow follows the product that stands on the pedestal, and
 *   fades as it leaves.
 *
 * Only the active collection and its neighbours keep an <img> in the
 * document: the photograph of the initial collection loads alone and first
 * (high priority); the neighbours' are added once it has arrived, and the
 * rest are never requested until the carousel gets close to them.
 */
import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { useCarouselBridge } from '@/composables/useCarouselBridge'
import { contactShadow } from '@/experience/contactShadow'
import type { CarouselMetrics } from '@/three/carousel/carouselLayout'
import { computeProductPose, createPose } from '@/three/carousel/carouselLayout'
import {
  applyStage,
  poseBase,
  stageWeight,
  type CarouselStage,
} from '@/three/carousel/carouselStage'
import { isNarrowViewport } from '@/experience/choreography'
import type { Ritual } from '@/types/ritual'
import { wrap } from '@/utils/math'

const props = defineProps<{
  rituals: readonly Ritual[]
  /** Navigation target (whole index). */
  activeIndex: number
  metrics: CarouselMetrics
  /** Where each collection's pedestal is (by index; null without a setting). */
  stages: readonly (CarouselStage | null)[]
  /** A ritual experience is open: the setting leaves with the carousel. */
  focused: boolean
  /** No 3D carousel: the backdrop follows `activeIndex` with a CSS fade. */
  static: boolean
  reducedMotion: boolean
}>()

const count = computed(() => props.rituals.length)
const narrow = computed(() => isNarrowViewport(props.metrics.viewport))

/**
 * Collections near the centre (updated only when that set changes): the only
 * ones with an <img> in the document. A photograph joins one slot away (so it
 * is ready before it is seen) and leaves only two slots away, so gliding back
 * and forth never requests it again.
 */
const near = shallowRef<number[]>([])
function updateNear(position: number) {
  const n = count.value
  const centre = Math.round(position)
  const distance = (index: number) => Math.abs(((((index - position) % n) + n * 1.5) % n) - n / 2)
  const indices = new Set([wrap(centre, n), wrap(centre - 1, n), wrap(centre + 1, n)])
  indices.add(wrap(Math.floor(position), n))
  indices.add(wrap(Math.ceil(position), n))
  indices.add(wrap(props.activeIndex, n))
  for (const index of near.value) if (distance(index) <= 2.5) indices.add(index)
  const next = [...indices].filter((index) => props.rituals[index]?.carouselScene).sort()
  if (next.join() !== near.value.join()) near.value = next
}

const HIGH: 'high' | 'low' = 'high'
const LOW: 'high' | 'low' = 'low'
/** The collection the page opened on gets the photograph first. */
const initialIndex = props.activeIndex

/** The first photograph has loaded (or failed): the neighbours may load. */
const primed = ref(false)
const primeTimer = window.setTimeout(() => (primed.value = true), 4000)
function prime() {
  window.clearTimeout(primeTimer)
  primed.value = true
}

const layers = computed(() =>
  near.value.flatMap((index) => {
    if (!primed.value && index !== initialIndex) return []
    const ritual = props.rituals[index]
    const scene = ritual?.carouselScene
    const stage = props.stages[index]
    if (!ritual || !scene || !stage) return []
    const image = narrow.value && scene.image.narrow ? scene.image.narrow : scene.image.wide
    const { rect } = stage
    return [
      {
        index,
        id: ritual.id,
        scene,
        image,
        frame: {
          left: `${rect.left.toFixed(1)}px`,
          top: `${rect.top.toFixed(1)}px`,
          width: `${rect.width.toFixed(1)}px`,
          height: `${rect.height.toFixed(1)}px`,
        },
        sizes: `${Math.ceil(rect.width)}px`,
        priority: index === initialIndex ? HIGH : LOW,
        scrim: scene.palette.scrim,
      },
    ]
  }),
)

const layerElements = new Map<number, HTMLElement>()
const layerRef = (index: number) => (element: unknown) => {
  if (element instanceof HTMLElement) layerElements.set(index, element)
  else layerElements.delete(index)
}

let lastPosition = props.activeIndex
const scratchPose = createPose()

/** One frame: photographs' opacity and order, and the shadow under the product. */
function paint(position: number) {
  lastPosition = position
  updateNear(position)
  const n = count.value
  const from = wrap(Math.floor(position), n)
  const to = wrap(Math.ceil(position), n)
  const mix = position - Math.floor(position)
  // The crossfade runs while the products cross, not at the ends of the glide.
  const t = Math.min(Math.max((mix - 0.15) / 0.7, 0), 1)
  const fade = t * t * (3 - 2 * t)

  for (const [index, element] of layerElements) {
    let opacity = 0
    let order = 0
    if (index === to && from !== to) {
      opacity = fade
      order = 2
    } else if (index === from) {
      // Over the black studio the photograph fades out instead.
      const toHasScene = Boolean(props.rituals[to]?.carouselScene)
      opacity = from === to || toHasScene ? 1 : 1 - fade
      order = 1
    }
    element.style.opacity = opacity.toFixed(4)
    element.style.zIndex = String(order)
    element.classList.toggle('is-idle', opacity <= 0)
    paintShadow(index, position, element)
  }
}

function paintShadow(index: number, position: number, layer: HTMLElement) {
  const stage = props.stages[index]
  const scene = props.rituals[index]?.carouselScene
  const cast = layer.querySelector<HTMLElement>('[data-shadow="cast"]')
  const occlusion = layer.querySelector<HTMLElement>('[data-shadow="occlusion"]')
  if (!stage || !scene || !cast || !occlusion) return
  const pose = computeProductPose(index, position, count.value, props.metrics, scratchPose)
  const weight = stageWeight(pose.distance)
  applyStage(pose, stage, weight)
  const base = poseBase(pose, scene.productAspect)
  const shadow = contactShadow(
    {
      x: base.x,
      y: base.y,
      width: base.width,
      surfaceRatio: stage.surfaceRatio,
      lift: stage.lift * weight,
      lean: stage.lean * weight,
      amount: stage.shadowAmount * weight,
    },
    scene.shadow,
  )
  for (const [element, box] of [
    [cast, shadow.cast],
    [occlusion, shadow.occlusion],
  ] as const) {
    element.style.left = `${box.left.toFixed(1)}px`
    element.style.top = `${box.top.toFixed(1)}px`
    element.style.width = `${box.width.toFixed(1)}px`
    element.style.height = `${box.height.toFixed(1)}px`
    element.style.setProperty('--strength', box.strength.toFixed(3))
    element.style.setProperty('--blur', `${box.blur.toFixed(1)}px`)
  }
}

// --- Driven by the 3D carousel, or by the index when there is none. ---

const bridge = useCarouselBridge()
let stopMotion: (() => void) | null = null

watch(
  () => (props.static ? null : bridge?.value),
  (carousel) => {
    stopMotion?.()
    stopMotion = carousel ? carousel.onMotion(paint) : null
  },
  { immediate: true },
)

watch(
  () => props.activeIndex,
  (index) => {
    if (props.static) paint(index)
  },
  { immediate: true },
)

// New layout (resize, editor): repaint at the last position once the layers exist.
watch(
  [() => props.stages, () => props.metrics, layers],
  () => {
    requestAnimationFrame(() => {
      paint(lastPosition)
    })
  },
  { flush: 'post' },
)

onBeforeUnmount(() => {
  window.clearTimeout(primeTimer)
  stopMotion?.()
})
</script>

<template>
  <Teleport to="body">
    <div
      class="carousel-backdrops"
      :class="{ 'is-focused': focused, 'is-static': static || reducedMotion }"
      aria-hidden="true"
    >
      <div
        v-for="layer in layers"
        :key="layer.id"
        :ref="layerRef(layer.index)"
        class="carousel-backdrop"
        :data-collection="layer.id"
        :style="{ '--scrim': layer.scrim }"
      >
        <div class="carousel-backdrop__frame" :style="layer.frame">
          <img
            class="carousel-backdrop__photo"
            :src="layer.image.src"
            :srcset="layer.image.srcset"
            :sizes="layer.sizes"
            :width="layer.image.width"
            :height="layer.image.height"
            :fetchpriority="layer.priority"
            decoding="async"
            draggable="false"
            alt=""
            @load="prime"
            @error="prime"
          />
        </div>
        <div class="carousel-backdrop__scrim" />
        <div class="carousel-backdrop__shadow is-cast" data-shadow="cast" />
        <div class="carousel-backdrop__shadow is-occlusion" data-shadow="occlusion" />
      </div>
    </div>
  </Teleport>
</template>

<style scoped lang="scss">
// Behind the canvas (z 1), over the night-black page.
.carousel-backdrops {
  position: fixed;
  inset: 0;
  z-index: 0;
  overflow: hidden;
  pointer-events: none;
  // Back from an experience: it returns underneath the leaving scene (drawn
  // after it, on top), quickly, so the cross-fade never dips to black.
  transition: opacity 0.7s var(--ease-fade);

  &.is-focused {
    opacity: 0;
    transition: opacity 1.2s var(--ease-fade);
  }
}

.carousel-backdrop {
  position: absolute;
  inset: 0;
  opacity: 0;
  will-change: opacity;

  .is-static & {
    transition: opacity 0.45s var(--ease-fade);
  }

  &.is-idle {
    visibility: hidden;
  }
}

.carousel-backdrop__frame {
  position: absolute;
  overflow: hidden;
}

.carousel-backdrop__photo {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  user-select: none;
}

// A soft darkening behind the title and the caption, so the words read on a
// light photograph without boxes. A static gradient: no filter, no blur.
.carousel-backdrop__scrim {
  position: absolute;
  inset: 0;
  background: linear-gradient(
    to bottom,
    rgb(20 10 6 / calc(var(--scrim) * 55%)) 0%,
    rgb(20 10 6 / 0%) 26%,
    rgb(20 10 6 / 0%) 52%,
    rgb(20 10 6 / calc(var(--scrim) * 70%)) 82%,
    rgb(20 10 6 / calc(var(--scrim) * 90%)) 100%
  );
}

.carousel-backdrop__shadow {
  position: absolute;
  mix-blend-mode: multiply;

  &.is-cast {
    background: radial-gradient(
      closest-side,
      rgb(0 0 0 / calc(var(--strength, 0) * 100%)) 0%,
      rgb(0 0 0 / calc(var(--strength, 0) * 55%)) 45%,
      transparent 100%
    );
    filter: blur(var(--blur, 6px));
  }

  &.is-occlusion {
    background: radial-gradient(
      closest-side,
      rgb(0 0 0 / calc(var(--strength, 0) * 100%)) 72%,
      transparent 100%
    );
    filter: blur(var(--blur, 1.5px));
  }
}

@media (prefers-reduced-motion: reduce) {
  .carousel-backdrops,
  .carousel-backdrops.is-focused {
    transition: opacity 0.3s linear;
  }
}
</style>
