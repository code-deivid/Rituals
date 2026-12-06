<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import ProductFallback from '@/components/carousel/ProductFallback.vue'
import PillButton from '@/components/ui/PillButton.vue'
import PillLink from '@/components/ui/PillLink.vue'
import { useCarouselBridge } from '@/composables/useCarouselBridge'
import { useExperienceNavigation } from '@/composables/useExperienceNavigation'
import { useReducedMotion } from '@/composables/useReducedMotion'
import { useRitualScroll } from '@/composables/useRitualScroll'
import { useThreeScene } from '@/composables/useThreeScene'
import {
  chapterReveal,
  isNarrowViewport,
  poseToPixels,
  resolveKeyframes,
  samplePose,
} from '@/experience/choreography'
import { RitualDirector } from '@/three/ritual/RitualDirector'
import type { ExperienceChapter, RitualExperience } from '@/types/experience'
import type { Ritual } from '@/types/ritual'

/**
 * One reusable, data-driven ritual experience. Everything specific to a
 * collection comes from `experience` (see src/data/experiences).
 *
 * The page scrolls natively: a tall track of chapter sections gives the scroll
 * length, and fixed layers show the text of the current chapter. The 3D product
 * is the carousel's own model, steered by RitualDirector.
 */
const props = defineProps<{ experience: RitualExperience; ritual: Ritual; index: number }>()

const navigation = useExperienceNavigation()
const reducedMotion = useReducedMotion()
const { world, supported } = useThreeScene()
const carousel = useCarouselBridge()

const sections = ref<HTMLElement[]>([])
const { position, progress } = useRitualScroll(sections)
const root = useTemplateRef<HTMLElement>('root')

/** The interface waits for the product to start moving, and leaves first. */
const stage = ref<'arriving' | 'shown' | 'leaving'>('arriving')
let director: RitualDirector | null = null
let leaving = false
/** Read through a function: it changes while `arrive` awaits. */
const isLeaving = () => leaving

const chapters = computed(() => props.experience.chapters)

function reveal(chapter: ExperienceChapter, index: number): number {
  return chapterReveal(chapter.kind, position.value - index)
}

// Text that sits under the product is placed from the choreography itself:
// just below where the product rests in that chapter.
const keyframes = computed(() => ({
  wide: resolveKeyframes(props.experience.choreography.wide),
  narrow: resolveKeyframes(props.experience.choreography.narrow),
}))

function productBottom(index: number, at: number): number {
  const size = viewport.value
  const frames = isNarrowViewport(size) ? keyframes.value.narrow : keyframes.value.wide
  const pixels = poseToPixels(samplePose(frames, index + at), size, { x: 0, y: 0, height: 0 })
  return pixels.y + pixels.height / 2
}

const anchors = computed(() =>
  chapters.value.map((chapter, index) => {
    const at = chapter.kind === 'intro' ? 0 : chapter.kind === 'closing' ? 1 : 0.5
    const gap = Math.max(20, viewport.value.height * (chapter.kind === 'closing' ? 0.06 : 0.05))
    return Math.round(productBottom(index, at) + gap)
  }),
)

function chapterStyle(chapter: ExperienceChapter, index: number) {
  const value = reveal(chapter, index)
  const visibility: 'visible' | 'hidden' = value > 0.001 ? 'visible' : 'hidden'
  return {
    '--reveal': value.toFixed(3),
    '--anchor': `${anchors.value[index] ?? 0}px`,
    visibility,
  }
}

const currentChapter = computed(() =>
  Math.min(chapters.value.length - 1, Math.floor(position.value + 0.1)),
)

// Screen readers hear the title of each chapter as it arrives.
const chapterAnnouncement = computed(() => {
  const chapter = chapters.value[currentChapter.value]
  if (!chapter) return ''
  if (chapter.kind === 'ingredient' && chapter.ingredient !== undefined) {
    return props.experience.ingredients[chapter.ingredient]?.name ?? ''
  }
  if (chapter.kind === 'closing') return props.experience.closing.title
  return chapter.title ?? ''
})

const ingredientNumber = (chapter: ExperienceChapter) =>
  String((chapter.ingredient ?? 0) + 1).padStart(2, '0')

