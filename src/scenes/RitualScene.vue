<script setup lang="ts">
import { gsap } from 'gsap'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import ProductFallback from '@/components/carousel/ProductFallback.vue'
import IngredientPortrait from '@/components/experience/IngredientPortrait.vue'
import ParallaxScene from '@/components/experience/ParallaxScene.vue'
import SceneBackdrop from '@/components/experience/SceneBackdrop.vue'
import PillButton from '@/components/ui/PillButton.vue'
import PillLink from '@/components/ui/PillLink.vue'
import { useCarouselBridge } from '@/composables/useCarouselBridge'
import { usePointerParallax } from '@/composables/usePointerParallax'
import { provideSceneMotion } from '@/composables/useSceneMotion'
import { useExperienceNavigation } from '@/composables/useExperienceNavigation'
import { useReducedMotion } from '@/composables/useReducedMotion'
import { useThreeScene } from '@/composables/useThreeScene'
import { useZoneNavigation } from '@/composables/useZoneNavigation'
import {
  LAYER_WINDOWS,
  LAYER_WINDOWS_NARROW,
  createStagePose,
  ingredientArc,
  isNarrowViewport,
  zoneLayerAt,
  poseToPixels,
  productBounds,
  productPoseAt,
  referenceSize,
  resolvePoses,
  sceneFraming,
  sceneAmountAt,
  stageScene,
  type CoverRect,
  type LayerVisibility,
  type SceneAmount,
  type TrackFrame,
} from '@/experience/choreography'
import type { DecorItem, Staging } from '@/experience/compositionSchema'
import {
  compositionOnDevice,
  devicePicture,
  sceneOnPicture,
  type DevicePicture,
} from '@/experience/devicePicture'
import { resolveItems, withinScreenWidth } from '@/experience/parallax'
import { breakpointOf, devScene, getComposition } from '@/experience/sceneComposition'
import { inkHalo, isDarkInk } from '@/experience/sceneInk'
import { standsOnPedestal, zoneScenes } from '@/experience/zoneBackground'
import { createZoneLoading, idleSchedule } from '@/experience/zoneLoading'
import { RitualDirector } from '@/three/ritual/RitualDirector'
import {
  ZONES,
  type ExperienceScene,
  type RitualExperience,
  type ZoneKind,
} from '@/types/experience'
import type { Ritual } from '@/types/ritual'

/**
 * One reusable, data-driven ritual experience in three full-screen zones:
 * ingredients, properties and a final photographic scene with the product
 * standing on a pedestal. The product was presented on the carousel: it
 * comes from there straight into the ingredients' pose (RitualDirector.enter).
 *
 * The zones are the resting points of one continuous choreography. One scroll
 * gesture plays the whole step to the next zone (useZoneNavigation); on every
 * frame this component paints, from the same `progress`, the product pose
 * (through RitualDirector, or the fallback silhouette), the visibility of each
 * text layer and the presence of the final scene.
 */
const props = defineProps<{ experience: RitualExperience; ritual: Ritual; index: number }>()

const navigation = useExperienceNavigation()
const reducedMotion = useReducedMotion()
const { world, supported } = useThreeScene()
const carousel = useCarouselBridge()

const root = useTemplateRef<HTMLElement>('root')
const fallbackProduct = useTemplateRef<HTMLElement>('fallbackProduct')
const sections = ref<HTMLElement[]>([])
/** The zones are separate elements (not a v-for): each registers its slot (ZONES order). */
const sectionRef = (index: number) => (element: unknown) => {
  if (element instanceof HTMLElement) sections.value[index] = element
}

/** The interface waits for the product to arrive, and leaves with it. */
const stage = ref<'arriving' | 'shown' | 'leaving'>('arriving')
let director: RitualDirector | null = null
let leaving = false
/** Read through a function: it changes while `arrive` awaits. */
const isLeaving = () => leaving

// --- Layout: text and product are placed from the same poses. ---

const viewport = ref({ width: window.innerWidth, height: window.innerHeight })
const narrow = computed(() => isNarrowViewport(viewport.value))
/** Composition of the decor for this screen class (the editor may preview another). */
const breakpoint = computed(() =>
  import.meta.env.DEV && devScene?.breakpoint.value
    ? devScene.breakpoint.value
    : breakpointOf(viewport.value),
)

/**
 * The scene of each zone: the experience's own (photographs with a pedestal)
 * and, in zone ingredients, the background of its composition (a photograph
 * without pedestal, see experience/zoneBackground.ts). Zones without either
 * keep the black stage.
 */
const baseScenes = computed(() =>
  zoneScenes(props.experience, (kind) => getComposition(props.experience.ritualId, kind)),
)

interface DeviceScene {
  scene: ExperienceScene
  picture: DevicePicture | null
  /** Aspect of the main photograph (what older compositions were measured on). */
  sourceAspect: number
}

/**
 * The scenes as this screen class draws them: on phones, a scene whose
 * photograph has a custom mobile picture (the user's own `mobile.webp`) is
 * drawn on that picture, whole and never stretched (experience/devicePicture.ts).
 * Desktop and tablet draw the main photograph, as before.
 */
