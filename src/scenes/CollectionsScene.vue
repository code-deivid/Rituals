<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, useTemplateRef, watch, watchEffect } from 'vue'
import CarouselBackdrop from '@/components/carousel/CarouselBackdrop.vue'
import CarouselCaption from '@/components/carousel/CarouselCaption.vue'
import CarouselControls from '@/components/carousel/CarouselControls.vue'
import ProductFallback from '@/components/carousel/ProductFallback.vue'
import { useExperienceNavigation } from '@/composables/useExperienceNavigation'
import { useProductCarousel } from '@/composables/useProductCarousel'
import { useReducedMotion } from '@/composables/useReducedMotion'
import { INITIAL_RITUAL_ID, getRitualAt, getRitualIndex, rituals } from '@/data/rituals'
import { collectionTransition } from '@/experience/collectionTransition'
import { compositionOnDevice, devicePicture, sceneOnPicture } from '@/experience/devicePicture'
import { breakpointOf, devScene, getComposition } from '@/experience/sceneComposition'
import { computeProductPose } from '@/three/carousel/carouselLayout'
import {
  applyStage,
  carouselFraming,
  carouselStage,
  poseBase,
} from '@/three/carousel/carouselStage'

/**
 * The home of the experience: the collections carousel. It is never unmounted.
 * When a ritual opens (`focused`), its texts and controls fade away while the
 * 3D carousel hands its active product over to the experience.
 */
const props = defineProps<{ focused: boolean }>()

const reducedMotion = useReducedMotion()
const navigation = useExperienceNavigation()
const root = useTemplateRef<HTMLElement>('root')

const carousel = useProductCarousel({
  initialIndex: getRitualIndex(navigation.ritualId.value ?? INITIAL_RITUAL_ID),
  visible: ref(true),
  reducedMotion,
})

const ritual = computed(() => getRitualAt(carousel.activeIndex.value))
const previousRitual = computed(() => getRitualAt(carousel.activeIndex.value - 1))
const nextRitual = computed(() => getRitualAt(carousel.activeIndex.value + 1))

/**
 * Where each collection's pedestal is, from its photographic setting and its
 * staging (Scene Editor, zone «Carrusel»). Black-studio collections: null.
 */
watchEffect(() => {
  const { viewport, activeHeight } = carousel.metrics.value
  const breakpoint =
    import.meta.env.DEV && devScene?.breakpoint.value
      ? devScene.breakpoint.value
      : breakpointOf(viewport)
  carousel.stages.value = rituals.map((item) => {
    const scene = item.carouselScene
    if (!scene) return null
    const composition = getComposition(item.id, 'carousel')
    // Phones draw the collection's custom mobile picture, if the user made one.
    const picture = devicePicture(
      scene.photo,
      breakpoint,
      scene.framing.narrow,
      composition?.mobileFrame,
    )
    const framing = carouselFraming(scene, viewport)
    const staging = composition
      ? compositionOnDevice(composition, breakpoint, picture, framing.width / framing.height)
          .staging
      : null
    const shown = picture ? sceneOnPicture(scene, picture, viewport) : scene
    return carouselStage(shown, viewport, activeHeight, staging)
  })
})

/**
 * The photograph leaves with the carousel when a ritual opens, and comes back
 * as soon as the way back starts, under the leaving scene: the product lands
 * on a pedestal that is already there.
 */
const backdropAway = computed(() => props.focused && navigation.phase.value !== 'leaving')

/** Colours of the words and controls over the active collection's photograph. */
const paletteStyle = computed(() => {
  const palette = ritual.value.carouselScene?.palette
  return palette
    ? {
        '--stage-text': palette.text,
        '--stage-muted': palette.muted,
        '--stage-control': palette.control,
        '--stage-control-border': 'rgb(255 250 243 / 55%)',
        '--stage-control-hover': 'rgb(255 250 243 / 16%)',
      }
    : {}
})

