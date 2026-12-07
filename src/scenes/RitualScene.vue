<script setup lang="ts">
import { gsap } from 'gsap'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import ProductFallback from '@/components/carousel/ProductFallback.vue'
import IngredientPortrait from '@/components/experience/IngredientPortrait.vue'
import PillButton from '@/components/ui/PillButton.vue'
import PillLink from '@/components/ui/PillLink.vue'
import { useCarouselBridge } from '@/composables/useCarouselBridge'
import { useExperienceNavigation } from '@/composables/useExperienceNavigation'
import { useReducedMotion } from '@/composables/useReducedMotion'
import { useRitualTimeline } from '@/composables/useRitualTimeline'
import { useThreeScene } from '@/composables/useThreeScene'
import {
  createStagePose,
  LAYER_WINDOWS,
  LAYER_WINDOWS_NARROW,
  ingredientArc,
  isNarrowViewport,
  layerVisibility,
  poseToPixels,
  productBounds,
  productPoseAt,
  referenceSize,
  zonePoses,
  type LayerVisibility,
  type TrackFrame,
} from '@/experience/choreography'
import { RitualDirector } from '@/three/ritual/RitualDirector'
import { ZONES, type RitualExperience, type ZoneKind } from '@/types/experience'
import type { Ritual } from '@/types/ritual'

/**
 * One reusable, data-driven ritual experience: four compositions
 * (presentation, ingredients, properties, closing) that are keyframes of one
 * continuous, scroll-driven timeline.
 *
 * The document scrolls natively over a spacer as long as the track. The
 * compositions are fixed layers over the single WebGL canvas; on every frame
 * the timeline (useRitualTimeline) gives the position on the track, and from
 * it this component paints the product pose (through RitualDirector, or the
 * fallback silhouette) and the visibility of each layer. Scrolling slowly,
 * stopping half-way or scrolling back shows every in-between state.
 */
const props = defineProps<{ experience: RitualExperience; ritual: Ritual; index: number }>()

const navigation = useExperienceNavigation()
const reducedMotion = useReducedMotion()
const { world, supported } = useThreeScene()
const carousel = useCarouselBridge()

const root = useTemplateRef<HTMLElement>('root')
const fallbackProduct = useTemplateRef<HTMLElement>('fallbackProduct')
const sections = ref<HTMLElement[]>([])
/** The four compositions are separate elements (not a v-for): each registers its slot. */
const sectionRef = (index: number) => (element: unknown) => {
  if (element instanceof HTMLElement) sections.value[index] = element
}

/** The interface waits for the product to arrive, and leaves before it. */
const stage = ref<'arriving' | 'shown' | 'leaving'>('arriving')
let director: RitualDirector | null = null
let leaving = false
/** Read through a function: it changes while `arrive` awaits. */
const isLeaving = () => leaving

// The page must be scrollable before the timeline measures it.
onMounted(() => {
  history.scrollRestoration = 'manual'
  document.documentElement.classList.add('is-ritual')
  window.scrollTo(0, 0)
  window.addEventListener('resize', handleResize)
})

// --- Layout: text is placed around where the product rests in each composition. ---

const viewport = ref({ width: window.innerWidth, height: window.innerHeight })
const narrow = computed(() => isNarrowViewport(viewport.value))
const poses = computed(() => zonePoses(props.experience.poses, viewport.value))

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

// --- The timeline: one frame paints the product and every layer. ---

/** Entrance of the first composition when the ritual opens (time-based, once). */
const arrival = { amount: 0 }
const pose = createStagePose()
const visibility: LayerVisibility = { enter: 0, leave: 0 }
const fallbackBase = computed(() => referenceSize(viewport.value) * 0.5)