const devices = computed(() => {
  const result: Partial<Record<ZoneKind, DeviceScene>> = {}
  for (const kind of ZONES) {
    const scene = baseScenes.value[kind]
    if (!scene) continue
    const framing = sceneFraming(scene, viewport.value)
    // On the crop its composition was made on, when it has one (pictureForFrame).
    const frame = getComposition(props.experience.ritualId, kind)?.mobileFrame
    const picture = devicePicture(scene.photo, breakpoint.value, scene.framing.narrow, frame)
    result[kind] = {
      scene: picture ? sceneOnPicture(scene, picture, viewport.value) : scene,
      picture,
      sourceAspect: framing.width / framing.height,
    }
  }
  return result
})
const scenes = computed(() => {
  const result: Partial<Record<ZoneKind, ExperienceScene>> = {}
  for (const kind of ZONES) {
    const device = devices.value[kind]
    if (device) result[kind] = device.scene
  }
  return result
})

/**
 * Decor and staging of each zone for this screen class (src/data/scenes/
 * <collection>/<zone>.json, Scene Editor), in the coordinates of the picture
 * it draws. Only this screen class's elements exist in the page: another
 * screen class's elements are never mounted, requested or animated.
 */
const placed = computed(() => {
  const result = {} as Record<ZoneKind, { items: DecorItem[]; staging: Staging | null }>
  for (const kind of ZONES) {
    const composition = getComposition(props.experience.ritualId, kind)
    const device = devices.value[kind]
    result[kind] = composition
      ? compositionOnDevice(
          composition,
          breakpoint.value,
          device?.picture ?? null,
          device?.sourceAspect ?? 1,
        )
      : { items: [], staging: null }
  }
  return result
})

/**
 * Visible decor of a scene, for this screen class. Elements that can never
 * enter the screen's width are not mounted (withinScreenWidth).
 */
function sceneDecor(kind: ZoneKind, rect: CoverRect) {
  const width = viewport.value.width
  const items = placed.value[kind].items.filter((item) => withinScreenWidth(item, rect, width))
  return { back: resolveItems(items, 'back'), front: resolveItems(items, 'front') }
}

/**
 * Staging of each zone for this screen class (Scene Editor): the product's
 * transform and the photograph's framing (and look). Empty when nothing was edited.
 */
const staging = computed(() =>
  Object.fromEntries(ZONES.map((kind) => [kind, placed.value[kind].staging])),
)

/** The zones that have a photographic scene, with their layout for this viewport. */
const sceneZones = computed(() =>
  ZONES.flatMap((kind, index) => {
    const scene = scenes.value[kind]
    if (!scene) return []
    const { framing, rect, anchor } = stageScene(
      scene,
      viewport.value,
      props.experience.productAspect,
      staging.value[kind],
    )
    const decor = sceneDecor(kind, rect)
    return [
      {
        kind,
        index,
        scene,
        framing,
        image: narrow.value ? scene.image.narrow : scene.image.wide,
        rect,
        anchor,
        // Look of the photograph only (brightness, veil…), per screen class.
        look: staging.value[kind]?.look ?? null,
        // Decorative layers: behind the product, and in front of it.
        decorBack: decor.back,
        decorFront: decor.front,
      },
    ]
  }),
)
const hasScene = computed(() => ZONES.map((kind) => Boolean(scenes.value[kind])))
const poses = computed(() =>
  resolvePoses(
    props.experience.poses,
    scenes.value,
    viewport.value,
    props.experience.productAspect,
    staging.value,
  ),
)

function zoneStyle(kind: ZoneKind) {
  const pose = poses.value[kind]
  const bounds = productBounds(pose, viewport.value, props.experience.productAspect)
  return {
    '--p-top': `${Math.round(bounds.top)}px`,
    '--p-bottom': `${Math.round(bounds.bottom)}px`,
    '--p-left': `${Math.round(bounds.left)}px`,
    '--p-right': `${Math.round(bounds.right)}px`,
    '--p-cx': `${Math.round(bounds.centerX)}px`,
    '--p-width': `${Math.round(bounds.right - bounds.left)}px`,
    '--p-height': `${Math.round(bounds.bottom - bounds.top)}px`,
    ...sceneColors(kind),
  }
}

/** Text colours of a zone's scene, so the words stay legible on the photograph. */
function sceneColors(kind: ZoneKind) {
  const palette = scenes.value[kind]?.palette
  if (!palette) return {}
  return {
    '--scene-text': palette.text,
    '--scene-muted': palette.muted,
    '--scene-accent': palette.accent,
    '--scene-halo': inkHalo(palette.text),
    // «Fotografía pendiente» stays legible on bright photographs.
    ...(isDarkInk(palette.text) ? { '--scene-pending': palette.muted } : {}),
  }
}

const arc = computed(() => ingredientArc(props.experience.ingredients.length))
/** How far the highest ingredient drops (the heading sits just above it). */
const minDrop = computed(() => Math.min(...arc.value.map((point) => point.drop), 1))

function ingredientStyle(index: number) {
  const point = arc.value[index] ?? { x: 0.5, drop: 0 }
  return { '--x': point.x.toFixed(3), '--drop': point.drop.toFixed(3), '--i': index }
}

function handleResize() {
  viewport.value = { width: window.innerWidth, height: window.innerHeight }
}

// --- One frame paints the product, every layer and the final scene. ---

/**
 * Entrance of the first zone when the ritual opens (time-based, once): its
 * texts (`amount`) and its background, if it has one (`backdrop`, which
 * replaces the carousel's photograph as it fades).
 */
