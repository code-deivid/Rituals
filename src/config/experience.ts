/**
 * Every tunable value of the 3D carousel and its studio lighting, in one place.
 *
 * Change a number here and the whole experience follows; nothing else needs to
 * be edited. Distances and sizes are relative to the height of the active
 * product, so they hold at every viewport size.
 */

export type CarouselLayoutMode = 'compact' | 'medium' | 'wide'

/**
 * How products turn on their own axis while they glide.
 * - `full-turn`: every product makes `revolutions` complete turns per step, as in
 *   the KALAPA motion reference (it shows the side and back, then lands front-on).
 * - `swing`: products turn up to `swingAmplitude` radians mid-glide and return.
 * Both are pure functions of the carousel position, so the selected product
 * always ends exactly front-on.
 */
export type GlideRotationMode = 'full-turn' | 'swing'

export interface LayoutPreset {
  /** Active product height, as a fraction of the viewport width and height (the smaller wins). */
  heightOfWidth: number
  heightOfHeight: number
  /** Desktop only: height drawn on a 1440 × 900 canvas, scaled with the viewport. */
  designHeight?: number
  minHeight: number
  maxHeight: number
  /** Vertical centre of the active product, as a fraction of the viewport height. */
  centerY: number
  /** Distance from the centre to slots 1…4, in active-product heights. */
  slotOffsets: [number, number, number, number]
  /** Uniform scale of slots 1…4 (the active slot is always 1). */
  slotScales: [number, number, number, number]
  /**
   * Products shown on each side of the active one at rest (1–3). The others
   * wait just off-screen, slide in from their side when the carousel moves
   * towards them, and are neither drawn nor prepared on the GPU until they
   * are needed (the carousel loads `neighbours + 1` on each side ahead of the
   * navigation).
   */
  neighbours: 1 | 2 | 3
}

export const carouselConfig = {
  transition: {
    /** Seconds for a one-step move (the brief asks for 750–1000 ms). */
    stepDuration: 0.95,
    /** Extra seconds per additional step when jumping several collections. */
    extraPerStep: 0.18,
    /** Long, soft deceleration with no overshoot. CSS-style cubic-bezier. */
    ease: [0.42, 0, 0.08, 1] as [number, number, number, number],
    /** Furthest the target may run ahead of the motion when keys repeat. */
    maxLead: 2,
  },

  rotation: {
    mode: 'full-turn' as GlideRotationMode,
    /** Turns per step in `full-turn` mode (KALAPA: 1). */
    revolutions: 1,
    /** Peak angle in `swing` mode, radians. */
    swingAmplitude: Math.PI * 0.38,
    /** Side products turn their label towards the centre: radians per slot… */
    inwardTurnPerSlot: 0.2,
    /** …up to this angle. */
    maxInwardTurn: 0.42,
  },

  tilt: {
    /** Lean of the first side product, in degrees (outwards). */
    firstSlotDegrees: 11,
    /** Extra lean for each further slot, in degrees. */
    perSlotDegrees: 2,
  },

  /** Side products sit slightly higher than the active one (fraction of its height). */
  sideLift: 0.05,
  /** Side products sit further back, in world units per slot. */
  depthPerSlot: 0.32,

  presence: {
    /** Brightness of the first side product (active = 1). */
    firstSlot: 0.52,
    perSlotFalloff: 0.07,
    minimum: 0.3,
  },

  layouts: {
    compact: {
      heightOfWidth: 0.6,
      heightOfHeight: 0.29,
      minHeight: 140,
      maxHeight: 330,
      centerY: 0.43,
      slotOffsets: [1.0, 1.55, 2.05, 2.5],
      slotScales: [0.55, 0.5, 0.46, 0.43],
      // Phones and portrait tablets: the selected product and one on each side.
      neighbours: 1,
    },
    medium: {
      heightOfWidth: 0.34,
      heightOfHeight: 0.34,
      minHeight: 200,
      maxHeight: 400,
      centerY: 0.44,
      slotOffsets: [0.84, 1.26, 1.66, 2.05],
      slotScales: [0.52, 0.48, 0.45, 0.43],
      // Landscape tablets and small laptops: two on each side.
      neighbours: 2,
    },
    wide: {
      heightOfWidth: 1,
      heightOfHeight: 1,
      designHeight: 350,
      minHeight: 220,
      maxHeight: 640,
      centerY: 0.45,
      slotOffsets: [0.8, 1.19, 1.56, 1.93],
      slotScales: [0.5, 0.47, 0.45, 0.43],
      // Desktop: unchanged, three on each side.
      neighbours: 3,
    },
  } satisfies Record<CarouselLayoutMode, LayoutPreset>,

  glow: {
    /** Overall strength of the light pool under each product. */
    intensity: 0.85,
    /** Pool width relative to the product's diameter, and height relative to its height. */
    width: 1.6,
    height: 0.34,
    /** Strength of the inner glow near the base of the body. */
    baseGlow: 0.26,
    /**
     * Only the active product has a light pool. It fades out over this fraction
     * of a step as the product leaves the centre (and the incoming one fades in
     * symmetrically): 1 gives a constant total while they cross.
     */
    fadeDistance: 1,
  },
} as const

export const lightingConfig = {
  exposure: 0.95,
  /** Strength of the blurred studio environment (reflections and fill). */
  environment: 0.42,
  key: { color: '#fff4e6', intensity: 1.15, position: [-3.5, 4.5, 6] as const },
  rimLeft: { color: '#e8eefc', intensity: 1.6, position: [-5, 2.5, -4] as const },
  rimRight: { color: '#e8eefc', intensity: 1.25, position: [5, 2, -4] as const },
  fill: { color: '#ffffff', intensity: 0.3, position: [2, -1, 6] as const },
  /** Coloured light at the base of the active product. */
  accent: { intensity: 0.7, reach: 2.4 },
  /**
   * Soft boxes added to the environment: they draw the long vertical highlights
   * of product photography on the lids and the clearcoat.
   */
  softboxes: [
    { position: [-4.5, 1.2, 3] as const, size: [1.4, 6] as const, intensity: 9 },
    { position: [4.8, 0.8, 2] as const, size: [0.8, 5] as const, intensity: 5 },
    { position: [0, 6, 1] as const, size: [5, 1.2] as const, intensity: 3 },
  ],
} as const

/**
 * Visual height of each packaging family relative to a cream jar. Products
 * stand on a common base line.
 */
export const packagingDisplayHeight = {
  'cream-jar': 1,
} as const
