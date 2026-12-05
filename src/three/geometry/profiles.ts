/**
 * Half-section profiles of the packaging, revolved later with LatheGeometry.
 *
 * Profiles are drawn in "body radius" units (the jar body radius is 1) and then
 * normalised so the whole product is exactly 1 unit tall, with its base at
 * y = -0.5. Every model, procedural or GLB, follows that convention, so the
 * carousel can place any of them without knowing what they are.
 */
export interface ProfilePoint {
  x: number
  y: number
}

export interface ProductProfiles {
  body: ProfilePoint[]
  lid: ProfilePoint[]
  /** Vertical extent and radius of the printed area, in normalised units. */
  label: { bottom: number; top: number; radius: number; arc: number }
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
 * Whipped-cream jar: a squat frosted body with a soft rounded base and a small
 * shoulder, and a turned lid of almost the same diameter. Proportions follow the
 * art-direction reference (lid ≈ one third of the total height).
 */
export function createJarProfiles(samples = 120): ProductProfiles {
  const bodyHeight = 1.3
  const baseCorner = 0.16
  const shoulder = 0.05
  const neckRadius = 0.93
  const neckHeight = 0.09
  const lidGap = 0.012
  const lidHeight = 0.66
  const lidRadius = 1.012
  const lidTopCorner = 0.075
  const lidBottomCorner = 0.022
  const total = bodyHeight + lidGap + lidHeight

  const body: ProfilePoint[] = [
    { x: 0, y: 0 },
    { x: 1 - baseCorner, y: 0 },
    ...arc(1 - baseCorner, baseCorner, baseCorner, baseCorner, -QUARTER, 0, 14),
    { x: 1, y: bodyHeight - shoulder },
    ...arc(1 - shoulder, bodyHeight - shoulder, shoulder, shoulder, 0, QUARTER, 8),
    { x: neckRadius, y: bodyHeight },
    { x: neckRadius, y: bodyHeight + neckHeight },
    { x: 0, y: bodyHeight + neckHeight },
  ]

  const lidBottom = bodyHeight + lidGap
  const lidTop = lidBottom + lidHeight
  const lid: ProfilePoint[] = [
    { x: 0, y: lidBottom },
    { x: lidRadius - lidBottomCorner, y: lidBottom },
    ...arc(
      lidRadius - lidBottomCorner,
      lidBottom + lidBottomCorner,
      lidBottomCorner,
      lidBottomCorner,
      -QUARTER,
      0,
      6,
    ),
    { x: lidRadius, y: lidTop - lidTopCorner },
    ...arc(
      lidRadius - lidTopCorner,
      lidTop - lidTopCorner,
      lidTopCorner,
      lidTopCorner,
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
      bottom: 0.2 / total - 0.5,
      top: 1.22 / total - 0.5,
      radius: 1.0025 / total,
      arc: Math.PI * 0.92,
    },
    maxRadius: lidRadius / total,
  }
}

/**
 * Tall flacon for Homme: a straight body with a soft, elliptical shoulder, a
 * narrow neck and a cylindrical cap.
 *
 * PROVISIONAL: the proportions approximate a men's grooming bottle and must be
 * checked against the real Homme packshot before it is presented as final.
 */
export function createFlaconProfiles(samples = 140): ProductProfiles {
  const bodyRadius = 0.6
  const bodyHeight = 1.72
  const baseCorner = 0.09
  const shoulderHeight = 0.3
  const neckRadius = 0.22
  const capBottom = 2.04
  const capHeight = 0.5
  const capRadius = 0.3
  const capCorner = 0.035
  const total = capBottom + capHeight

  const body: ProfilePoint[] = [
    { x: 0, y: 0 },
    { x: bodyRadius - baseCorner, y: 0 },
    ...arc(bodyRadius - baseCorner, baseCorner, baseCorner, baseCorner, -QUARTER, 0, 10),
    { x: bodyRadius, y: bodyHeight },
    ...arc(neckRadius, bodyHeight, bodyRadius - neckRadius, shoulderHeight, 0, QUARTER, 24),
    { x: neckRadius, y: capBottom + 0.12 },
    { x: 0, y: capBottom + 0.12 },
  ]

  const capTop = capBottom + capHeight
  const lid: ProfilePoint[] = [
    { x: 0, y: capBottom },
    { x: capRadius - capCorner, y: capBottom },
    ...arc(capRadius - capCorner, capBottom + capCorner, capCorner, capCorner, -QUARTER, 0, 6),
    { x: capRadius, y: capTop - capCorner },
    ...arc(capRadius - capCorner, capTop - capCorner, capCorner, capCorner, 0, QUARTER, 6),
    { x: 0, y: capTop },
  ]

  return {
    body: normalise(resampleByArcLength(body, samples), total),
    lid: normalise(resampleByArcLength(lid, Math.round(samples * 0.5)), total),
    label: {
      bottom: 0.34 / total - 0.5,
      top: 1.5 / total - 0.5,
      radius: (bodyRadius * 1.004) / total,
      arc: Math.PI * 0.85,
    },
    maxRadius: bodyRadius / total,
  }
}