const arrival = { amount: 0, backdrop: 0 }
const pose = createStagePose()
const visibility: LayerVisibility = { enter: 0, leave: 0 }
const sceneAmounts = new Map<number, SceneAmount>()
const backdrops = ref<HTMLElement[]>([])
/** One backdrop layer per scene, by zone index. */
const backdropRef = (index: number) => (element: unknown) => {
  if (element instanceof HTMLElement) backdrops.value[index] = element
}
/** Foreground decor of each scene (over the product), by zone index. */
const foregrounds = ref<HTMLElement[]>([])
const foregroundRef = (index: number) => (element: unknown) => {
  if (element instanceof HTMLElement) foregrounds.value[index] = element
}
/**
 * Motion of the scenes' decor (experience/sceneMotion.ts): the slide between
 * zones, the cursor parallax and the ambient drift, element by element.
 */
const motion = provideSceneMotion({ reducedMotion: reducedMotion.value, hidden: document.hidden })
/** Last contact-shadow amount written per zone (its shadows are only touched when it changes). */
const contactWritten = new Map<number, string>()
const fallbackBase = computed(() => referenceSize(viewport.value) * 0.5)

function paintFrame(frame: TrackFrame) {
  const windows = narrow.value ? LAYER_WINDOWS_NARROW : LAYER_WINDOWS
  sections.value.forEach((element, index) => {
    zoneLayerAt(frame.progress, index, hasScene.value, visibility, windows, reducedMotion.value)
    const enter = index === 0 ? arrival.amount : visibility.enter
    element.style.setProperty('--in', enter.toFixed(4))
    element.style.setProperty('--out', visibility.leave.toFixed(4))
  })

  // Each scene's photograph, contact shadow and share of the light.
  let sceneWeight = 0
  const states = sceneZones.value.map((entry) => {
    let amount = sceneAmounts.get(entry.index)
    if (!amount) {
      amount = { set: 0, shift: 0, weight: 0, contact: 0 }
      sceneAmounts.set(entry.index, amount)
    }
    sceneAmountAt(frame.progress, entry.index, hasScene.value, amount, {
      reducedMotion: reducedMotion.value,
    })
    // The first zone's background comes in with the arrival from the carousel.
    if (entry.index === 0 && arrival.backdrop < 1) {
      amount.set *= arrival.backdrop
      amount.weight *= arrival.backdrop
    }
    sceneWeight = Math.max(sceneWeight, amount.weight)
    // The photograph, its pedestal and shadow, and the zone's texts move as one
    // section of the page. The layer fades in from the black (`set`), settling
    // slightly as it appears. Written on the layer itself: nothing inherited,
    // so its decor is not restyled.
    const offset = `0 ${(amount.shift * viewport.value.height).toFixed(2)}px`
    const set = Number(amount.set.toFixed(4))
    const opacity = String(set)
    const scale = `scale(${1.03 - 0.03 * set})`
    for (const layer of [backdrops.value[entry.index], foregrounds.value[entry.index]]) {
      if (!layer) continue
      layer.style.opacity = opacity
      layer.style.transform = scale
      layer.style.translate = offset
    }
    // Its decor slides with it, nearer layers a little further; out of sight,
    // it is neither moved nor animated.
    const idle = amount.set <= 0 || Math.abs(amount.shift) >= 1
    motion.setZone(entry.index, Number(amount.shift.toFixed(4)), !idle)
    paintContact(entry.index, amount.contact)
    const section = sections.value[entry.index]
    if (section) section.style.translate = offset
    return {
      scene: entry.scene,
      anchor: entry.anchor,
      amount,
      provisional: entry.image === null,
    }
  })

  motion.flush()

  productPoseAt(
    frame,
    poses.value,
    viewport.value.height,
    { reducedMotion: reducedMotion.value, narrow: narrow.value },
    pose,
  )
  director?.setPose(pose)
  director?.setScenes(states)

  // Without WebGL, the silhouette follows exactly the same path.
  const product = fallbackProduct.value
  if (product) {
    const pixels = poseToPixels(pose, viewport.value, { x: 0, y: 0, height: 0 })
    const scale = pixels.height / fallbackBase.value
    // Its glow belongs to the studio: it fades as the scene comes in.
    product.style.setProperty('--fallback-glow', (1 - sceneWeight).toFixed(3))
    product.style.transform = `translate(${pixels.x.toFixed(1)}px, ${pixels.y.toFixed(1)}px) scale(${scale.toFixed(4)}) translate(-50%, -50%)`
  }
}

/** The contact shadow under the product on a pedestal appears as it lands. */
function paintContact(index: number, amount: number) {
  const value = amount.toFixed(4)
  if (contactWritten.get(index) === value) return
  const backdrop = backdrops.value[index]
  if (!backdrop) return
  contactWritten.set(index, value)
  for (const shadow of backdrop.querySelectorAll<HTMLElement>('[data-contact]')) {
    shadow.style.opacity = value
  }
}

// --- Phase 4.5: the zones' pictures load in order (experience/zoneLoading.ts). ---

/** The Scene Editor's viewport shows any zone at any moment: everything loads at once. */
const editorFrame =
  import.meta.env.DEV && new URLSearchParams(window.location.search).get('scene-frame') === '1'

