/**
 * Cubic-bezier easing identical to the CSS timing function, so motion in WebGL
 * (driven by GSAP) and motion in CSS share the same curves.
 */
export function cubicBezier(x1: number, y1: number, x2: number, y2: number): (t: number) => number {
  const sampleX = (t: number) =>
    ((1 - 3 * x2 + 3 * x1) * t + (3 * x2 - 6 * x1)) * t * t + 3 * x1 * t
  const sampleY = (t: number) =>
    ((1 - 3 * y2 + 3 * y1) * t + (3 * y2 - 6 * y1)) * t * t + 3 * y1 * t
  const slopeX = (t: number) =>
    3 * (1 - 3 * x2 + 3 * x1) * t * t + 2 * (3 * x2 - 6 * x1) * t + 3 * x1

  const solveT = (x: number) => {
    let t = x
    for (let i = 0; i < 8; i++) {
      const error = sampleX(t) - x
      if (Math.abs(error) < 1e-6) return t
      const slope = slopeX(t)
      if (Math.abs(slope) < 1e-6) break
      t -= error / slope
    }
    // Bisection fallback for flat regions of the curve.
    let low = 0
    let high = 1
    t = x
    for (let i = 0; i < 24; i++) {
      const value = sampleX(t)
      if (Math.abs(value - x) < 1e-6) break
      if (value < x) low = t
      else high = t
      t = (low + high) / 2
    }
    return t
  }

  return (t: number) => {
    if (t <= 0) return 0
    if (t >= 1) return 1
    return sampleY(solveT(t))
  }
}

/** Shared motion vocabulary. Long, soft settles; no overshoot anywhere. */
export const easings = {
  /** Products: a gentle start and a long deceleration. */
  product: cubicBezier(0.42, 0, 0.08, 1),
  /** Panels and large surfaces (from the HIVEN reference). */
  surface: cubicBezier(0.3, 0, 0.15, 1),
  /** Opacity changes. */
  fade: cubicBezier(0.25, 0.1, 0.25, 1),
} as const

export const motionCss = {
  product: 'cubic-bezier(0.42, 0, 0.08, 1)',
  surface: 'cubic-bezier(0.3, 0, 0.15, 1)',
  fade: 'cubic-bezier(0.25, 0.1, 0.25, 1)',
} as const