function paintFrame(frame: TrackFrame) {
  sections.value.forEach((element, index) => {
    layerVisibility(
      frame.progress,
      index,
      ZONES.length,
      visibility,
      narrow.value ? LAYER_WINDOWS_NARROW : LAYER_WINDOWS,
    )
    const enter = index === 0 ? arrival.amount : visibility.enter
    element.style.setProperty('--in', enter.toFixed(4))
    element.style.setProperty('--out', visibility.leave.toFixed(4))
    element.style.setProperty('--scroll', `${(-(frame.offsets[index] ?? 0)).toFixed(1)}px`)
  })

  productPoseAt(
    frame,
    poses.value,
    viewport.value.height,
    { reducedMotion: reducedMotion.value, narrow: narrow.value },
    pose,
  )
  director?.setPose(pose)

  // Without WebGL, the silhouette follows exactly the same path.
  const product = fallbackProduct.value
  if (product) {
    const pixels = poseToPixels(pose, viewport.value, { x: 0, y: 0, height: 0 })
    const scale = pixels.height / fallbackBase.value
    product.style.transform = `translate(${pixels.x.toFixed(1)}px, ${pixels.y.toFixed(1)}px) translate(-50%, -50%) scale(${scale.toFixed(4)})`
  }
}

const { zone, trackLength, repaint } = useRitualTimeline(sections, {
  reducedMotion,
  onFrame: paintFrame,
})

watch([poses, reducedMotion], () => {
  repaint()
})

// --- Progress and announcements ---

const zoneLabels = computed(() => [
  props.experience.presentation.title,
  props.experience.ingredientsIntro.title,
  props.experience.properties.title,
  props.experience.closing.eyebrow,
])
const announcement = computed(() => (stage.value === 'shown' ? zoneLabels.value[zone.value] : ''))
const pad = (value: number) => String(value).padStart(2, '0')

// --- Arrival and departure ---

async function arrive() {
  stage.value = 'arriving'
  const travel = director ? director.enter() : wait(reducedMotion.value ? 150 : 600)
  // The name appears, element by element, while the product is still settling.
  gsap.to(arrival, {
    amount: 1,
    duration: reducedMotion.value ? 0.3 : 1.1,
    delay: reducedMotion.value ? 0 : 0.6,
    ease: 'power1.out',
    onUpdate: repaint,
  })
  await wait(reducedMotion.value ? 0 : 750)
  if (isLeaving()) return
  stage.value = 'shown'
  await travel
  if (isLeaving()) return
  navigation.finishOpen()
  await nextTick()
  root.value?.querySelector<HTMLElement>('.zone__title')?.focus({ preventScroll: true })
}

async function leave() {
  leaving = true
  stage.value = 'leaving'
  // Let the text fade before the product starts its way back.
  await wait(reducedMotion.value ? 0 : 260)
  if (director) await director.exit()
  else await wait(reducedMotion.value ? 150 : 450)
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
    void arrive()
  },
  { immediate: true },
)

watch(reducedMotion, (reduced) => director?.setReducedMotion(reduced))
watch(
  () => navigation.phase.value,
  (phase) => {
    if (phase === 'leaving' && stage.value !== 'leaving') void leave()
  },
)

onMounted(() => {
  if (!supported.value) void arrive()
})

onBeforeUnmount(() => {
  stopSetup()
  gsap.killTweensOf(arrival)
  window.removeEventListener('resize', handleResize)
  director?.dispose()
  director = null
  document.documentElement.classList.remove('is-ritual')
  window.scrollTo(0, 0)
})
</script>