// Without WebGL a still silhouette stands in for the product (intro and closing).
const viewport = ref({ width: window.innerWidth, height: window.innerHeight })
// It takes the product's place in the choreography (intro pose, then closing pose).
const fallbackPose = computed(() => {
  const size = viewport.value
  const frames = isNarrowViewport(size) ? keyframes.value.narrow : keyframes.value.wide
  const at = position.value < 1 ? 0 : chapters.value.length - 1 + 1
  return poseToPixels(samplePose(frames, at), size, { x: 0, y: 0, height: 0 })
})
const fallbackHeight = computed(() => fallbackPose.value.height * 0.92)
const fallbackOpacity = computed(() => {
  const last = chapters.value.length - 1
  const first = chapters.value[0]
  const end = chapters.value[last]
  return Math.max(first ? reveal(first, 0) : 0, end ? reveal(end, last) : 0)
})
function handleResize() {
  viewport.value = { width: window.innerWidth, height: window.innerHeight }
}

async function arrive() {
  stage.value = 'arriving'
  const travel = director ? director.enter() : wait(reducedMotion.value ? 200 : 700)
  // The text follows the product while it is still settling.
  await wait(reducedMotion.value ? 0 : 1100)
  if (isLeaving()) return
  stage.value = 'shown'
  await travel
  if (isLeaving()) return
  navigation.finishOpen()
  await nextTick()
  root.value?.querySelector<HTMLElement>('.ritual__title')?.focus({ preventScroll: true })
}

async function leave() {
  leaving = true
  stage.value = 'leaving'
  // Let the text fade before the product starts its way back.
  await wait(reducedMotion.value ? 0 : 280)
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
    })
    director.setChapterPosition(position.value)
    void arrive()
  },
  { immediate: true },
)

watch(position, (value) => director?.setChapterPosition(value))
watch(reducedMotion, (reduced) => director?.setReducedMotion(reduced))
watch(
  () => navigation.phase.value,
  (phase) => {
    if (phase === 'leaving' && stage.value !== 'leaving') void leave()
  },
)

onMounted(() => {
  history.scrollRestoration = 'manual'
  document.documentElement.classList.add('is-ritual')
  window.scrollTo(0, 0)
  window.addEventListener('resize', handleResize)
  if (!supported.value) void arrive()
})

