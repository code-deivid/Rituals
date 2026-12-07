import type { RitualId } from './ritual'

/**
 * Data model of the individual ritual experiences.
 *
 * One experience = one `RitualExperience` object. Every collection reuses the
 * same component (RitualScene.vue), the same 3D director (RitualDirector) and
 * the same zone engine; only this data changes.
 *
 * An experience is told in four compositions (presentation, ingredients,
 * properties, closing). They are keyframes of one continuous, scroll-driven
 * timeline: the product travels between them as the visitor scrolls, and can be
 * stopped anywhere along the way (see experience/choreography.ts).
 */

export const ZONES = ['presentation', 'ingredients', 'properties', 'closing'] as const
export type ZoneKind = (typeof ZONES)[number]

/** Pose of the product in one composition, in viewport terms. */
export interface StagePose {
  /** Centre of the product, as a fraction of the viewport width (0.5 = middle). */
  x: number
  /** Centre of the product, as a fraction of the viewport height (may exceed 1: cropped). */
  y: number
  /** Product height, as a fraction of the reference size (see `referenceSize`). */
  size: number
  /**
   * Distance towards the camera, in world units (the camera is 10 units away).
   * The size on screen stays `size`; depth only changes the perspective.
   */
  depth: number
  /** Rotation around the product's own axis, in radians (0 = label front-on). */
  turn: number
  /** Lean towards the camera (positive shows more of the top), in radians. */
  tiltX: number
  /** Sideways lean, in radians. */
  tiltZ: number
  /** Light pool under the product, 0–1. */
  glow: number
}

export type ZonePoses = Readonly<Record<ZoneKind, StagePose>>

/** Final photograph of an ingredient. Square; the interface crops it to a circle. */
export interface IngredientImage {
  /** Path under /public, e.g. /images/ingredients/ayurveda/rosa-de-la-india.webp */
  src: string
  /** Optional `srcset` (e.g. a 2x file). */
  srcset?: string
  alt: string
}

export interface ExperienceIngredient {
  /** Name as Rituals publishes it. */
  name: string
  /** One or two sentences; only claims backed by the official pages in `sources`. */
  text: string
  /**
   * `null` until the photograph exists: the interface then shows a marked
   * placeholder and requests nothing.
   */
  image: IngredientImage | null
  /** Tone of the placeholder circle. */
  tone: string
}

export interface ExperienceProperty {
  title: string
  text: string
}

/** Lighting of the experience, applied on top of the studio lighting. */
export interface ExperienceLighting {
  /** Colour of the accent light and light pool. */
  accent: string
  /** Accent light strength (studio default 0.7). */
  accentIntensity: number
  /** Multiplier of the warm key light. */
  key: number
  /** Multiplier of the two cool rim lights. */
  rim: number
  /** Tint of the rim lights (the silhouettes take the ritual's colour). */
  rimTint: string
  /** Tone-mapping exposure (studio default 0.95). */
  exposure: number
}

export interface RitualExperience {
  ritualId: RitualId
  /** Accent colour of the interface (rules, eyebrows). */
  accent: string
  lighting: ExperienceLighting
  /** Width ÷ height of the product silhouette (places text around it). */
  productAspect: number

  /** Zone 1: the product comes forward, closed and front-on. */
  presentation: { eyebrow: string; title: string; text: string }
  /** Zone 2: the ingredients, above the product. Any number of them. */
  ingredientsIntro: { eyebrow: string; title: string }
  ingredients: readonly ExperienceIngredient[]
  /** Zone 3: properties, on the side opposite the product (`side`, wide screens). */
  properties: {
    eyebrow: string
    title: string
    text: string
    side: 'left' | 'right'
    items: readonly ExperienceProperty[]
  }
  /** Zone 4: a representative sentence and the way out. */
  closing: { eyebrow: string; quote: string }

  /**
   * Product pose per zone. `wide` for landscape screens, `narrow` for portrait
   * ones (phones and portrait tablets).
   */
  poses: { wide: ZonePoses; narrow: ZonePoses }
  /** Pages the texts were checked against. */
  sources: readonly string[]
}