/** What each zone waits for before it counts as ready. */
function expectedParts(index: number): string[] {
  const parts: string[] = []
  const entry = sceneZones.value.find((candidate) => candidate.index === index)
  if (entry) {
    parts.push('photo')
    if (entry.decorBack.length) parts.push('back')
    if (entry.decorFront.length) parts.push('front')
  }
  if (index === 0)
    props.experience.ingredients.forEach((_, i) => parts.push(`portrait:${String(i)}`))
  return parts
}
const loading = createZoneLoading({
  count: ZONES.length,
  expected: expectedParts,
  schedule: idleSchedule(),
  all: editorFrame,
})
const zoneLoads = (index: number) => index < loading.allowed.value
/** Light previews go one zone ahead of the real pictures (Phase 4.5.1). */
const zonePreviews = (index: number) => index <= loading.allowed.value
onBeforeUnmount(() => {
  loading.dispose()
})

const zones = useZoneNavigation(sections, {
  // Gestures only once the product has arrived, and never while leaving.
  enabled: () => stage.value === 'shown',
  reducedMotion,
  onFrame: paintFrame,
  // The ingredients stand above the product; on a scene's pedestal the
  // product stays put while the text is read.
  productAnchor: (index) => {
    const kind = ZONES[index]
    if (kind && standsOnPedestal(scenes.value[kind])) return 'fixed'
    return kind === 'ingredients' ? 'bottom' : 'top'
  },
  // The pictures on the way are decoded before a move starts (bounded wait).
  prepare: editorFrame ? undefined : (index, from) => loading.prepare(index, from),
})
const zone = zones.zone

/**
 * The fixed header takes the ink of the scene on screen: dark over a bright
 * photograph (Sakura), its usual ivory otherwise. Removed when leaving.
 */
const headerInk = computed(() => {
  const palette = scenes.value[ZONES[zone.value] ?? 'ingredients']?.palette
  return stage.value !== 'leaving' && palette && isDarkInk(palette.text) ? palette.text : null
})
watch(
  headerInk,
  (ink) => {
    const style = document.documentElement.style
    if (ink) style.setProperty('--header-ink', ink)
    else style.removeProperty('--header-ink')
  },
  { immediate: true },
)

// The decor follows the cursor while a scene is on screen (never with reduced
// motion; mouse only).
usePointerParallax({
  onChange: (fast, slow) => {
    motion.setPointer(fast, slow)
    motion.flush()
  },
  enabled: () =>
    stage.value === 'shown' &&
    !reducedMotion.value &&
    sceneZones.value.some((entry) => Math.abs(entry.index - zone.value) <= 1),
  // Development only: an element dragged in the Scene Editor follows the pointer 1:1.
  held: () => Boolean(import.meta.env.DEV && devScene?.held.value),
})

watch(
  [poses, reducedMotion],
  () => {
    zones.remeasure()
    zones.repaint()
  },
  { flush: 'post' },
)
// New scene elements (Scene Editor): their contact shadows start from the CSS default.
watch(
  sceneZones,
  () => {
    contactWritten.clear()
    zones.repaint()
  },
  { flush: 'post' },
)

// A hidden tab pauses the ambient motion of every scene.
function handleVisibility() {
  motion.setHidden(document.hidden)
}

// Development only: lets the Scene Editor move between the zones it edits.
if (import.meta.env.DEV && devScene) {
  const bridge = devScene
  // «Congelado»: no cursor parallax and no drift while a scene is edited.
  watch(
    bridge.frozen,
    (frozen) => {
      motion.setFrozen(frozen)
    },
    { immediate: true },
  )
  bridge.ritual.value = {
    collection: props.experience.ritualId,
    ready: () => stage.value === 'shown',
    zone: () => zone.value,
    goTo: zones.goTo,
  }
  onBeforeUnmount(() => {
    bridge.ritual.value = null
  })
}

// --- Announcements (no visible counter: assistive tech only) ---

const zoneLabels = computed(() => [
  props.experience.ingredientsIntro.title,
  props.experience.properties.title,
  props.experience.closing.eyebrow,
])
const announcement = computed(() =>
  stage.value === 'shown'
    ? `${zoneLabels.value[zone.value] ?? ''}. Sección ${zone.value + 1} de ${ZONES.length}.`
    : '',
)
const pad = (value: number) => String(value).padStart(2, '0')

// --- Arrival and departure ---

async function arrive() {
  stage.value = 'arriving'
  const travel = director ? director.enter() : wait(reducedMotion.value ? 150 : 600)
  // The name appears, element by element, while the product is still settling.
  // The background replaces the carousel's photograph while it fades out.
  gsap.to(arrival, {
    backdrop: 1,
    duration: reducedMotion.value ? 0.3 : 0.9,
    ease: 'power1.inOut',
    onUpdate: zones.repaint,
  })
  gsap.to(arrival, {
    amount: 1,
    duration: reducedMotion.value ? 0.3 : 1.1,
    delay: reducedMotion.value ? 0 : 0.6,
    ease: 'power1.out',
    onUpdate: zones.repaint,
  })
  await wait(reducedMotion.value ? 0 : 750)
  if (isLeaving()) return
  stage.value = 'shown'
  await travel
  if (isLeaving()) return
  navigation.finishOpen()
  await nextTick()
  root.value?.querySelector<HTMLElement>('[data-first-heading]')?.focus({ preventScroll: true })
}

