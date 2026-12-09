import type { DecorDrift } from './compositionSchema'
import { decorOffset, type ResolvedDecor } from './parallax'

/**
 * Motion of the decorative layers of every photographic scene (any
 * collection): the cursor parallax, the slide between zones and the slow
 * ambient drift.
 *
 * It replaces custom properties inherited by whole layers. A change of
 * `--slide` or `--px` on a layer made the browser recompute the style of every
 * element under it, and re-resolve the drift keyframes that used `var()`, on
 * every frame. Here:
 * - each element that moves gets its own offset in its own `transform`
 *   (`translate3d`), written only when it changed, in one pass per frame
 *   (`flush`), with no reads in between;
 * - elements that never move (depth 0, or no parallax share) are never
 *   written;
 * - a zone out of sight is not updated at all; it catches up in the same pass
 *   in which it becomes visible again;
 * - the drift is a Web Animation with its keyframes computed once (only
 *   `transform`), so it runs on the compositor and nothing on the main thread
 *   touches it; it is paused while its zone is out of sight, while the tab is
 *   hidden, while the Scene Editor freezes the scene and with reduced motion.
 *
 * The three motions stay independent, as before: the anchor (`translate`, in
 * CSS) and the parallax and slide (`transform`) on `.decor`, the drift on
 * `.decor__body`, the editor's rotation and flip on the image.
 */

/** Easing between two keyframes of the drift (as the former CSS animation). */
export const DRIFT_EASING = 'ease-in-out'

/** Keyframes of an element's drift: a slow loop around its place. */
export function driftKeyframes(drift: Pick<DecorDrift, 'x' | 'y' | 'rotate'>): Keyframe[] {
  const { x, y, rotate } = drift
  const frame = (offset: number, dx: number, dy: number, dr: number): Keyframe => ({
    offset,
    easing: DRIFT_EASING,
    transform: `translate3d(${dx}px, ${dy}px, 0px) rotate(${dr}deg)`,
  })
  return [
    frame(0, 0, 0, 0),
    frame(0.25, x, y * 0.45, rotate),
    frame(0.5, x * 0.15, y, rotate * 0.2),
    frame(0.75, x * -0.7, y * 0.5, rotate * -0.65),
    frame(1, 0, 0, 0),
  ]
}

/** Timing of the drift: endless, starting part-way through its loop (`phase`). */
export function driftTiming(
  drift: Pick<DecorDrift, 'seconds' | 'phase'>,
): KeyframeAnimationOptions {
  const duration = drift.seconds * 1000
  return { duration, delay: -drift.phase * duration, iterations: Infinity, easing: 'linear' }
}

/** True when the element never moves with the cursor or the slide. */
export function isStill(item: Pick<ResolvedDecor, 'depth' | 'parallax'>): boolean {
  return item.depth === 0 || (item.parallax.x === 0 && item.parallax.y === 0)
}

/** Rounded to a thousandth of a pixel (no `-0`): no writes for invisible changes. */
function px(value: number): number {
  const rounded = Math.round(value * 1000) / 1000
  return rounded === 0 ? 0 : rounded
}

/** The `transform` of an element for a cursor position and a slide. */
export function decorTransform(
  item: Pick<ResolvedDecor, 'depth' | 'parallax' | 'lag'>,
  pointer: { x: number; y: number },
  slow: { x: number; y: number },
  slide: number,
): string {
  const offset = decorOffset(item, pointer, slide, slow)
  return `translate3d(${px(offset.x)}px, ${px(offset.y)}px, 0px)`
}

/** Resting value of that `transform` (also the CSS default). */
export const REST_TRANSFORM = 'translate3d(0px, 0px, 0px)'

/** What the engine needs from an element (a DOM element in the page). */
export interface MotionTarget {
  style: { transform: string }
}
export interface DriftTarget {
  animate(keyframes: Keyframe[], options: KeyframeAnimationOptions): Animation
}

interface Entry {
  item: ResolvedDecor
  element: MotionTarget
  body: DriftTarget | null
  still: boolean
  /** Last `transform` written (empty: not written yet, the CSS default applies). */
  written: string
  drift: Animation | null
  driftKey: string
}

/** One layer of decor of one zone (behind or in front of the product). */
export interface MotionLayer {
  readonly zone: number
  entries: Entry[]
}

interface ZoneState {
  slide: number
  active: boolean
}

export class SceneMotion {
  private readonly layers = new Set<MotionLayer>()
  private readonly zones = new Map<number, ZoneState>()
  private readonly pointer = { x: 0, y: 0 }
  private readonly slow = { x: 0, y: 0 }
  private reducedMotion: boolean
  private hidden: boolean
  private frozen = false

  constructor(options: { reducedMotion: boolean; hidden?: boolean }) {
    this.reducedMotion = options.reducedMotion
    this.hidden = options.hidden ?? false
  }

