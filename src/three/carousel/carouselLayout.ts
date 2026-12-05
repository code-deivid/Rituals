import { clamp, lerp, ringDelta, sampleTable } from '@/utils/math'
import type { Viewport } from '../core/screenSpace'

/**
 * Pure layout of the carousel, in CSS pixels. Kept free of Three.js so it can be
 * unit-tested and shared with the HTML layer (captions sit under the active
 * product using `activeBottom`).
 *
 * Every product is scaled uniformly: `height` is the only size the layout
 * produces. Perspective comes from the real camera and the Y/Z rotations, never
 * from squashing one axis.
 */
export type CarouselLayoutMode = 'compact' | 'medium' | 'wide'

export interface CarouselMetrics {
  viewport: Viewport
  mode: CarouselLayoutMode
  centerX: number
  centerY: number
  /** Height of the active product, in px. */
  activeHeight: number
  /** Horizontal distance from the centre for slots 0…4, in px. */
  slotOffsets: number[]
  /** Uniform scale for slots 0…4. */
  slotScales: number[]
  /** How much the side products sit above the active one, in px. */
  sideLift: number
  /** Bottom edge of the active product, in px from the top of the viewport. */
  activeBottom: number
}

export interface ProductPose {
  /** Signed ring distance to the active slot (negative = left). */
  distance: number
  x: number
  y: number
  height: number
  /** World-space depth (towards the camera is positive). */
  depth: number
  tiltZ: number
  turnY: number
  presence: number
  glow: number
}

const DEG = Math.PI / 180

interface ModePreset {
  heightFor(viewport: Viewport): number
  centerY: number
  /** Offsets as multiples of the active height. */
  offsets: number[]
  scales: number[]
}

const presets: Record<CarouselLayoutMode, ModePreset> = {
  compact: {
    heightFor: ({ width, height }) => clamp(Math.min(width * 0.6, height * 0.29), 140, 330),
    centerY: 0.43,
    offsets: [0, 1.0, 1.55, 2.05, 2.5],
    scales: [1, 0.55, 0.5, 0.46, 0.43],
  },
  medium: {
    // Portrait tablets have height to spare: the product grows into it.
    heightFor: ({ width, height }) =>
      clamp(Math.min(width * (height > width ? 0.44 : 0.34), height * 0.34), 200, 400),
    centerY: 0.44,
    offsets: [0, 0.84, 1.26, 1.66, 2.05],
    scales: [1, 0.52, 0.48, 0.45, 0.43],
  },
  wide: {
    heightFor: ({ width, height }) => clamp(350 * Math.min(width / 1440, height / 900), 220, 640),
    centerY: 0.45,
    offsets: [0, 0.8, 1.19, 1.56, 1.93],
    scales: [1, 0.5, 0.47, 0.45, 0.43],
  },
}

export function getLayoutMode({ width, height }: Viewport): CarouselLayoutMode {
  if (width < 640 || (width < 900 && height > width)) return 'compact'
  if (width < 1100) return 'medium'
  return 'wide'
}

export function computeCarouselMetrics(viewport: Viewport): CarouselMetrics {
  const mode = getLayoutMode(viewport)
  const preset = presets[mode]
  const activeHeight = Math.round(preset.heightFor(viewport))
  const centerX = viewport.width / 2
  const centerY = Math.round(viewport.height * preset.centerY)

  const slotOffsets = preset.offsets.map((factor) => factor * activeHeight)
  // The outermost slot is where products wrap around the ring: keep it fully
  // off-screen so the jump from one side to the other is never visible.
  const lastScale = preset.scales[preset.scales.length - 1] ?? 0.4
  const offscreen = viewport.width / 2 + activeHeight * lastScale * 0.8 + 24
  const lastIndex = slotOffsets.length - 1
  slotOffsets[lastIndex] = Math.max(slotOffsets[lastIndex] ?? 0, offscreen)
  for (let i = lastIndex - 1; i > 0; i--) {
    slotOffsets[i] = Math.min(slotOffsets[i] ?? 0, slotOffsets[i + 1] ?? 0)
  }

  return {
    viewport,
    mode,
    centerX,
    centerY,
    activeHeight,
    slotOffsets,
    slotScales: [...preset.scales],
    sideLift: activeHeight * 0.05,
    activeBottom: centerY + activeHeight / 2,
  }
}

export function createPose(): ProductPose {
  return { distance: 0, x: 0, y: 0, height: 0, depth: 0, tiltZ: 0, turnY: 0, presence: 1, glow: 0 }
}

/**
 * Pose of product `index` when the carousel sits at continuous `position`.
 * `position` is unbounded (it keeps counting across laps); the ring distance is
 * wrapped so navigation is circular.
 */
export function computeProductPose(
  index: number,
  position: number,
  count: number,
  metrics: CarouselMetrics,
  out: ProductPose = createPose(),
): ProductPose {
  const distance = ringDelta(position, index, count)
  const away = Math.abs(distance)
  const side = Math.sign(distance)
  const near = Math.min(away, 1)

  out.distance = distance
  out.x = metrics.centerX + side * sampleTable(metrics.slotOffsets, away)
  out.y = metrics.centerY - metrics.sideLift * near
  out.height = metrics.activeHeight * sampleTable(metrics.slotScales, away)
  out.depth = -0.32 * Math.min(away, 3)
  // Side products lean outwards: right ones to the right, left ones to the left.
  out.tiltZ = -side * (11 * DEG * near + 2 * DEG * Math.max(away - 1, 0))
  // …and turn slightly towards the centre, like bottles arranged on a shelf.
  out.turnY = -clamp(distance * 0.2, -0.42, 0.42)
  out.presence = away < 1 ? lerp(1, 0.52, near) : Math.max(0.3, 0.52 - 0.07 * (away - 1))
  const glowEase = near * near * (3 - 2 * near)
  out.glow = away < 1 ? lerp(1, 0.3, glowEase) : Math.max(0, 0.3 - 0.08 * (away - 1))
  return out
}