/**
 * Straight back to the carousel, from any zone or from the middle of a step.
 * The zone navigation is frozen first: the product keeps the pose it really
 * has at this instant, nothing replays the zones, and nothing can move it
 * again except the director's exit, which blends from that pose to the
 * carousel. Text and scene fade while it travels.
 */
async function leave() {
  leaving = true
  zones.freeze()
  gsap.killTweensOf(arrival)
  stage.value = 'leaving'
  if (director) await director.exit()
  else await wait(reducedMotion.value ? 150 : 600)
  navigation.finishClose()
}

function wait(ms: number) {
  return new Promise((resolve) => window.setTimeout(resolve, ms))
}

// The director starts as soon as the 3D world and the carousel exist (a deep
// link can open the experience before they do).
const stopSetup = watch(
  [world, carousel ?? ref(null)],
  ([currentWorld, currentCarousel]) => {
    if (director || !currentWorld || !currentCarousel) return
    director = new RitualDirector(currentWorld, currentCarousel, props.experience, {
      index: props.index,
      reducedMotion: reducedMotion.value,
      pose,
    })
    zones.repaint()
    void arrive()
  },
  { immediate: true },
)

watch(reducedMotion, (reduced) => {
  director?.setReducedMotion(reduced)
  motion.setReducedMotion(reduced)
})
watch(
  () => navigation.phase.value,
  (phase) => {
    if (phase === 'leaving' && stage.value !== 'leaving') void leave()
  },
)

onMounted(() => {
  window.addEventListener('resize', handleResize)
  document.addEventListener('visibilitychange', handleVisibility)
  if (!supported.value) void arrive()
})

onBeforeUnmount(() => {
  document.documentElement.style.removeProperty('--header-ink')
  stopSetup()
  gsap.killTweensOf(arrival)
  window.removeEventListener('resize', handleResize)
  document.removeEventListener('visibilitychange', handleVisibility)
  director?.dispose()
  director = null
})
</script>

<template>
  <!-- Photographic scenes, behind the canvas; later zones are drawn on top. -->
  <Teleport to="body">
    <div class="ritual-backdrops" :class="`is-${stage}`" aria-hidden="true">
      <div
        v-for="entry in sceneZones"
        :key="entry.kind"
        :ref="backdropRef(entry.index)"
        class="ritual-backdrop"
        :data-zone="entry.kind"
      >
        <SceneBackdrop
          :scene="entry.scene"
          :image="entry.image"
          :framing="entry.framing"
          :rect="entry.rect"
          :draw-pedestal="!supported"
          :anchor="entry.anchor"
          :product-width="entry.anchor.productWidth"
          :viewport="viewport"
          :narrow="narrow"
          :look="entry.look"
          :load="zoneLoads(entry.index)"
          :preview="zonePreviews(entry.index)"
          @ready="loading.report(entry.index, 'photo')"
          @preview-ready="loading.report(entry.index, 'preview')"
        />
        <ParallaxScene
          v-if="entry.decorBack.length"
          :items="entry.decorBack"
          :rect="entry.rect"
          :tone="entry.scene.decorTone"
          :zone="entry.index"
          :load="zoneLoads(entry.index)"
          @ready="loading.report(entry.index, 'back')"
        />
      </div>
    </div>
  </Teleport>

  <!-- Foreground decor of the scenes: over the product, under the texts. -->
  <Teleport to="body">
    <div class="ritual-backdrops ritual-backdrops--front" :class="`is-${stage}`" aria-hidden="true">
      <template v-for="entry in sceneZones" :key="entry.kind">
        <div
          v-if="entry.decorFront.length"
          :ref="foregroundRef(entry.index)"
          class="ritual-backdrop"
          :data-zone="entry.kind"
        >
          <ParallaxScene
            :items="entry.decorFront"
            :rect="entry.rect"
            :tone="entry.scene.decorTone"
            :zone="entry.index"
            :load="zoneLoads(entry.index)"
            @ready="loading.report(entry.index, 'front')"
          />
        </div>
      </template>
    </div>
  </Teleport>

  <Teleport to="body">
    <div
      ref="root"
      class="ritual"
      :class="[`is-${stage}`, { 'is-narrow': narrow }]"
      :data-ritual="experience.ritualId"
      :style="{ '--accent': experience.accent }"
    >
      <div v-if="!supported" class="ritual__fallback" aria-hidden="true">
        <div ref="fallbackProduct" class="ritual__fallback-product">
          <ProductFallback :ritual="ritual" :height="fallbackBase" />
        </div>
      </div>

      <article class="ritual__zones" :aria-label="ritual.name">
        <!-- The collection's name, for assistive tech: the carousel presented it. -->
        <h1 class="visually-hidden">{{ ritual.name }}</h1>
        <!-- Three full-screen layers, one per zone; their visibility follows the choreography. -->
        <!-- 1 · Ingredients: in an arc above the product, straight from the carousel. -->
        <section
          :ref="sectionRef(0)"
          :inert="zone !== 0"
          class="zone zone--ingredients"
          :class="{ 'is-active': zone === 0, 'has-scene': hasScene[0] }"
          :style="{ ...zoneStyle('ingredients'), '--min-drop': minDrop }"
        >
          <header class="zone__intro">
            <p class="zone__eyebrow reveal" style="--d: 0">
              {{ experience.ingredientsIntro.eyebrow }}
            </p>
            <h2 class="zone__heading reveal" style="--d: 1" tabindex="-1" data-first-heading>
              {{ experience.ingredientsIntro.title }}
            </h2>
          </header>
          <ul class="ingredients">
            <li
              v-for="(ingredient, i) in experience.ingredients"
              :key="ingredient.name"
              class="ingredient"
              :style="ingredientStyle(i)"
            >
              <div class="ingredient__photo reveal">
                <IngredientPortrait
                  :ingredient="ingredient"
                  @ready="loading.report(0, `portrait:${String(i)}`)"
                />
              </div>
              <h3 class="ingredient__name reveal">{{ ingredient.name }}</h3>
              <p class="ingredient__text reveal">{{ ingredient.text }}</p>
              <p v-if="!ingredient.image" class="ingredient__pending reveal">
                Fotografía pendiente
              </p>
            </li>
          </ul>
        </section>

        <!-- 2 · Properties: beside the product, on the opposite side. -->
        <section
          :ref="sectionRef(1)"
          :inert="zone !== 1"
          class="zone zone--properties"
          :class="{ 'is-active': zone === 1, 'has-scene': hasScene[1] }"
          :data-side="experience.properties.side"
          :style="zoneStyle('properties')"
        >
          <div class="properties">
            <p class="zone__eyebrow reveal" style="--d: 0">{{ experience.properties.eyebrow }}</p>
            <h2 class="zone__heading reveal" style="--d: 1">{{ experience.properties.title }}</h2>
            <p class="zone__text reveal" style="--d: 2">{{ experience.properties.text }}</p>
            <ol class="properties__list">
              <li
                v-for="(item, i) in experience.properties.items"
                :key="item.title"
                class="property reveal"
                :style="{ '--d': 3 + i }"
              >
                <span class="property__number" aria-hidden="true">{{ pad(i + 1) }}</span>
                <h3 class="property__title">{{ item.title }}</h3>
                <p class="property__text">{{ item.text }}</p>
              </li>
            </ol>
          </div>
        </section>

        <!-- 3 · Final scene: the product stands on the pedestal; the words sit above. -->
        <section
          :ref="sectionRef(2)"
          :inert="zone !== 2"
          class="zone zone--closing"
          :class="{ 'is-active': zone === 2, 'has-scene': hasScene[2] }"
          :style="zoneStyle('closing')"
        >
          <footer class="closing">
            <p class="zone__eyebrow reveal" style="--d: 0">{{ experience.closing.eyebrow }}</p>
            <blockquote class="closing__quote reveal" style="--d: 1">
              <p>{{ experience.closing.quote }}</p>
            </blockquote>
            <div class="closing__actions reveal" style="--d: 2">
              <PillLink
                :href="ritual.officialUrl"
                :context="`: ${ritual.name}, en rituals.com (se abre en una pestaña nueva)`"
              >
                Ver la colección
              </PillLink>
              <PillButton variant="outline" icon="back" @press="navigation.closeRitual">
                Volver a las colecciones
              </PillButton>
            </div>
          </footer>
        </section>
      </article>

      <p class="visually-hidden" aria-live="polite">{{ announcement }}</p>
    </div>
  </Teleport>