/** Without WebGL, the silhouette stands on the pedestal too. */
const fallbackStyle = computed(() => {
  const index = carousel.activeIndex.value
  const stage = carousel.stages.value[index]
  const scene = ritual.value.carouselScene
  if (!stage || !scene) return {}
  const metrics = carousel.metrics.value
  const pose = applyStage(computeProductPose(index, index, rituals.length, metrics), stage, 1)
  const base = poseBase(pose, scene.productAspect)
  return {
    top: `${(base.y - pose.height / 2).toFixed(1)}px`,
    left: `${base.x.toFixed(1)}px`,
  }
})

const layoutStyle = computed(() => {
  const { activeBottom, centerY, activeHeight } = carousel.metrics.value
  return {
    '--active-bottom': `${activeBottom}px`,
    '--active-center': `${centerY}px`,
    '--active-height': `${activeHeight}px`,
    ...paletteStyle.value,
  }
})

const backdrop = useTemplateRef<InstanceType<typeof CarouselBackdrop>>('backdrop')
/** A move held until its destination is ready, and the latest direction asked. */
let held: Promise<void> | null = null
let heldDirection: 1 | -1 = 1

/**
 * One step of the carousel. If the destination's photograph or model is not
 * ready yet (slow network), the current composition stays as it is until they
 * are (at most 1.5 s), then the usual transition plays: never a late
 * photograph, an empty pedestal or a black frame in between.
 */
function step(direction: 1 | -1) {
  const target = carousel.activeIndex.value + direction
  const ready = (backdrop.value?.isReady(target) ?? true) && carousel.isModelReady(target)
  heldDirection = direction
  if (ready && !held) {
    move(direction)
    return
  }
  if (held) return
  held = Promise.all([
    backdrop.value?.whenReady(target) ?? Promise.resolve(),
    carousel.whenModelReady(target),
  ]).then(() => {
    held = null
    if (!props.focused) move(heldDirection)
  })
}

function move(direction: 1 | -1) {
  if (direction > 0) carousel.next()
  else carousel.previous()
}

const removeStep = navigation.onCarouselStep(step)

function discover() {
  navigation.openRitual(ritual.value.id)
}

// Back from an experience: focus returns to the button that opened it.
watch(
  () => props.focused,
  async (focused, wasFocused) => {
    if (focused || !wasFocused) return
    await nextTick()
    const active = document.activeElement
    if (!active || active === document.body || !root.value?.contains(active)) {
      root.value?.querySelector<HTMLElement>('[data-discover]')?.focus({ preventScroll: true })
    }
  },
)

onBeforeUnmount(() => {
  removeStep()
})
</script>

<template>
  <CarouselBackdrop
    ref="backdrop"
    :rituals="rituals"
    :active-index="carousel.activeIndex.value"
    :metrics="carousel.metrics.value"
    :stages="carousel.stages.value"
    :focused="backdropAway"
    :static="!carousel.webgl.value"
    :reduced-motion="reducedMotion"
  />
  <section
    ref="root"
    class="collections"
    :class="{
      'is-focused': focused,
      'is-staged': Boolean(ritual.carouselScene),
      'is-fluid': collectionTransition === 'fluida',
    }"
    aria-labelledby="collections-title"
    :style="layoutStyle"
    :inert="focused"
  >
    <header class="collections__header">
      <h2 id="collections-title" class="collections__title">Descubre tu ritual</h2>
      <p class="collections__subtitle">Un momento para ti</p>
    </header>

    <div v-if="!carousel.webgl.value" class="collections__fallback" :style="fallbackStyle">
      <ProductFallback :ritual="ritual" :height="carousel.metrics.value.activeHeight" />
    </div>

    <div
      class="collections__details"
      role="group"
      aria-roledescription="carrusel"
      aria-label="Colecciones de Rituals"
    >
      <CarouselCaption :ritual="ritual" />
      <CarouselControls
        :ritual="ritual"
        :previous-ritual="previousRitual"
        :next-ritual="nextRitual"
        @previous="step(-1)"
        @next="step(1)"
        @discover="discover"
      />
      <!-- Position for assistive tech only: no visible counter. -->
      <p class="visually-hidden">
        Colección {{ carousel.activeIndex.value + 1 }} de {{ rituals.length }}
      </p>
    </div>

    <!-- Every collection stays in the document for assistive tech and search. -->
    <ul class="visually-hidden">
      <li v-for="item in rituals" :key="item.id">
        {{ item.name }}. {{ item.summary }}
        <a :href="item.officialUrl" target="_blank" rel="noopener noreferrer" tabindex="-1">
          {{ item.name }} en rituals.com
        </a>
      </li>
    </ul>
  </section>
