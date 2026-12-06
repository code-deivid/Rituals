import { carouselConfig, type CarouselLayoutMode, type LayoutPreset } from '@/config/experience'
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
export type { CarouselLayoutMode } from '@/config/experience'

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
  /** Lean towards the camera. Always 0 in the carousel; set by the ritual experience. */
  tiltX: number
  turnY: number
  presence: number
  glow: number
  /** Lid lift (product heights) and lid lean. Always 0 in the carousel. */
  lidLift: number
  lidTilt: number
}

const DEG = Math.PI / 180

export function getLayoutMode({ width, height }: Viewport): CarouselLayoutMode {
  if (width < 640 || (width < 900 && height > width)) return 'compact'
  if (width < 1100) return 'medium'
  return 'wide'
}

function presetHeight(mode: CarouselLayoutMode, { width, height }: Viewport): number {
  const preset: LayoutPreset = carouselConfig.layouts[mode]
  const portraitTablet = mode === 'medium' && height > width
  const raw = preset.designHeight
    ? preset.designHeight * Math.min(width / 1440, height / 900)
    : Math.min(
        width * (portraitTablet ? preset.heightOfWidth * 1.3 : preset.heightOfWidth),
        height * preset.heightOfHeight,
      )
  return clamp(raw, preset.minHeight, preset.maxHeight)
}

export function computeCarouselMetrics(viewport: Viewport): CarouselMetrics {
  const mode = getLayoutMode(viewport)
  const preset = carouselConfig.layouts[mode]
  const activeHeight = Math.round(presetHeight(mode, viewport))
  const centerX = viewport.width / 2
  const centerY = Math.round(viewport.height * preset.centerY)

  const slotOffsets = [0, ...preset.slotOffsets].map((factor) => factor * activeHeight)
  const slotScales = [1, ...preset.slotScales]
  // The outermost slot is where products wrap around the ring: keep it fully
  // off-screen so the jump from one side to the other is never visible.
  const lastScale = slotScales[slotScales.length - 1] ?? 0.4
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
    slotScales,
    sideLift: activeHeight * carouselConfig.sideLift,
    activeBottom: centerY + activeHeight / 2,
  }
}

export function createPose(): ProductPose {
  return {
    distance: 0,
    x: 0,
    y: 0,
    height: 0,
    depth: 0,
    tiltZ: 0,
    tiltX: 0,
    turnY: 0,
    presence: 1,
    glow: 0,
    lidLift: 0,
    lidTilt: 0,
  }
}

/**
 * Extra rotation of every product around its own axis while the carousel
 * glides. It depends only on the position, is zero on every slot (products
 * always land front-on) and runs backwards when navigation does.
 */
export function glideRotation(position: number, direction: number = 1): number {
  const { rotation } = carouselConfig
  const glide = position - Math.floor(position)
  if (rotation.mode === 'full-turn') return -Math.PI * 2 * rotation.revolutions * glide
  return -rotation.swingAmplitude * Math.sin(Math.PI * glide) * direction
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
  const { tilt, rotation, presence, glow } = carouselConfig
  out.depth = -carouselConfig.depthPerSlot * Math.min(away, 3)
  out.tiltX = 0
  out.lidLift = 0
  out.lidTilt = 0
  // Side products lean outwards: right ones to the right, left ones to the left.
  out.tiltZ =
    -side * (tilt.firstSlotDegrees * DEG * near + tilt.perSlotDegrees * DEG * Math.max(away - 1, 0))
  // …and turn slightly towards the centre, like bottles arranged on a shelf.
  out.turnY = -clamp(
    distance * rotation.inwardTurnPerSlot,
    -rotation.maxInwardTurn,
    rotation.maxInwardTurn,
  )
  out.presence =
    away < 1
      ? lerp(1, presence.firstSlot, near)
      : Math.max(presence.minimum, presence.firstSlot - presence.perSlotFalloff * (away - 1))
  // Only the product at the centre glows; side products are exactly 0.
  const fade = Math.min(away / glow.fadeDistance, 1)
  out.glow = 1 - fade * fade * (3 - 2 * fade)
  return out
}
