import type { RitualId } from './ritual'

/**
 * Data model of the individual ritual experiences.
 *
 * One experience = one `RitualExperience` object. Every collection reuses the
 * same component (RitualScene.vue), the same 3D director (RitualDirector) and
 * the same zone engine; only this data changes.
 *
 * An experience is told in four full-screen zones (presentation, ingredients,
 * properties, closing). They are the resting points of one continuous
 * choreography: one scroll gesture plays the whole journey from one zone to the
 * next, and each zone stays until the visitor scrolls again (see
 * experience/choreography.ts). The last zone is a photographic scene with the
 * product standing on a pedestal (`ExperienceScene`).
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

/** Photograph of the final scene (no product in it: the 3D product stands on its pedestal). */
export interface SceneImage {
  /** Path under /public, e.g. /images/scenes/ayurveda/scene-wide.webp */
  src: string
  srcset?: string
  /** Native size of the file, in px. The placement is computed from it. */
  width: number
  height: number
}

/**
 * Where things are inside the final scene's picture, in fractions of the
 * picture (0–1). The picture covers the screen like `object-fit: cover`; the
 * product is placed from the pedestal's real position after that scaling and
 * cropping, so it stands on it at every resolution.
 */
export interface SceneFraming {
  /** Size of the picture, in px (for the provisional set: its nominal frame). */
  width: number
  height: number
  /** Focal point of the crop (`object-position`), 0–1. */
  focusX: number
  focusY: number
  /**
   * Where the product's base meets the pedestal on screen: the front of its
   * footprint, a little in front of the centre of the top surface.
   */
  contactX: number
  contactY: number
  /** Width of the pedestal's top surface, as a fraction of the picture width. */
  pedestalWidth: number
  /** Product height, as a fraction of the pedestal's top width. */
  productScale: number
  /**
   * Perspective of the pedestal's top surface: height ÷ width of its ellipse
   * in the picture. The contact shadow is drawn with the same perspective.
   */
  surfaceRatio: number
  /** Table line behind the pedestal (provisional set only). */
  horizon: number
}

/** Lighting of the final scene, applied on top of the experience lighting. */
export interface SceneLighting {
  exposure: number
  key: number
  /** Colour of the key light (matches the light in the photograph). */
  keyTint: string
  rim: number
  rimTint: string
  /** Accent light near the base: low, so it reads as the scene's light, not a glow. */
  accentIntensity: number
}

export interface ExperienceScene {
  /**
   * Photographs, landscape and portrait. `null` until they exist: a
   * provisional set (CSS backdrop and a 3D wooden pedestal) is drawn instead and
   * nothing is requested. See ASSETS.md, section 7.
   */
  image: { wide: SceneImage | null; narrow: SceneImage | null }
  framing: { wide: SceneFraming; narrow: SceneFraming }
  lighting: SceneLighting
  /**
   * Contact shadow on the pedestal: darkness (0–1), size (× product width) and
   * shift away from the scene's light (× product width; x to the right, z
   * towards the viewer). The pedestal is seen almost level, so a shadow centred
   * under the jar would stay hidden by it. Drawn over the picture, under the
   * product, flattened by `surfaceRatio`.
   */
  shadow: { opacity: number; size: number; offsetX: number; offsetZ: number }
  /** Colours of the text over the scene. */
  palette: { text: string; muted: string; accent: string }
  /** Colours of the provisional set (wall, table, pedestal wood). */
  provisional: { wall: string; wallLight: string; table: string; wood: string; beam: string }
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
  /** Zone 4: a representative sentence and the way out, over the final scene. */
  closing: { eyebrow: string; quote: string }
  /** The final scene: photograph, pedestal and light. */
  scene: ExperienceScene

  /**
   * Product pose per zone. `wide` for landscape screens, `narrow` for portrait
   * ones (phones and portrait tablets). For `closing`, only turn, tilts and glow
   * are used: position and size come from the scene's pedestal (`scene.framing`).
   */
  poses: { wide: ZonePoses; narrow: ZonePoses }
  /** Pages the texts were checked against. */
  sources: readonly string[]
}
