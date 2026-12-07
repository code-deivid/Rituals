import type { StagePose, ZoneKind, ZonePoses } from '@/types/experience'
import { ZONES } from '@/types/experience'
import { cubicBezier } from '@/utils/easing'
import { clamp, lerp } from '@/utils/math'

/**
 * Choreography engine of the ritual experiences. Pure and free of Three.js and
 * of the DOM: the same functions place the 3D product and the HTML layers, and
 * are unit-tested.
 *
 * The experience is one continuous timeline driven by the native scroll:
 *
 *   scrollY ──► track position (`trackAt`) ──► product pose (`productPoseAt`)
 *                                          └─► layer visibility (`layerVisibility`)
 *
 * The four compositions are keyframes on that track. Between two of them lies a
 * long stretch of scroll in which the product travels continuously; at each of
 * them a shorter still stretch lets the composition rest (and, when its text is
 * taller than the screen, lets it be read by scrolling).
 */

// --------------------------------------------------------------------------
// Poses
// --------------------------------------------------------------------------

export const REST_POSE: StagePose = {
  x: 0.5,
  y: 0.5,
  size: 0.5,
  depth: 0,
  turn: 0,
  tiltX: 0,
  tiltZ: 0,
  glow: 1,
}

const POSE_KEYS = Object.keys(REST_POSE) as (keyof StagePose)[]

export function createStagePose(): StagePose {
  return { ...REST_POSE }
}

export function copyPose(source: StagePose, out: StagePose): StagePose {
  for (const key of POSE_KEYS) out[key] = source[key]
  return out
}

/** Linear blend of two poses. */
export function blendPose(a: StagePose, b: StagePose, t: number, out: StagePose): StagePose {
  for (const key of POSE_KEYS) out[key] = lerp(a[key], b[key], t)
  return out
}

export interface ViewportSize {
  width: number
  height: number
}

/** Phones and portrait tablets: the composition is stacked. */
export function isNarrowViewport({ width, height }: ViewportSize): boolean {
  return width < 640 || height > width * 1.05
}

export function zonePoses(poses: { wide: ZonePoses; narrow: ZonePoses }, viewport: ViewportSize) {
  return isNarrowViewport(viewport) ? poses.narrow : poses.wide
}

/**
 * Reference size of `StagePose.size`, in px: the smaller side of the viewport
 * (on tall portrait screens, half the height at most), so a pose never
 * overflows sideways and keeps similar proportions on phones and tablets.
 */
export function referenceSize(viewport: ViewportSize): number {
  const { width, height } = viewport
  return isNarrowViewport(viewport) ? Math.min(width, height * 0.5) : Math.min(width, height)
}

export interface PixelPose {
  x: number
  y: number
  height: number
}

export function poseToPixels(pose: StagePose, viewport: ViewportSize, out: PixelPose): PixelPose {
  out.x = pose.x * viewport.width
  out.y = pose.y * viewport.height
  out.height = pose.size * referenceSize(viewport)
  return out
}

/** Edges of the product on screen, in px (used to place the text around it). */
export interface ProductBounds {
  top: number
  bottom: number
  left: number
  right: number
  centerX: number
}

export function productBounds(
  pose: StagePose,
  viewport: ViewportSize,
  aspect: number,
): ProductBounds {
  const pixels = poseToPixels(pose, viewport, { x: 0, y: 0, height: 0 })
  const halfWidth = (pixels.height * aspect) / 2
  return {
    top: pixels.y - pixels.height / 2,
    bottom: pixels.y + pixels.height / 2,
    left: pixels.x - halfWidth,
    right: pixels.x + halfWidth,
    centerX: pixels.x,
  }
}

export function zoneKind(index: number): ZoneKind {
  return ZONES[Math.min(Math.max(index, 0), ZONES.length - 1)] ?? 'presentation'
}

// --------------------------------------------------------------------------
// Track: scroll lengths
// --------------------------------------------------------------------------

/** Lengths of the scroll track, in viewport heights. */
export const TRACK = {
  /** Still scroll at each composition (half before any reading scroll, half after). */
  hold: 0.5,
  /** Scroll from one composition to the next: room to watch the product travel. */
  travel: 1.25,
} as const

