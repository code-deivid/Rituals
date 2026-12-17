import type { ShadowLook } from '@/experience/contactShadow'

/**
 * Photographic setting of a collection on the home carousel: a photograph
 * with its own pedestal (no product, no text in it). The active product stands
 * on that pedestal; the side products keep floating around it.
 *
 * A collection without one (`carouselScene: null`), or whose photograph
 * cannot be loaded, keeps the night-black studio with its coloured light pool.
 */

/** Size of a picture, in px. */
export interface PhotoSize {
  src: string
  width: number
  height: number
}

/**
 * An optimised file made from the source (`npm run optimize:images`): a
 * region of the source (`crop`, in fractions of it) at a smaller size.
 */
export interface CarouselPhotoVariant extends PhotoSize {
  crop: { left: number; top: number; width: number; height: number }
  /**
   * Mobile only: the user's own vertical composition (not a crop of the
   * source). It is drawn as a picture of its own on phones, never stretched
   * over `crop`; `crop` is the part of the source it stands in for (see
   * experience/devicePicture.ts). Protected from `npm run optimize:images`.
   */
  custom?: boolean
}

/**
 * The photograph of a setting: the user's source, never modified, and its
 * optimised variants. Every position (pedestal, framing) is measured on the
 * source, so the page may draw a variant or the source itself (when a variant
 * is missing or fails to load) and the product stands on the same spot.
 */
export interface CarouselPhoto {
  source: PhotoSize
  /** ≈ 1920 × 1080, the whole picture. */
  desktop: CarouselPhotoVariant | null
  /** ≈ 1080 × 1620, a portrait crop around the pedestal, or the user's own picture (`custom`). */
  mobile: CarouselPhotoVariant | null
  /**
   * Last resort when every file above fails (a scene drawn on its custom
   * mobile picture keeps the desktop variant here): drawn as a cover of the
   * same rectangle, never stretched.
   */
  fallback?: PhotoSize | null
}

/**
 * Where the pedestal is in the photograph and how the photograph is cropped,
 * in fractions of the picture. Measured on the photograph itself.
 */
export interface CarouselFraming {
  width: number
  height: number
  /** Focal point of the `cover` crop (0–1). */
  focusX: number
  focusY: number
  /** Extra enlargement over `cover` (default 1): portrait crops raise the pedestal with it. */
  zoom?: number
  /** Keep the pedestal centred when the sides are cropped (portrait screens). */
  centerPedestal?: boolean
  /** Centre of the pedestal's top surface: the product's footprint is centred on it. */
  contactX: number
  contactY: number
  /** Width of the pedestal's top surface (fraction of the picture width). */
  pedestalWidth: number
  /** Height ÷ width of the top surface's ellipse. */
  surfaceRatio: number
  /** Forward lean of the product (radians), to match the camera of the photograph. */
  tilt: number
  /** Height of the active product, as a multiple of the carousel's active height. */
  productScale: number
}

/** Lighting of the product in this setting, over the studio lighting. */
export interface CarouselLighting {
  /** Tone-mapping exposure. */
  exposure: number
  /** Multiplier and colour of the key light (the light of the photograph). */
  key: number
  keyTint: string
  /** Multiplier and colour of the two rim lights. */
  rim: number
  rimTint: string
  /** Multiplier of the coloured accent light near the base. */
  accent: number
  /**
   * Multiplier of the coloured light pool under the product. Low: on stone
   * it would read as a neon light, not as the light of the room.
   */
  glow: number
}

export interface CarouselScene {
  photo: CarouselPhoto
  /**
   * Landscape and portrait screens, in fractions of the source: portrait
   * screens see a part of it around the pedestal.
   */
  framing: { wide: CarouselFraming; narrow: CarouselFraming }
  lighting: CarouselLighting
  shadow: ShadowLook
  /** Width ÷ height of the product silhouette (places its shadow). */
  productAspect: number
  /** Colours of the texts and controls over the photograph. */
  palette: {
    text: string
    muted: string
    /** Fill behind the round arrow buttons, so they read on a light photograph. */
    control: string
    /** Darkness of the soft gradient behind the texts (0–1). */
    scrim: number
  }
}
