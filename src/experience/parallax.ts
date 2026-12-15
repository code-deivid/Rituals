import {
  shadowOffsets,
  type DecorDrift,
  type DecorItem,
  type DecorShadow,
} from './compositionSchema'

/**
 * Parallax of a scene's decorative layers: pure functions, so the layout and
 * the motion can be tested without a browser.
 *
 * Every element is placed in fractions of the scene picture, inside the same
 * cover rectangle as the photograph (`coverRect`): it follows the crop and the
 * scale of the picture at every resolution. Its motion comes from CSS custom
 * properties set by one controller each (no listener or animation per element):
 * - `--px`, `--py` and the slower `--pxs`, `--pys` (−1…1, damped): the cursor;
 * - `--slide` (−1…1): the scene's vertical slide between zones;
 * each multiplied by the element's own depth.
 */

/** An element ready to draw. */
export interface ResolvedDecor {
  id: string
  name: string
  src: string
  width: number
  height: number
  placement: { x: number; y: number; width: number; rotate: number; flip: boolean }
  anchor: { x: number; y: number }
  depth: number
  /** Share of the parallax per axis. */
  parallax: { x: number; y: number }
  /**
   * How much it follows the slow cursor instead of the fast one (0–0.55), from
   * its id: neighbours never move in lockstep.
   */
  lag: number
  layer: 'back' | 'front'
  order: number
  opacity: number
  /** Both shifts resolved: files from before the vertical one read it as 0. */
  shadow: Required<DecorShadow> | null
  light: number
  blur: number
  drift: DecorDrift | null
}

/** Vertical share of the parallax for objects standing on the table. */
export const RESTING_VERTICAL = 0.15
/**
 * Extra vertical travel during a slide between scenes, per px of depth: nearer
 * layers move a little further than the photograph, which gives the slide its
 * depth (at most `depth × SLIDE_DEPTH` px, half-way through).
 */
export const SLIDE_DEPTH = 1.4
/** Time constants of the cursor damping, in seconds (≈ 95 % reached in 3τ). */
export const PARALLAX_DAMPING = 0.42
export const PARALLAX_DAMPING_SLOW = 0.95
/** Largest share of the slow cursor in an element's motion. */
export const MAX_LAG = 0.55

/** Stable 0–1 value from a string (FNV-1a). */
export function hashUnit(text: string): number {
  let hash = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193)
  }
  return (hash >>> 0) / 0xffffffff
}

/** The visible elements of one layer, in drawing order. */
export function resolveItems(
  items: readonly DecorItem[],
  layer: 'back' | 'front',
): ResolvedDecor[] {
  return items
    .filter((item) => item.visible && item.layer === layer)
    .map((item) => ({
      id: item.id,
      name: item.name,
      src: item.asset.src,
      width: item.asset.width,
      height: item.asset.height,
      placement: { x: item.x, y: item.y, width: item.size, rotate: item.rotate, flip: item.flip },
      anchor: item.anchor,
      depth: item.depth,
      parallax: item.parallax,
      lag: hashUnit(item.id) * MAX_LAG,
      layer: item.layer,
      order: item.order,
      opacity: item.opacity,
      shadow: item.shadow ? { ...item.shadow, offsetY: shadowOffsets(item.shadow).y } : null,
      light: item.light,
      blur: item.blur,
      drift: item.drift,
    }))
    .sort((a, b) => a.order - b.order)
}

/**
 * Offset of an element, in px, for a cursor position and a slide: what the
 * CSS computes from the custom properties (kept here for the tests). Opposite
 * to the cursor, as when the eye moves; `slow` is the slower damped cursor.
 */
export function decorOffset(
  item: Pick<ResolvedDecor, 'depth' | 'parallax' | 'lag'>,
  pointer: { x: number; y: number },
  slide = 0,
  slow: { x: number; y: number } = pointer,
): { x: number; y: number } {
  const mix = (fast: number, late: number) => fast * (1 - item.lag) + late * item.lag
  return {
    x: -mix(pointer.x, slow.x) * item.depth * item.parallax.x,
    y:
      -mix(pointer.y, slow.y) * item.depth * item.parallax.y +
      slide * item.depth * SLIDE_DEPTH * Math.min(item.parallax.y, 1),
  }
}

/** Cursor position relative to the screen centre, −1…1 on each axis. */
export function pointerToParallax(
  clientX: number,
  clientY: number,
  viewport: { width: number; height: number },
): { x: number; y: number } {
  const clamp = (value: number) => Math.min(Math.max(value, -1), 1)
  return {
    x: clamp((clientX / Math.max(viewport.width, 1)) * 2 - 1),
    y: clamp((clientY / Math.max(viewport.height, 1)) * 2 - 1),
  }
}

/**
 * Exponential damping towards a target, independent of the frame rate: it
 * eases in as the cursor moves and settles without stopping dead.
 */
export function damp(current: number, target: number, seconds: number, tau = PARALLAX_DAMPING) {
  if (seconds <= 0) return current
  return target + (current - target) * Math.exp(-seconds / tau)
}