/**
 * ScrollTrigger `scrub`: seconds the animation takes to catch up with the
 * scroll. A light smoothing that keeps the motion attached to the hand.
 */
export const SCRUB_SECONDS = 0.8

export interface TrackZone {
  /** Scroll offset at which the composition is reached. */
  start: number
  /** Where reading scroll starts inside a composition taller than the screen. */
  readFrom: number
  /** How much taller than the screen the composition is, in px. */
  overflow: number
  /** Scroll offset at which the travel to the next composition begins. */
  end: number
}

export interface Track {
  zones: TrackZone[]
  /** Total scroll length, in px (the maximum scrollY). */
  length: number
}

/**
 * Lays out the track for compositions whose content is `overflows[i]` px taller
 * than the screen (0 when it fits).
 */
export function buildTrack(
  overflows: readonly number[],
  viewportHeight: number,
  lengths: { hold: number; travel: number } = TRACK,
): Track {
  const halfHold = (lengths.hold * viewportHeight) / 2
  const travel = lengths.travel * viewportHeight
  const zones: TrackZone[] = []
  let cursor = 0
  overflows.forEach((raw, index) => {
    const overflow = Math.max(0, Math.round(raw))
    const start = cursor
    // The first composition is where the page opens: no still scroll before it.
    const readFrom = start + (index === 0 ? 0 : halfHold)
    const end = readFrom + overflow + halfHold
    zones.push({ start, readFrom, overflow, end })
    cursor = end + travel
  })
  const last = zones[zones.length - 1]
  return { zones, length: last ? Math.round(last.end) : 0 }
}

/** Where the visitor is on the track. */
export interface TrackFrame {
  /**
   * Continuous position across the compositions: 0 = presentation, 1 =
   * ingredients… 2.5 = half-way from properties to closing.
   */
  progress: number
  /** Reading scroll inside each composition, in px (0 … its overflow). */
  offsets: number[]
}

export function trackAt(scroll: number, track: Track, out?: TrackFrame): TrackFrame {
  const frame = out ?? { progress: 0, offsets: [] }
  const { zones } = track
  frame.progress = 0
  frame.offsets.length = zones.length
  zones.forEach((zone, index) => {
    frame.offsets[index] = clamp(scroll - zone.readFrom, 0, zone.overflow)
    if (scroll < zone.start) return
    frame.progress = index
    const next = zones[index + 1]
    if (next && scroll > zone.end) {
      frame.progress = index + clamp((scroll - zone.end) / (next.start - zone.end))
    }
  })
  return frame
}

/** Composition the visitor is closest to (for announcements and focus). */
export function activeZone(progress: number, count: number = ZONES.length): number {
  return clamp(Math.round(progress), 0, count - 1)
}

// --------------------------------------------------------------------------
// Product travel
// --------------------------------------------------------------------------

/** Ease of every travel channel: a soft start and a long, soft settle. */
export const travelEase = cubicBezier(0.45, 0, 0.2, 1)

interface ChannelTiming {
  /** Fraction of the travel at which the channel starts and finishes moving. */
  from: number
  to: number
}

/**
 * Each channel moves over its own part of the travel, as in the HIVEN
 * reference ("array channels can give each axis its own duration, which bends
 * the path"): the product sets off sideways a little before it rises, and
 * settles its size last, so it follows a curve instead of a straight line.
 */
export const TRAVEL_CHANNELS: Readonly<Record<keyof StagePose, ChannelTiming>> = {
  x: { from: 0, to: 0.9 },
  y: { from: 0.06, to: 1 },
  size: { from: 0, to: 0.92 },
  depth: { from: 0, to: 1 },
  turn: { from: 0.1, to: 1 },
  tiltX: { from: 0, to: 1 },
  tiltZ: { from: 0, to: 1 },
  glow: { from: 0, to: 1 },
}

/**
 * Portrait screens stack text above and below the product, so its travels are
 * mostly vertical and would cross the text that is entering. There it rises
 * and resizes early, and is in place before the next composition's text comes
 * in (`LAYER_WINDOWS.enter`).
 */
export const TRAVEL_CHANNELS_NARROW: Readonly<Record<keyof StagePose, ChannelTiming>> = {
  ...TRAVEL_CHANNELS,
  y: { from: 0, to: 0.62 },
  size: { from: 0, to: 0.62 },
}