onBeforeUnmount(() => {
  stopSetup()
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
      :class="`is-${stage}`"
      :data-ritual="experience.ritualId"
      :style="{ '--accent': experience.accent }"
    >
      <!-- Scroll length: one section per chapter. The text lives in the fixed layer. -->
      <div class="ritual__track" aria-hidden="true">
        <div
          v-for="(chapter, chapterIndex) in chapters"
          :key="chapterIndex"
          ref="sections"
          class="ritual__section"
          :style="{ height: `${chapter.length * 100}svh` }"
        />
      </div>

      <div
        v-if="!supported"
        class="ritual__fallback"
        :style="{ opacity: fallbackOpacity, top: `${fallbackPose.y}px` }"
        aria-hidden="true"
      >
        <ProductFallback :ritual="ritual" :height="fallbackHeight" />
      </div>

      <article class="ritual__layer" :aria-label="ritual.name">
        <template v-for="(chapter, chapterIndex) in chapters" :key="chapterIndex">
          <!-- A · Entrance -->
          <header
            v-if="chapter.kind === 'intro'"
            class="ritual__block ritual__block--intro"
            :style="chapterStyle(chapter, chapterIndex)"
          >
            <p class="ritual__eyebrow">{{ chapter.eyebrow }}</p>
            <h1 class="ritual__title" tabindex="-1">{{ chapter.title }}</h1>
            <p class="ritual__text">{{ chapter.text }}</p>
            <p class="ritual__hint" aria-hidden="true">
              <span class="ritual__hint-line" />
              Desliza para abrir
            </p>
          </header>

          <!-- B · Opening -->
          <section
            v-else-if="chapter.kind === 'opening'"
            class="ritual__block ritual__block--side"
            :data-side="chapter.textSide"
            :style="chapterStyle(chapter, chapterIndex)"
          >
            <p class="ritual__eyebrow">{{ chapter.eyebrow }}</p>
            <h2 class="ritual__heading">{{ chapter.title }}</h2>
            <p class="ritual__text">{{ chapter.text }}</p>
          </section>

          <!-- C · Ingredients -->
          <section
            v-else-if="chapter.kind === 'ingredient' && chapter.ingredient !== undefined"
            class="ritual__block ritual__block--side"
            :data-side="chapter.textSide"
            :style="chapterStyle(chapter, chapterIndex)"
          >
            <p class="ritual__eyebrow">
              <span class="ritual__number">{{ ingredientNumber(chapter) }}</span>
              {{ experience.ingredients[chapter.ingredient]?.eyebrow }}
            </p>
            <h2 class="ritual__heading ritual__heading--ingredient">
              {{ experience.ingredients[chapter.ingredient]?.name }}
            </h2>
            <span class="ritual__rule" aria-hidden="true" />
            <p class="ritual__text">{{ experience.ingredients[chapter.ingredient]?.text }}</p>
            <p
              v-if="experience.ingredients[chapter.ingredient]?.provisional"
              class="ritual__provisional"
            >
              Visual provisional · recurso definitivo pendiente
            </p>
          </section>

          <!-- D · Closing -->
          <footer
            v-else-if="chapter.kind === 'closing'"
            class="ritual__block ritual__block--closing"
            :style="chapterStyle(chapter, chapterIndex)"
          >
            <h2 class="ritual__closing-title">{{ experience.closing.title }}</h2>
            <p class="ritual__text">{{ experience.closing.text }}</p>
            <div class="ritual__actions">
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
        </template>
      </article>

      <p class="visually-hidden" aria-live="polite">{{ chapterAnnouncement }}</p>

      <!-- Where the reader is in the story. -->
      <div class="ritual__progress" aria-hidden="true">
        <span class="ritual__progress-count">
          {{ String(currentChapter + 1).padStart(2, '0') }}
          <span>/ {{ String(chapters.length).padStart(2, '0') }}</span>
        </span>
        <span class="ritual__progress-rail">
          <span class="ritual__progress-fill" :style="{ transform: `scaleY(${progress})` }" />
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
}

.ritual__track {
  position: relative;
  pointer-events: none;
}

.ritual__fallback {
  position: fixed;
  left: 50%;
  transform: translate(-50%, -50%);
  pointer-events: none;
}

// Fixed text layer. Each block's visibility follows the scroll (`--reveal`).
.ritual__layer {
  position: fixed;
  inset: 0;
  pointer-events: none;
  transition: opacity 1.1s var(--ease-fade);

  .is-arriving & {
    opacity: 0;
  }

  .is-leaving & {
    opacity: 0;
    transition: opacity 0.35s var(--ease-fade);
  }
}

.ritual__block {
  position: absolute;
  opacity: var(--reveal);
  transform: translateY(calc((1 - var(--reveal)) * 22px));
  filter: blur(calc((1 - var(--reveal)) * 5px));
  will-change: opacity, transform;

  a,
  button {
    pointer-events: auto;
  }
}

.ritual__block--intro {
  left: 50%;
  top: var(--anchor);
  width: min(700px, 88vw);
  translate: -50% 0;
  text-align: center;
}

.ritual__block--side {
  top: 50%;
  width: min(30vw, 440px);
  translate: 0 -50%;

  &[data-side='left'] {
    left: max(24px, 9vw);
  }

  &[data-side='right'] {
    right: max(24px, 9vw);
  }
}

.ritual__block--closing {
  left: 50%;
  top: var(--anchor);
  width: min(620px, 88vw);
  translate: -50% 0;
  text-align: center;
  display: grid;
  justify-items: center;
}

.ritual__eyebrow {
  display: flex;
  align-items: baseline;
  gap: 1.1em;
  font-family: var(--font-sans);
  font-size: 11px;
  letter-spacing: 0.24em;
  text-transform: uppercase;
  color: var(--accent);

  .ritual__block--intro & {
    justify-content: center;
  }
}

.ritual__number {
  font-variant-numeric: tabular-nums;
  color: var(--color-ivory-faint);
}

.ritual__title {
  margin-top: max(12px, calc(18 * var(--u)));
  font-family: var(--font-serif);
  font-style: italic;
  font-weight: 500;
  font-size: max(40px, calc(68 * var(--u)));
  line-height: 1.02;
  letter-spacing: -0.01em;
  text-wrap: balance;

  &:focus {
    outline: none;
  }
}

.ritual__heading {
  margin-top: max(12px, calc(18 * var(--u)));
  font-family: var(--font-serif);
  font-weight: 500;
  font-size: max(34px, calc(54 * var(--u)));
  line-height: 1.04;
  text-wrap: balance;
}

.ritual__heading--ingredient {
  font-style: italic;
  font-size: max(40px, calc(74 * var(--u)));
  line-height: 0.98;
  letter-spacing: -0.01em;
}

.ritual__rule {
  display: block;
  width: 44px;
  height: 1px;
  margin-top: max(18px, calc(28 * var(--u)));
  background: var(--accent);
  opacity: 0.7;
}

.ritual__text {
  margin-top: max(14px, calc(20 * var(--u)));
  max-width: 38ch;
  font-family: var(--font-serif);
  font-size: max(18px, calc(23 * var(--u)));
  line-height: 1.36;
  color: var(--color-ivory-muted);
  text-wrap: pretty;

  .ritual__block--intro &,
  .ritual__block--closing & {
    margin-inline: auto;
    text-wrap: balance;
  }
}

.ritual__provisional {
  text-wrap: balance;
  margin-top: max(18px, calc(26 * var(--u)));
  font-family: var(--font-sans);
  font-size: 10px;
  letter-spacing: 0.18em;
  text-transform: uppercase;
  color: var(--color-ivory-faint);
}

.ritual__closing-title {
  @include mixins.spaced-title(0.24em);

  font-size: max(19px, calc(30 * var(--u)));
  line-height: 1.2;
}

.ritual__actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 12px 16px;
  margin-top: max(22px, calc(34 * var(--u)));
}