</template>

<style scoped lang="scss">
@use '@/styles/mixins';

.ritual {
  position: relative;
  z-index: 2;
  color: var(--color-ivory);

  // Item sizes of the ingredient arc.
  --item-w: clamp(176px, 15vw, 236px);
  --circle: clamp(108px, 9.6vw, 150px);
  --arc-gap: clamp(20px, 2.2vw, 36px);
  // Room each ingredient takes: photo, two-line name, text, pending label.
  --item-h: calc(var(--circle) + 210px);
}

// ---------- Zones: full-screen layers over the canvas ----------

// The document does not scroll: the zones are fixed layers. Leaving for the
// carousel fades them while the product travels back.
.ritual__zones {
  position: fixed;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
  transition: opacity 0.45s var(--ease-fade);

  .is-leaving & {
    opacity: 0;
  }
}

// A zone taller than the screen (small phones) scrolls natively inside itself;
// the product follows that reading scroll.
.zone {
  position: absolute;
  inset: 0;
  overflow: hidden auto;
  overscroll-behavior: contain;
  scrollbar-width: none;

  &::-webkit-scrollbar {
    display: none;
  }

  &.is-active {
    pointer-events: auto;
  }
}

// Entrances follow the choreography. Every frame sets `--in` and `--out`
// (0–1) on each layer. Elements enter one after another (`--d`) and leave
// together; going back plays it all in reverse.
.reveal {
  --r: clamp(0, calc((var(--in, 0) - var(--d, 0) * 0.06) / 0.45), 1);

  opacity: calc(var(--r) * (1 - var(--out, 0)));
  transform: translate(
    calc((1 - var(--r)) * var(--from-x, 0px)),
    calc((1 - var(--r)) * var(--from-y, 22px) - var(--out, 0) * 16px)
  );
}

// ---------- Shared type ----------

.zone__eyebrow {
  font-family: var(--font-sans);
  font-size: 11px;
  letter-spacing: 0.24em;
  text-transform: uppercase;
  color: var(--accent);
}