<template>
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

      <!-- Gives the page the length of the timeline; the page itself scrolls natively. -->
      <div class="ritual__track" :style="{ height: `calc(${trackLength}px + 100svh)` }" />

      <article class="ritual__zones" :aria-label="ritual.name">
        <!-- Four fixed layers, one per composition; their visibility follows the scroll. -->
        <!-- 1 · Presentation: the product comes forward, closed and front-on. -->
        <section
          :ref="sectionRef(0)"
          :inert="zone !== 0"
          class="zone zone--presentation"
          :class="{ 'is-active': zone === 0 }"
          :style="zoneStyle('presentation')"
        >
          <header class="zone__presentation">
            <p class="zone__eyebrow reveal" style="--d: 0">{{ experience.presentation.eyebrow }}</p>
            <h1 class="zone__title reveal" style="--d: 1" tabindex="-1">
              {{ experience.presentation.title }}
            </h1>
            <p class="zone__tagline reveal" style="--d: 2">{{ experience.presentation.text }}</p>
          </header>
          <p class="zone__cue reveal" style="--d: 4" aria-hidden="true">
            <span class="zone__cue-line" />
            Desliza
          </p>
        </section>

        <!-- 2 · Ingredients: in an arc above the product. -->
        <section
          :ref="sectionRef(1)"
          :inert="zone !== 1"
          class="zone zone--ingredients"
          :class="{ 'is-active': zone === 1 }"
          :style="{ ...zoneStyle('ingredients'), '--min-drop': minDrop }"
        >
          <header class="zone__intro">
            <p class="zone__eyebrow reveal" style="--d: 0">
              {{ experience.ingredientsIntro.eyebrow }}
            </p>
            <h2 class="zone__heading reveal" style="--d: 1">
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
                <IngredientPortrait :ingredient="ingredient" />
              </div>
              <h3 class="ingredient__name reveal">{{ ingredient.name }}</h3>
              <p class="ingredient__text reveal">{{ ingredient.text }}</p>
              <p v-if="!ingredient.image" class="ingredient__pending reveal">
                Fotografía pendiente
              </p>
            </li>
          </ul>
        </section>

        <!-- 3 · Properties: beside the product, on the opposite side. -->
        <section
          :ref="sectionRef(2)"
          :inert="zone !== 2"
          class="zone zone--properties"
          :class="{ 'is-active': zone === 2 }"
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

        <!-- 4 · Closing: the product returns to the centre. -->
        <section
          :ref="sectionRef(3)"
          :inert="zone !== 3"
          class="zone zone--closing"
          :class="{ 'is-active': zone === 3 }"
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

      <!-- Where the visitor is: one tick per zone. -->
      <div class="ritual__progress" aria-hidden="true">
        <span class="ritual__progress-count">
          {{ pad(zone + 1) }}<span> / {{ pad(ZONES.length) }}</span>
        </span>
        <span class="ritual__progress-ticks">
          <span
            v-for="(kind, i) in ZONES"
            :key="kind"
            class="ritual__progress-tick"
            :class="{ 'is-current': i === zone }"
          />
        </span>
      </div>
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

// ---------- Track and layers ----------

// The spacer is the only thing in the page flow: it makes the document as long
// as the timeline, and the browser scrolls it natively (wheel, touch, keys).
.ritual__track {
  pointer-events: none;
}

// The compositions are fixed layers over the canvas.
.ritual__zones {
  position: fixed;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
  transition: opacity 0.26s var(--ease-fade);

  .is-leaving & {
    opacity: 0;
  }
}

.zone {
  position: absolute;
  inset: 0 0 auto;
  min-height: 100svh;
  // Reading scroll of a composition taller than the screen (set every frame).
  translate: 0 var(--scroll, 0px);

  &.is-active {
    pointer-events: auto;
  }
}

// Scroll-driven entrances. Every frame the timeline sets `--in` and `--out`
// (0–1) on each layer. Elements enter one after another (`--d`) and leave
// together; scrolling back plays it all in reverse.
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

.zone__title {
  margin-top: max(12px, calc(16 * var(--u)));
  font-family: var(--font-serif);
  font-style: italic;
  font-weight: 500;
  font-size: max(42px, calc(76 * var(--u)));
  line-height: 1;
  letter-spacing: -0.01em;
  text-wrap: balance;

  &:focus {
    outline: none;
  }
}

.zone__tagline {
  @include mixins.spaced-title(0.24em);

  margin-top: max(14px, calc(20 * var(--u)));
  font-size: max(13px, calc(16 * var(--u)));
  color: var(--color-ivory-muted);
}