/**
 * How far the product comes towards the viewer half-way through a travel, in
 * world units (the camera is 10 units away). Its size on screen is set by the
 * pose, so this only deepens the perspective: it swings through space rather
 * than sliding across a flat picture.
 */
export const TRAVEL_DEPTH = 0.6

function channelAt(fraction: number, timing: ChannelTiming): number {
  return travelEase(clamp((fraction - timing.from) / (timing.to - timing.from)))
}

/**
 * Product pose at a point of the track. Continuous in `frame.progress`: equal
 * to each composition's pose at whole numbers, and in between a blend whose
 * channels follow `TRAVEL_CHANNELS`. The reading scroll of tall compositions
 * carries the product up with the text, like a page.
 */
export function productPoseAt(
  frame: TrackFrame,
  poses: ZonePoses,
  viewportHeight: number,
  options: { reducedMotion?: boolean; narrow?: boolean } = {},
  out: StagePose = createStagePose(),
): StagePose {
  const last = ZONES.length - 1
  const index = Math.min(Math.floor(clamp(frame.progress, 0, last)), last - 1)
  const fraction = clamp(frame.progress - index)
  const from = poses[zoneKind(index)]
  const to = poses[zoneKind(index + 1)]
  const channels = options.narrow ? TRAVEL_CHANNELS_NARROW : TRAVEL_CHANNELS

  for (const key of POSE_KEYS) {
    out[key] = lerp(from[key], to[key], channelAt(fraction, channels[key]))
  }

  const lift = channelAt(fraction, channels.y)
  const offset = lerp(frame.offsets[index] ?? 0, frame.offsets[index + 1] ?? 0, lift)
  out.y -= offset / viewportHeight

  if (options.reducedMotion) {
    // Position and scale only: no turning, leaning or swinging.
    out.turn = 0
    out.tiltX = 0
    out.tiltZ = 0
  } else {
    out.depth += Math.sin(Math.PI * fraction) * TRAVEL_DEPTH
  }
  return out
}

// --------------------------------------------------------------------------
// HTML layers
// --------------------------------------------------------------------------

/**
 * Parts of a travel during which a composition's text leaves (at its start)
 * and the next one's enters (towards its end, as the product settles). They
 * barely overlap, so two texts never compete.
 */
export const LAYER_WINDOWS = {
  leave: { from: 0, to: 0.36 },
  enter: { from: 0.42, to: 1 },
} as const

/** Portrait: the product rises through the text, so the text clears the way sooner. */
export const LAYER_WINDOWS_NARROW = {
  leave: { from: 0, to: 0.2 },
  enter: LAYER_WINDOWS.enter,
} as const

export interface LayerVisibility {
  /** 0 → 1 while the composition enters (staggered per element in CSS). */
  enter: number
  /** 0 → 1 while it leaves. */
  leave: number
}

export function layerVisibility(
  progress: number,
  index: number,
  count: number = ZONES.length,
  out: LayerVisibility = { enter: 0, leave: 0 },
  windows: {
    leave: { from: number; to: number }
    enter: { from: number; to: number }
  } = LAYER_WINDOWS,
): LayerVisibility {
  const { enter, leave } = windows
  const arriving = progress - (index - 1)
  out.enter = index === 0 ? 1 : clamp((arriving - enter.from) / (enter.to - enter.from))
  const departing = progress - index
  out.leave = index >= count - 1 ? 0 : clamp((departing - leave.from) / (leave.to - leave.from))
  return out
}

// --------------------------------------------------------------------------
// Ingredients
// --------------------------------------------------------------------------

/**
 * Horizontal positions (0–1 across the row) and vertical drops (0–1) of `count`
 * ingredients arranged in an arc above the product: the outer ones sit lower,
 * hugging the product, as in the HIVEN reference.
 */
export function ingredientArc(count: number): { x: number; drop: number }[] {
  if (count <= 0) return []
  if (count === 1) return [{ x: 0.5, drop: 0 }]
  return Array.from({ length: count }, (_, index) => {
    const t = index / (count - 1) // 0 … 1
    const centred = t * 2 - 1 // -1 … 1
    return { x: t, drop: centred * centred }
  })
}