.zone__heading {
  margin-top: max(10px, calc(14 * var(--u)));
  font-family: var(--font-serif);
  font-weight: 500;
  font-size: max(30px, calc(48 * var(--u)));
  line-height: 1.06;
  text-wrap: balance;

  &:focus {
    outline: none;
  }
}

.zone__text {
  margin-top: max(14px, calc(20 * var(--u)));
  max-width: 40ch;
  font-family: var(--font-serif);
  font-size: max(17px, calc(21 * var(--u)));
  line-height: 1.4;
  color: var(--color-ivory-muted);
  text-wrap: pretty;
}

// ---------- 1 · Ingredients ----------

.zone__intro {
  position: absolute;
  left: 50%;
  // Just above the highest ingredient, and always clear of the header.
  top: max(
    150px,
    calc(
      var(--p-top) - var(--arc-gap) - var(--item-h) + var(--min-drop) *
        var(--drop-px) - max(36px, 4.5svh)
    )
  );
  width: min(720px, 88vw);
  translate: -50% -100%;
  text-align: center;
}

// The row is anchored just above the product. Items spread across it; the
// outer ones drop beside the product's shoulders, forming an arc.
.ingredients {
  position: absolute;
  left: var(--p-cx);
  top: calc(var(--p-top) - var(--arc-gap));
  width: calc(var(--p-width) + 2 * var(--item-w) + 2 * var(--arc-gap));
  max-width: 96vw;
  height: 0;
  translate: -50% 0;
  list-style: none;
}

.zone--ingredients {
  --drop-px: calc(var(--p-height) * 0.2);
}

.ingredient {
  position: absolute;
  // Top-aligned, so the photos line up whatever the length of the texts.
  top: calc(-1 * var(--item-h));
  left: calc(var(--x) * (100% - var(--item-w)) + var(--item-w) / 2);
  width: var(--item-w);
  translate: -50% calc(var(--drop) * var(--drop-px));
  display: grid;
  justify-items: center;
  text-align: center;

  .reveal {
    --d: calc(2.5 + var(--i) * 1.2);
  }
}

// The photographs grow into place (HIVEN: scale + opacity, no overshoot).
.ingredient .ingredient__photo {
  --d: calc(2 + var(--i) * 1.2);

  width: var(--circle);
  transform: scale(calc(0.7 + 0.3 * var(--r) - 0.06 * var(--out, 0)));
}

.ingredient__name {
  margin-top: max(14px, calc(18 * var(--u)));
  font-family: var(--font-serif);
  font-style: italic;
  font-weight: 500;
  font-size: max(21px, calc(28 * var(--u)));
  line-height: 1.1;
  text-wrap: balance;
}

.ingredient__text {
  margin-top: 8px;
  font-family: var(--font-serif);
  font-size: max(15px, calc(17 * var(--u)));
  line-height: 1.38;
  color: var(--color-ivory-muted);
  text-wrap: balance;
}

.ingredient__pending {
  margin-top: 10px;
  font-family: var(--font-sans);
  font-size: 9px;
  letter-spacing: 0.2em;
  text-transform: uppercase;
  // Dark ink on bright photographs (sceneColors); ivory everywhere else.
  color: var(--scene-pending, var(--color-ivory-faint));
}

// ---------- 2 · Properties ----------

// Over a photograph, the words take the scene's colours and a soft shadow.
.zone.has-scene {
  --color-ivory: var(--scene-text);
  --color-ivory-muted: var(--scene-muted);
  --accent: var(--scene-accent);

  color: var(--color-ivory);
  text-shadow: var(--scene-halo, 0 1px 18px rgb(0 0 0 / 40%));
}

.zone--properties {
  min-height: 100%;

  // The texts come in from the side opposite the product.
  --from-x: 56px;
  --from-y: 0px;

  display: grid;
  align-content: center;
  padding-block: max(88px, 9svh) max(32px, 4svh);

  &[data-side='right'] .properties {
    margin-left: max(calc(var(--p-right) + 6vw), 52vw);
  }

  &[data-side='left'] {
    --from-x: -56px;

    .properties {
      margin-left: max(24px, 8vw);
    }
  }
}

.properties {
  width: min(540px, 40vw);
}

.properties__list {
  margin-top: max(24px, calc(36 * var(--u)));
  list-style: none;
}

.property {
  display: grid;
  grid-template-columns: 2.6em 1fr;
  column-gap: 0.6em;
  padding-block: max(12px, calc(16 * var(--u)));
  border-bottom: 1px solid color-mix(in srgb, currentcolor 14%, transparent);

  // The top rule enters with the first item.
  &:first-child {
    border-top: 1px solid color-mix(in srgb, currentcolor 14%, transparent);
  }
}

.property__number {
  grid-row: span 2;
  padding-top: 0.35em;
  font-family: var(--font-sans);
  font-size: 10px;
  letter-spacing: 0.16em;
  font-variant-numeric: tabular-nums;
  color: var(--accent);
}

.property__title {
  font-family: var(--font-serif);
  font-size: max(19px, calc(23 * var(--u)));
  font-weight: 500;
  line-height: 1.2;
}

.property__text {
  margin-top: 4px;
  font-family: var(--font-serif);
  font-size: max(15px, calc(17 * var(--u)));
  line-height: 1.4;
  color: var(--color-ivory-muted);
  text-wrap: pretty;
}

