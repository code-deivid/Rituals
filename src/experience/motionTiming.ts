import { gsap } from 'gsap'

/**
 * How GSAP counts the time of a frame that took too long (Phase 4.6).
 *
 * By default GSAP only absorbs a stall of more than 500 ms: a shorter one is
 * added to every running tween at once, so a 150 ms frame in the middle of a
 * transition (the page busy mounting a ritual, the browser compiling what it
 * needs to draw its pictures for the first time) makes the product jump a
 * third of its way. With a threshold of 100 ms such a frame counts as 33 ms:
 * the movement waits instead of jumping. Curves and durations are the same;
 * normal frames (and sustained slow ones under 100 ms) are untouched.
 */
export const LAG_THRESHOLD_MS = 100
export const LAG_ADJUSTED_MS = 33

export function configureMotionTiming(options: { gsapDefault?: boolean } = {}) {
  if (options.gsapDefault) gsap.ticker.lagSmoothing(500, 33)
  else gsap.ticker.lagSmoothing(LAG_THRESHOLD_MS, LAG_ADJUSTED_MS)
}