  /**
   * Registers a layer, or refreshes it after its items changed (Scene Editor):
   * `elements` are the `.decor` elements by item id, `bodies` their
   * `.decor__body`. A drift whose values did not change keeps running where it
   * was.
   */
  sync(
    layer: MotionLayer | null,
    zone: number,
    items: readonly ResolvedDecor[],
    elements: ReadonlyMap<string, MotionTarget>,
    bodies: ReadonlyMap<string, DriftTarget>,
  ): MotionLayer {
    const target: MotionLayer = layer && layer.zone === zone ? layer : { zone, entries: [] }
    if (layer && layer !== target) this.detach(layer)
    const previous = new Map(target.entries.map((entry) => [entry.item.id, entry]))
    const entries: Entry[] = []
    for (const item of items) {
      const element = elements.get(item.id)
      if (!element) continue
      const body = bodies.get(item.id) ?? null
      const old = previous.get(item.id)
      previous.delete(item.id)
      const entry: Entry = {
        item,
        element,
        body,
        still: isStill(item),
        // The same element keeps what it shows; a new one starts from the CSS default.
        written: old && old.element === element ? old.written : '',
        drift: null,
        driftKey: item.drift ? JSON.stringify(item.drift) : '',
      }
      if (old?.drift && old.body === body && old.driftKey === entry.driftKey)
        entry.drift = old.drift
      else old?.drift?.cancel()
      entries.push(entry)
    }
    for (const gone of previous.values()) gone.drift?.cancel()
    target.entries = entries
    this.layers.add(target)
    this.refreshDrifts(target)
    this.flushLayer(target, true)
    return target
  }

  /** Forgets a layer (unmounted) and stops its drifts. */
  detach(layer: MotionLayer) {
    for (const entry of layer.entries) entry.drift?.cancel()
    layer.entries = []
    this.layers.delete(layer)
  }

  /** The damped cursor, −1…1 (`slow` is its slower copy). */
  setPointer(fast: { x: number; y: number }, slow: { x: number; y: number }) {
    this.pointer.x = fast.x
    this.pointer.y = fast.y
    this.slow.x = slow.x
    this.slow.y = slow.y
  }

  /**
   * A zone's slide (−1…1) and whether it can be seen (on screen or taking
   * part in a transition). An inactive zone is neither written nor animated.
   */
  setZone(zone: number, slide: number, active: boolean) {
    const state = this.zones.get(zone)
    if (state && state.slide === slide && state.active === active) return
    const changed = !state || state.active !== active
    this.zones.set(zone, { slide, active })
    if (changed) for (const layer of this.layers) if (layer.zone === zone) this.refreshDrifts(layer)
  }

  setReducedMotion(reduced: boolean) {
    if (reduced === this.reducedMotion) return
    this.reducedMotion = reduced
    this.refreshAll()
  }

  /** The tab is hidden: nothing is animated. */
  setHidden(hidden: boolean) {
    if (hidden === this.hidden) return
    this.hidden = hidden
    this.refreshAll()
  }

  /**
   * The Scene Editor freezes the scene to edit it: no cursor parallax and no
   * drift (each element at its resting place). Unfrozen, the drifts start
   * again from their own phase, as a CSS animation does when it comes back.
   */
  setFrozen(frozen: boolean) {
    if (frozen === this.frozen) return
    this.frozen = frozen
    this.refreshAll()
    this.flush()
  }

  /** Writes what changed, for the zones that can be seen: one pass, writes only. */
  flush() {
    for (const layer of this.layers) this.flushLayer(layer, false)
  }

  dispose() {
    for (const layer of [...this.layers]) this.detach(layer)
    this.zones.clear()
  }

  private flushLayer(layer: MotionLayer, force: boolean) {
    const zone = this.zones.get(layer.zone)
    if (!zone?.active && !force) return
    const slide = zone?.slide ?? 0
    const none = { x: 0, y: 0 }
    const pointer = this.frozen ? none : this.pointer
    const slow = this.frozen ? none : this.slow
    for (const entry of layer.entries) {
      if (entry.still) continue
      const transform = decorTransform(entry.item, pointer, slow, slide)
      // Never written and at rest: the CSS default already says so.
      if (transform === (entry.written || REST_TRANSFORM)) continue
      entry.element.style.transform = transform
      entry.written = transform
    }
  }

  private refreshAll() {
    for (const layer of this.layers) this.refreshDrifts(layer)
  }

  /** Creates, plays, pauses or removes the drifts of a layer for the current state. */
  private refreshDrifts(layer: MotionLayer) {
    const allowed = !this.reducedMotion && !this.frozen
    const playing = allowed && !this.hidden && Boolean(this.zones.get(layer.zone)?.active)
    for (const entry of layer.entries) {
      const drift = entry.item.drift
      if (!allowed || !drift || !entry.body || drift.seconds <= 0) {
        entry.drift?.cancel()
        entry.drift = null
        continue
      }
      if (!entry.drift) {
        entry.drift = entry.body.animate(driftKeyframes(drift), driftTiming(drift))
        if (!playing) entry.drift.pause()
        continue
      }
      if (playing && entry.drift.playState !== 'running') entry.drift.play()
      else if (!playing && entry.drift.playState === 'running') entry.drift.pause()
    }
  }
}