// ---------- 3 · Final scene ----------

// The words sit in the negative space above the pedestal; the scene's own
// colours (`scene.palette`) keep them legible on the photograph.
.zone--closing {
  display: grid;
  align-content: start;
  justify-items: center;
  min-height: 100%;
  padding: max(96px, 13svh) 6vw max(32px, 5svh);
  color: var(--scene-text);

  .zone__eyebrow {
    color: var(--scene-accent);
  }
}

.closing {
  display: grid;
  justify-items: center;
  width: min(680px, 88vw);
  text-align: center;
}

.closing__quote {
  margin-top: max(12px, calc(16 * var(--u)));
  font-family: var(--font-serif);
  font-style: italic;
  font-size: max(24px, calc(38 * var(--u)));
  line-height: 1.2;
  text-wrap: balance;
  text-shadow: 0 1px 24px rgb(0 0 0 / 45%);
}

.closing__actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 12px 16px;
  margin-top: max(22px, calc(32 * var(--u)));

  a,
  button {
    pointer-events: auto;
  }
}

// ---------- Final scene backdrop (behind the canvas) ----------

.ritual-backdrops {
  position: fixed;
  inset: 0;
  z-index: 0;

  // Over the canvas (z-index 1), under the texts (`.ritual`, drawn later).
  &--front {
    z-index: 2;
  }

  overflow: hidden;
  pointer-events: none;

  &.is-leaving {
    opacity: 0;
    transition: opacity 1.1s var(--ease-fade);
  }
}

// One layer per scene, in zone order. Set every frame, on the layer itself:
// `opacity` fades it from the black, `transform` lets the picture settle
// slightly as it appears (as in HIVEN), and `translate` slides it, with the
// zone's texts, when two scenes follow each other. These are the values
// before the first frame.
.ritual-backdrop {
  position: absolute;
  inset: 0;
  overflow: hidden;
  opacity: 0;
  transform: scale(1.03);
  transform-origin: 50% 70%;
}

// ---------- Fallback without WebGL ----------

.ritual__fallback {
  position: fixed;
  inset: 0;
  pointer-events: none;
  transition: opacity 0.6s var(--ease-fade);

  .is-arriving &,
  .is-leaving & {
    opacity: 0;
  }
}

.ritual__fallback-product {
  position: absolute;
  left: 0;
  top: 0;
  transform-origin: 0 0;

  :deep(.product-fallback::before) {
    opacity: calc(0.55 * var(--fallback-glow, 1));
  }
}

// ---------- Portrait: phones and portrait tablets ----------

.ritual.is-narrow {
  --item-w: min(44vw, 260px);
  --circle: min(25vw, 140px);
  --arc-gap: max(18px, 2.4svh);

  // Stacked in flow just above the product: no empty band on tall screens.
  .zone--ingredients {
    display: flex;
    flex-direction: column;
    // `safe`: if it does not fit, it starts under the header and the zone grows.
    justify-content: safe flex-end;
    align-items: center;
    padding-top: max(76px, 10svh);
    padding-bottom: calc(100svh - var(--p-top) + var(--arc-gap));
  }

  .zone__intro {
    position: static;
    top: auto;
    translate: none;
    margin-bottom: max(24px, 4svh);
  }

  .ingredients {
    position: static;
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(40vw, 220px), 1fr));
    gap: 20px 4vw;
    width: min(92vw, 640px);
    height: auto;
    translate: none;
  }

  .ingredient {
    position: static;
    top: auto;
    width: auto;
    translate: none;
  }

  .zone--properties {
    align-content: start;
    padding-top: calc(var(--p-bottom) + max(24px, 3svh));

    .properties {
      width: min(560px, 88vw);
      margin-inline: auto !important;
    }

    // On a scene, the product stands on the pedestal at the bottom: the
    // properties are read above it, in a band that ends just over the lid and
    // scrolls by itself, fading out at its lower edge.
    &.has-scene {
      bottom: calc(100% - var(--p-top) + max(10px, 1.5svh));
      min-height: 0;
      --band-top: max(76px, 10svh);

      padding-top: var(--band-top);
      padding-bottom: max(28px, 4svh);
      // Faded at both edges: what has been read slips away under the header.
      mask-image: linear-gradient(
        to bottom,
        transparent calc(var(--band-top) - 24px),
        #000 calc(var(--band-top) - 4px),
        #000 calc(100% - 36px),
        transparent
      );
    }
  }
}

// Short phones: a more compact ingredient zone.
@media (max-height: 720px) {
  .ritual.is-narrow {
    // The pedestal is fixed in the picture: the words above it are tighter.
    .zone--closing {
      padding-top: max(68px, 11svh);
    }

    .closing__quote {
      font-size: 20px;
    }

    .closing__actions {
      gap: 8px;
      margin-top: 16px;
    }

    --circle: min(19vw, 84px);

    .zone__intro {
      margin-bottom: 14px;
    }

    .ingredient__name {
      margin-top: 10px;
      font-size: 19px;
    }

    .ingredient__text {
      font-size: 14px;
      line-height: 1.32;
    }
  }
}

// Reduced motion: short steps; texts and photographs only fade; the product
// changes position and scale only (see productPoseAt).
@media (prefers-reduced-motion: reduce) {
  .reveal,
  .ingredient .ingredient__photo {
    transform: none;
  }
}
</style>
