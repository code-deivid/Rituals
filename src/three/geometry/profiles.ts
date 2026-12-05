/**
 * Half-section profiles of the packaging, revolved later with LatheGeometry.
 *
 * Profiles are drawn in "body radius" units (the jar body radius is 1) and then
 * normalised so the whole product is exactly 1 unit tall, with its base at
 * y = -0.5. Every model, procedural or GLB, follows that convention, so the
 * carousel can place any of them without knowing what they are.
 */
import {
  DEFAULT_FOAM_CAN,
  DEFAULT_JAR,
  type FoamCanDimensions,
  type JarDimensions,
} from '@/types/packaging'

export interface ProfilePoint {
  x: number
  y: number
}

export interface ProductProfiles {
  body: ProfilePoint[]
  lid: ProfilePoint[]
  /** Vertical extent and radius of the printed area, in normalised units. */
  label: { bottom: number; top: number; radius: number; arc: number }
  /** Top of the body (where the lid or cap starts), normalised. */
  bodyTop: number
  /** Widest radius, in normalised units (useful for glow and layout). */
  maxRadius: number
}

function arc(
  centerX: number,
  centerY: number,
  radiusX: number,
  radiusY: number,
  fromAngle: number,
  toAngle: number,
  steps: number,
): ProfilePoint[] {
  const points: ProfilePoint[] = []
  for (let i = 0; i <= steps; i++) {
    const angle = fromAngle + ((toAngle - fromAngle) * i) / steps
    points.push({ x: centerX + Math.cos(angle) * radiusX, y: centerY + Math.sin(angle) * radiusY })
  }
  return points
}

const QUARTER = Math.PI / 2

export function profileLength(points: readonly ProfilePoint[]): number {
  let length = 0
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]
    const b = points[i]
    if (a && b) length += Math.hypot(b.x - a.x, b.y - a.y)
  }
  return length
}

/**
 * Resamples a polyline at equal arc-length steps. LatheGeometry assigns its V
 * texture coordinate by point index, so equal spacing gives undistorted textures.
 * Points closer than `1e-6` are merged first.
 */
export function resampleByArcLength(
  points: readonly ProfilePoint[],
  count: number,
): ProfilePoint[] {
  const clean: ProfilePoint[] = []
  for (const point of points) {
    const previous = clean[clean.length - 1]
    if (!previous || Math.hypot(point.x - previous.x, point.y - previous.y) > 1e-6) {
      clean.push(point)
    }
  }
  const total = profileLength(clean)
  const first = clean[0]
  if (!first || total === 0) return clean

  const result: ProfilePoint[] = [{ ...first }]
  let segment = 1
  let walked = 0
  for (let i = 1; i < count - 1; i++) {
    const target = (total * i) / (count - 1)
    while (segment < clean.length) {
      const a = clean[segment - 1]
      const b = clean[segment]
      if (!a || !b) break
      const length = Math.hypot(b.x - a.x, b.y - a.y)
      if (walked + length >= target) {
        const t = (target - walked) / length
        result.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })
        break
      }
      walked += length
      segment++
    }
  }
  const last = clean[clean.length - 1]
  if (last) result.push({ ...last })
  return result
}

function normalise(points: ProfilePoint[], totalHeight: number): ProfilePoint[] {
  return points.map((point) => ({
    x: Math.max(0, point.x / totalHeight),
    y: point.y / totalHeight - 0.5,
  }))
}

/**
 * Whipped body cream jar: a frosted body with a soft rounded base and a small
 * shoulder, and a turned lid of almost the same diameter.
 */