.ritual__hint {
  display: grid;
  justify-items: center;
  gap: 12px;
  margin-top: max(18px, calc(28 * var(--u)));
  font-family: var(--font-sans);
  font-size: 10px;
  letter-spacing: 0.24em;
  text-transform: uppercase;
  color: var(--color-ivory-faint);
}

.ritual__hint-line {
  position: relative;
  display: block;
  width: 1px;
  height: 28px;
  overflow: hidden;
  background: rgb(243 238 230 / 14%);

  &::after {
    content: '';
    position: absolute;
    inset: 0;
    background: var(--color-ivory);
    transform-origin: top;
    animation: hint 2.4s var(--ease-surface) infinite;
  }
}

@keyframes hint {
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

.ritual__progress {
  position: fixed;
  right: max(16px, calc(40 * var(--u)));
  top: 50%;
  translate: 0 -50%;
  display: grid;
  justify-items: center;
  gap: 14px;
  font-family: var(--font-sans);
  font-size: 10px;
  letter-spacing: 0.16em;
  font-variant-numeric: tabular-nums;
  pointer-events: none;
  transition: opacity 1s var(--ease-fade) 1.2s;

  span span {
    color: var(--color-ivory-faint);
  }

  .is-arriving &,
  .is-leaving & {
    opacity: 0;
    transition-duration: 0.35s;
    transition-delay: 0s;
  }
}

.ritual__progress-count {
  writing-mode: vertical-rl;
}

.ritual__progress-rail {
  position: relative;
  width: 1px;
  height: 96px;
  background: rgb(243 238 230 / 16%);
}

.ritual__progress-fill {
  position: absolute;
  inset: 0;
  background: var(--color-ivory);
  transform-origin: top;
}

// Portrait and small screens: the product sits high, the text underneath.
@media (max-width: 639px), (max-aspect-ratio: 20/21) {
  .ritual__block--side {
    top: var(--anchor);
    left: 50% !important;
    right: auto !important;
    width: min(560px, 88vw);
    translate: -50% 0;
    text-align: center;

    .ritual__eyebrow {
      justify-content: center;
    }

    .ritual__rule {
      margin-inline: auto;
    }

    .ritual__text {
      margin-inline: auto;
    }
  }

  .ritual__heading--ingredient {
    font-size: max(38px, calc(64 * var(--u)));
  }

  .ritual__closing-title {
    letter-spacing: 0.14em;
  }

  .ritual__progress {
    display: none;
  }
}

@media (max-height: 560px) {
  .ritual__hint {
    display: none;
  }
}

@media (prefers-reduced-motion: reduce) {
  .ritual__block {
    transform: none;
    filter: none;
  }

  .ritual__hint-line::after {
    animation: none;
    transform: scaleY(1);
  }

  .ritual__layer {
    transition-delay: 0.2s;
  }
}
</style>