</template>

<style scoped lang="scss">
@use '@/styles/mixins';

.collections {
  position: absolute;
  inset: 0;
  color: var(--stage-text, var(--color-ivory));
  transition: color 0.8s var(--ease-fade);
}

// Phase 4.3.1 (`collectionTransition`): the same colour change, eased on the
// only visible text that inherits it, the title. On the section, an inherited
// property eases every descendant's style on every frame (≈ 75 % of the style
// work of a collection change on mobile); the others set their own colour.
.collections.is-fluid {
  transition: none;

  .collections__title {
    transition: color 0.8s var(--ease-fade);
  }
}

// Over a photograph: a soft shadow keeps the words legible without boxes.
.collections.is-staged {
  text-shadow: 0 1px 22px rgb(30 14 8 / 45%);
}

// Texts and controls leave first when a ritual opens, and come back last.
.collections__header,
.collections__details,
.collections__fallback {
  transition:
    opacity 0.9s var(--ease-fade) 0.5s,
    transform 1.1s var(--ease-surface) 0.4s,
    filter 0.9s var(--ease-fade) 0.5s;

  .is-focused & {
    opacity: 0;
    filter: blur(6px);
    transition:
      opacity 0.55s var(--ease-fade),
      transform 0.8s var(--ease-surface),
      filter 0.55s var(--ease-fade);
  }
}

.is-focused .collections__header {
  transform: translateY(-14px);
}

.is-focused .collections__details {
  transform: translate(-50%, 18px);
}

@media (prefers-reduced-motion: reduce) {
  .collections__header,
  .collections__details,
  .collections__fallback,
  .is-focused .collections__header,
  .is-focused .collections__details {
    filter: none;
    transition: opacity 0.2s linear;
  }

  .is-focused .collections__header {
    transform: none;
  }

  .is-focused .collections__details {
    transform: translateX(-50%);
  }
}

.collections__header {
  position: absolute;
  top: max(
    24px,
    min(7.5svh, calc(var(--active-center) - var(--active-height) * 0.5 - 150 * var(--u) - 30px))
  );
  left: 0;
  right: 0;
  text-align: center;
}

// Below 900px the header spans the full width: the title starts under it.
@media (max-width: 899px) {
  .collections__header {
    top: max(76px, min(9svh, calc(var(--active-center) - var(--active-height) * 0.5 - 120px)));
  }
}

.collections__title {
  @include mixins.spaced-title(0.24em);

  font-size: max(19px, calc(34 * var(--u)));
  line-height: 1;
}

.collections__subtitle {
  margin-top: max(8px, calc(12 * var(--u)));
  font-family: var(--font-serif);
  font-style: italic;
  font-size: max(18px, calc(27 * var(--u)));
  color: var(--stage-muted, var(--color-ivory-muted));
  transition: color 0.8s var(--ease-fade);
}

.collections__fallback {
  position: absolute;
  left: 50%;
  top: var(--active-center);
  transform: translate(-50%, -50%);
}

.collections__details {
  position: absolute;
  top: calc(var(--active-bottom) + max(22px, calc(40 * var(--u))));
  left: 50%;
  width: min(88vw, 560px);
  transform: translateX(-50%);
  display: grid;
  // One column exactly as wide as the box, whatever is inside: an implicit
  // `auto` column grew with its widest child (the one-line collection name, or
  // the controls on a narrow phone) and overflowed to the right only, carrying
  // the summary, the button and the arrows off the screen's centre. Now a wider
  // child overflows evenly on both sides of the axis.
  grid-template-columns: minmax(0, 1fr);
  justify-items: center;
  gap: max(18px, calc(26 * var(--u)));
}
</style>