export function createJarProfiles(
  overrides: Partial<JarDimensions> = {},
  samples = 120,
): ProductProfiles {
  const d: JarDimensions = { ...DEFAULT_JAR, ...overrides }
  const total = d.bodyHeight + d.lidGap + d.lidHeight

  const body: ProfilePoint[] = [
    { x: 0, y: 0 },
    { x: 1 - d.baseCorner, y: 0 },
    ...arc(1 - d.baseCorner, d.baseCorner, d.baseCorner, d.baseCorner, -QUARTER, 0, 14),
    { x: 1, y: d.bodyHeight - d.shoulder },
    ...arc(1 - d.shoulder, d.bodyHeight - d.shoulder, d.shoulder, d.shoulder, 0, QUARTER, 8),
    { x: d.neckRadius, y: d.bodyHeight },
    { x: d.neckRadius, y: d.bodyHeight + d.neckHeight },
    { x: 0, y: d.bodyHeight + d.neckHeight },
  ]

  const lidBottom = d.bodyHeight + d.lidGap
  const lidTop = lidBottom + d.lidHeight
  const r = d.lidRadius
  const lid: ProfilePoint[] = [
    { x: 0, y: lidBottom },
    { x: r - d.lidBottomCorner, y: lidBottom },
    ...arc(
      r - d.lidBottomCorner,
      lidBottom + d.lidBottomCorner,
      d.lidBottomCorner,
      d.lidBottomCorner,
      -QUARTER,
      0,
      6,
    ),
    { x: r, y: lidTop - d.lidTopCorner },
    ...arc(
      r - d.lidTopCorner,
      lidTop - d.lidTopCorner,
      d.lidTopCorner,
      d.lidTopCorner,
      0,
      QUARTER,
      12,
    ),
    { x: 0, y: lidTop },
  ]

  return {
    body: normalise(resampleByArcLength(body, samples), total),
    lid: normalise(resampleByArcLength(lid, Math.round(samples * 0.8)), total),
    label: {
      bottom: d.labelBottom / total - 0.5,
      top: d.labelTop / total - 0.5,
      radius: 1.0025 / total,
      arc: (d.labelArcDegrees * Math.PI) / 180,
    },
    bodyTop: d.bodyHeight / total - 0.5,
    maxRadius: Math.max(1, r) / total,
  }
}

/**
 * Foaming shower gel can: a straight aluminium body, a domed shoulder hidden
 * under a twist cap of almost the same diameter.
 */
export function createFoamCanProfiles(
  overrides: Partial<FoamCanDimensions> = {},
  samples = 160,
): ProductProfiles {
  const d: FoamCanDimensions = { ...DEFAULT_FOAM_CAN, ...overrides }
  const capBottom = d.bodyHeight + d.capGap
  const total = capBottom + d.capHeight

  const body: ProfilePoint[] = [
    { x: 0, y: 0 },
    { x: 1 - d.baseCorner, y: 0 },
    ...arc(1 - d.baseCorner, d.baseCorner, d.baseCorner, d.baseCorner, -QUARTER, 0, 10),
    { x: 1, y: d.bodyHeight },
    ...arc(d.neckRadius, d.bodyHeight, 1 - d.neckRadius, d.shoulderHeight, 0, QUARTER, 16),
    { x: 0, y: d.bodyHeight + d.shoulderHeight },
  ]

  const capTop = capBottom + d.capHeight
  const r = d.capRadius
  const lid: ProfilePoint[] = [
    { x: 0, y: capBottom },
    { x: r - d.capBottomCorner, y: capBottom },
    ...arc(
      r - d.capBottomCorner,
      capBottom + d.capBottomCorner,
      d.capBottomCorner,
      d.capBottomCorner,
      -QUARTER,
      0,
      6,
    ),
    { x: r, y: capTop - d.capTopCorner },
    ...arc(
      r - d.capTopCorner,
      capTop - d.capTopCorner,
      d.capTopCorner,
      d.capTopCorner,
      0,
      QUARTER,
      10,
    ),
    { x: 0, y: capTop },
  ]

  return {
    body: normalise(resampleByArcLength(body, samples), total),
    lid: normalise(resampleByArcLength(lid, Math.round(samples * 0.5)), total),
    label: {
      bottom: d.labelBottom / total - 0.5,
      top: d.labelTop / total - 0.5,
      radius: 1.003 / total,
      arc: (d.labelArcDegrees * Math.PI) / 180,
    },
    bodyTop: d.bodyHeight / total - 0.5,
    maxRadius: 1 / total,
  }
}

/** Pixel size a label texture must have to wrap the band without distortion. */
export function labelTextureSize(
  profiles: ProductProfiles,
  width: number,
): { width: number; height: number } {
  const { label } = profiles
  const height = Math.round((width * (label.top - label.bottom)) / (label.radius * label.arc))
  return { width, height }
}