.zone__heading {
  margin-top: max(10px, calc(14 * var(--u)));
  font-family: var(--font-serif);
  font-weight: 500;
  font-size: max(30px, calc(48 * var(--u)));
  line-height: 1.06;
  text-wrap: balance;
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

// ---------- 1 · Presentation ----------

.zone__presentation {
  position: absolute;
  left: 50%;
  top: calc(var(--p-top) - max(28px, 4svh));
  width: min(760px, 90vw);
  translate: -50% -100%;
  text-align: center;
}

.zone__cue {
  position: absolute;
  left: 50%;
  bottom: max(18px, 3svh);
  translate: -50% 0;
  display: grid;
  justify-items: center;
  gap: 10px;
  font-family: var(--font-sans);
  font-size: 10px;
  letter-spacing: 0.24em;
  text-transform: uppercase;
  color: var(--color-ivory-faint);
}

.zone__cue-line {
  position: relative;
  display: block;
  width: 1px;
  height: 26px;
  overflow: hidden;
  background: rgb(243 238 230 / 14%);

  &::after {
    content: '';
    position: absolute;
    inset: 0;
    background: var(--color-ivory);
    animation: cue 2.4s var(--ease-surface) infinite;
  }
}

@keyframes cue {
  0% {
    transform: scaleY(0);
    transform-origin: top;
  }

  45% {
    transform: scaleY(1);
    transform-origin: top;
  }

  55% {
    transform: scaleY(1);
    transform-origin: bottom;
  }

  100% {
    transform: scaleY(0);
    transform-origin: bottom;
  }
}

// ---------- 2 · Ingredients ----------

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
  color: var(--color-ivory-faint);
}

// ---------- 3 · Properties ----------

.zone--properties {
  // The texts come in from the side opposite the product.
  --from-x: 56px;
  --from-y: 0px;

  display: grid;
  align-content: center;
  padding-block: max(96px, 12svh) max(48px, 8svh);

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
  border-bottom: 1px solid rgb(243 238 230 / 14%);

  // The top rule enters with the first item.
  &:first-child {
    border-top: 1px solid rgb(243 238 230 / 14%);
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

// ---------- 4 · Closing ----------

.zone--closing {
  padding-top: calc(var(--p-bottom) + max(28px, 4.5svh));
  padding-bottom: max(32px, 5svh);
}

.closing {
  display: grid;
  justify-items: center;
  width: min(680px, 88vw);
  margin-inline: auto;
  text-align: center;
}

.closing__quote {
  margin-top: max(12px, calc(16 * var(--u)));
  font-family: var(--font-serif);
  font-style: italic;
  font-size: max(24px, calc(36 * var(--u)));
  line-height: 1.22;
  text-wrap: balance;
}

.closing__actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 12px 16px;
  margin-top: max(24px, calc(34 * var(--u)));

  a,
  button {
    pointer-events: auto;
  }
}

// ---------- Progress ----------

.ritual__progress {
  position: fixed;
  right: max(16px, calc(40 * var(--u)));
  top: 50%;
  translate: 0 -50%;
  display: grid;
  justify-items: center;
  gap: 16px;
  font-family: var(--font-sans);
  font-size: 10px;
  letter-spacing: 0.16em;
  font-variant-numeric: tabular-nums;
  pointer-events: none;
  transition: opacity 0.8s var(--ease-fade) 0.6s;

  span span {
    color: var(--color-ivory-faint);
  }

  .is-arriving &,
  .is-leaving & {
    opacity: 0;
    transition-duration: 0.3s;
    transition-delay: 0s;
  }
}

.ritual__progress-count {
  writing-mode: vertical-rl;
}

.ritual__progress-ticks {
  display: grid;
  gap: 8px;
}

.ritual__progress-tick {
  display: block;
  width: 1px;
  height: 18px;
  background: rgb(243 238 230 / 22%);
  transition: background-color 0.5s var(--ease-fade);

  &.is-current {
    background: var(--color-ivory);
  }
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
  }

  .ritual__progress {
    right: auto;
    left: 50%;
    top: max(30px, calc(26 * var(--u) + 16px));
    translate: -50% 0;
  }

  .ritual__progress-count {
    display: none;
  }

  .ritual__progress-ticks {
    grid-auto-flow: column;
  }

  .ritual__progress-tick {
    width: 16px;
    height: 1px;
  }
}

// Short phones: a more compact ingredient zone.
@media (max-height: 720px) {
  .ritual.is-narrow {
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

@media (max-height: 560px) {
  .zone__cue {
    display: none;
  }
}

// Reduced motion: texts and photographs only fade; the product still follows
// the scroll (position and scale only, see productPoseAt).
@media (prefers-reduced-motion: reduce) {
  .reveal,
  .ingredient .ingredient__photo {
    transform: none;
  }

  .zone__cue-line::after {
    animation: none;
    transform: scaleY(1);
  }
}
</style>
