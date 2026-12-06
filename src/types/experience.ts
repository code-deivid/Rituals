import type { RitualId } from './ritual'

/**
 * Data model of the individual ritual experiences.
 *
 * One experience = one `RitualExperience` object. Every collection reuses the
 * same component (RitualScene.vue), the same 3D director (RitualDirector) and
 * the same choreography engine; only this data changes.
 */

/** Pose of the product at one point of the scroll, in viewport terms. */
export interface StagePose {
  /** Centre of the product, as a fraction of the viewport width (0.5 = middle). */
  x: number
  /** Centre of the product, as a fraction of the viewport height. */
  y: number
  /** Product height, as a fraction of the reference size (see `poseToPixels`). */
  size: number
  /** Rotation around the product's own axis, in radians (0 = label front-on). */
  turn: number
  /** Lean towards the camera (positive shows more of the top), in radians. */
  tiltX: number
  /** Sideways lean, in radians. */
  tiltZ: number
  /** Lid lift, in product heights (0 = closed). */
  lidLift: number
  /** Lid lean towards the camera, in radians. */
  lidTilt: number
  /** Light pool under the product, 0–1. */
  glow: number
}

/** A pose pinned to a moment of the scroll: chapter `at` of `chapter`. */
export interface PoseKeyframe extends Partial<StagePose> {
  /** Chapter index (0 = first chapter). */
  chapter: number
  /** Local progress through that chapter, 0–1. */
  at: number
}

/** Visual that accompanies an ingredient. */
export type IngredientVisual =
  | {
      /**
       * Provisional atmosphere drawn by code (soft bokeh in the ingredient's
       * colours). Labelled as provisional in the interface.
       */
      kind: 'atmosphere'
      colors: readonly string[]
      /** Relative amount of particles, 0–1. */
      density: number
      /** Typical particle size, relative (1 = default). */
      size: number
      /** Slow upward drift (petals falling are negative). */
      drift: number
    }
  | {
      /** Final still image (transparent WebP/PNG) under /public/images/ingredients. */
      kind: 'image'
      src: string
      alt: string
    }
  | {
      /** Final 3D model under /public/models/ingredients. */
      kind: 'model'
      src: string
    }

export interface ExperienceIngredient {
  /** Name as Rituals publishes it. */
  name: string
  /** Small line above the name. */
  eyebrow: string
  /** Editorial text; only claims backed by the official pages in `sources`. */
  text: string
  visual: IngredientVisual
  /** True while the visual is a placeholder: the interface says so. */
  provisional: boolean
}

export type ChapterKind = 'intro' | 'opening' | 'ingredient' | 'closing'

export interface ExperienceChapter {
  kind: ChapterKind
  /** Scroll length of the chapter, in viewport heights. */
  length: number
  /** Where the text sits on wide screens; on narrow screens it goes below the product. */
  textSide: 'left' | 'right' | 'center'
  /** Index into `ingredients` for ingredient chapters. */
  ingredient?: number
  eyebrow?: string
  title?: string
  text?: string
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
  ingredients: readonly ExperienceIngredient[]
  chapters: readonly ExperienceChapter[]
  /**
   * Product choreography. `wide` for landscape screens, `narrow` for portrait
   * ones (the text sits under the product there).
   */
  choreography: {
    wide: readonly PoseKeyframe[]
    narrow: readonly PoseKeyframe[]
  }
  closing: {
    title: string
    text: string
  }
  /** Pages the texts were checked against. */
  sources: readonly string[]
}
