/**
 * Resolution of the WebGL canvas (Phase 4.6).
 *
 * Only the canvas's drawing buffer changes: it is still laid out at the
 * screen's CSS size, so the products keep their place and size, and the
 * photographs, texts and buttons (HTML) are never touched. Positions, gizmos
 * and saved coordinates are in CSS pixels and do not depend on it.
 *
 * - `pixelRatioFor`: the ratio for a screen, from a cap (`maxPixelRatio`) and
 *   a budget of device pixels (very large screens).
 * - `renderLab`: comparison knobs, in development only (`?dpr=`, `?aa=`,
 *   `?adaptive=`, `?pbr=`) or in a build made with `VITE_RENDER_LAB=1` for
 *   measurements. A production build has none of them.
 * - `AdaptiveResolution`: lowers (and later raises) the cap one step at a
 *   time when frames are too slow, with thresholds, hysteresis, a minimum
 *   time between changes, and changes applied only when the scene is still.
 */

/** Above this many device pixels the ratio is lowered, so 4K screens stay fluid. */
export const MAX_DEVICE_PIXELS = 5_200_000

/** The cap the site uses (before Phase 4.6: 2 everywhere). */
export const DEFAULT_MAX_PIXEL_RATIO = 2

export interface PixelRatioInput {
  devicePixelRatio: number
  width: number
  height: number
  maxPixelRatio: number
}

/** Ratio of the canvas's drawing buffer to its CSS size, never below 1 (or the screen's own if lower). */
export function pixelRatioFor({
  devicePixelRatio,
  width,
  height,
  maxPixelRatio,
}: PixelRatioInput): number {
  const budget = Math.sqrt(MAX_DEVICE_PIXELS / Math.max(1, width * height))
  const floor = Math.min(1, devicePixelRatio)
  return Math.max(floor, Math.min(devicePixelRatio, maxPixelRatio, budget))
}

// --- Comparison knobs (development, or a measurement build) ---

export interface RenderLab {
  /** Cap of the pixel ratio; null: the site's own. */
  maxPixelRatio: number | null
  /** Antialiasing (MSAA) of the canvas; null: the site's own (on). */
  antialias: boolean | null
  /** Adaptive resolution forced on or off; null: the site's own. */
  adaptive: boolean | null
  /** 'lite': clearcoat and sheen off on every material (measurement only). */
  pbr: 'full' | 'lite'
  /** The diagnostic panel (`?diag=1`). */
  diagnostics: boolean
  /** 'gsap': GSAP's own lag smoothing (500 ms), to compare (`?lag=gsap`). */
  lag: 'site' | 'gsap'
}

export const NO_LAB: RenderLab = {
  maxPixelRatio: null,
  antialias: null,
  adaptive: null,
  pbr: 'full',
  diagnostics: false,
  lag: 'site',
}

/** The knobs of an address (`location.search`). */
export function parseRenderLab(search: string): RenderLab {
  const params = new URLSearchParams(search)
  const dpr = params.get('dpr')
  const number = dpr === null || dpr === 'actual' ? null : Number(dpr)
  const flag = (name: string) => {
    const value = params.get(name)
    if (value === null) return null
    return value !== '0' && value !== 'false' && value !== 'off'
  }
  return {
    maxPixelRatio: number !== null && Number.isFinite(number) && number >= 0.5 ? number : null,
    antialias: flag('aa'),
    adaptive: flag('adaptive'),
    pbr: params.get('pbr') === 'lite' ? 'lite' : 'full',
    diagnostics: flag('diag') === true,
    lag: params.get('lag') === 'gsap' ? 'gsap' : 'site',
  }
}

/** Whether this build reads the knobs: development, or `VITE_RENDER_LAB=1`. */
export const RENDER_LAB_ENABLED: boolean = __RENDER_LAB__

/** The knobs in effect (none in a production build). */
export function renderLab(): RenderLab {
  if (!RENDER_LAB_ENABLED || typeof window === 'undefined') return NO_LAB
  return parseRenderLab(window.location.search)
}

// --- Adaptive resolution ---

export interface AdaptiveOptions {
  /** Caps, best first (the first one is the starting cap). */
  levels: readonly number[]
  /** A frame is slow above this (ms). */
  slowFrameMs: number
  /** Lower the cap when more than this share of the animated frames is slow. */
  lowerAbove: number
  /** Raise it again when less than this share is slow (hysteresis: well below `lowerAbove`). */
  raiseBelow: number
  /** Frames of animation needed before judging (a few transitions, not one hiccup). */
  minFrames: number
  /** Minimum time between two changes (ms). */
  settleMs: number
  /** Raising needs this long without a change (ms): lowering is quicker than raising. */
  raiseAfterMs: number
}

export const ADAPTIVE_DEFAULTS: AdaptiveOptions = {
  levels: [2, 1.75, 1.5],
  slowFrameMs: 25,
  lowerAbove: 0.25,
  raiseBelow: 0.05,
  minFrames: 90,
  settleMs: 8000,
  raiseAfterMs: 30000,
}

/**
 * Chooses the cap of the pixel ratio from the frames the scene animated.
 *
 * Only frames drawn while something moves count (`frame`); a still scene is
 * not judged. A decision is taken once `minFrames` frames were seen, and is
 * only *proposed* (`pending`): the stage applies it the next time it is still
 * (`applyPending`), so the resolution never changes in the middle of a
 * transition. Steps are one level at a time, at most one per `settleMs`, and
 * raising needs a much better record (`raiseBelow`) and more time
 * (`raiseAfterMs`) than lowering: no oscillation between two levels.
 */
export class AdaptiveResolution {
  readonly options: AdaptiveOptions
  private level = 0
  private frames = 0
  private slow = 0
  private lastChange: number
  private proposed: number | null = null

  constructor(options: Partial<AdaptiveOptions> = {}, now = 0) {
    this.options = { ...ADAPTIVE_DEFAULTS, ...options }
    this.lastChange = now
  }

  /** The cap in effect. */
  get cap(): number {
    return this.options.levels[this.level] ?? this.options.levels[0] ?? 1
  }

  get levelIndex(): number {
    return this.level
  }

  /** A cap waiting for the scene to be still, or null. */
  get pending(): number | null {
    return this.proposed === null ? null : (this.options.levels[this.proposed] ?? null)
  }

  /** One animated frame of `intervalMs`, at time `now` (ms). */
  frame(intervalMs: number, now: number): void {
    // Longer than 250 ms: the tab was hidden or the page was busy loading.
    if (intervalMs <= 0 || intervalMs > 250) return
    this.frames++
    if (intervalMs > this.options.slowFrameMs) this.slow++
    if (this.frames < this.options.minFrames) return
    const share = this.slow / this.frames
    const { levels, lowerAbove, raiseBelow, settleMs, raiseAfterMs } = this.options
    const since = now - this.lastChange
    if (share > lowerAbove && this.level < levels.length - 1 && since >= settleMs) {
      this.proposed = this.level + 1
    } else if (share < raiseBelow && this.level > 0 && since >= raiseAfterMs) {
      this.proposed = this.level - 1
    } else {
      this.proposed = null
    }
    // A new window for the next decision.
    this.frames = 0
    this.slow = 0
  }

  /** Applies the proposed cap (call when the scene is still). Returns whether it changed. */
  applyPending(now: number): boolean {
    if (this.proposed === null) return false
    this.level = this.proposed
    this.proposed = null
    this.lastChange = now
    this.frames = 0
    this.slow = 0
    return true
  }
}
