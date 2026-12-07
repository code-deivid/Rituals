import type { SceneFraming, StagePose, ZoneKind, ZonePoses } from '@/types/experience'
import { ZONES } from '@/types/experience'
import { cubicBezier } from '@/utils/easing'
import { clamp, lerp } from '@/utils/math'

/**
 * Choreography engine of the ritual experiences. Pure and free of Three.js and
 * of the DOM: the same functions place the 3D product and the HTML layers, and
 * are unit-tested.
 *
 * The experience is one continuous choreography, measured by `progress`:
 *
 *   progress ──► product pose (`productPoseAt`)
 *            ├─► layer visibility (`layerVisibility`)
 *            └─► final scene presence (`sceneAmountAt`)
 *
 * The four zones are its resting points (0, 1, 2, 3). A scroll gesture animates
 * `progress` from one to the next (useZoneNavigation), so the product always
 * travels the whole path between two compositions, starting from wherever it
 * really is, and every in-between state is the same function of `progress`.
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
// Zones and steps
// --------------------------------------------------------------------------

/** Where the visitor is in the choreography. */
export interface TrackFrame {
  /**
   * Continuous position across the zones: 0 = presentation, 1 = ingredients…
   * 2.5 = half-way from properties to the final scene. It rests on whole
   * numbers and is animated between them, one step per gesture.
   */
  progress: number
  /** Reading scroll inside each zone taller than the screen, in px. */
  offsets: number[]
}

/** Zone the visitor is closest to (for focus, `inert` and announcements). */
export function activeZone(progress: number, count: number = ZONES.length): number {
  return clamp(Math.round(progress), 0, count - 1)
}

/** Ease of the travel channels: a soft start and a long, soft settle. */
export const travelEase = cubicBezier(0.45, 0, 0.2, 1)
/** A drop that holds back, then sinks and settles (HIVEN "EY"): the landing on the pedestal. */
export const dropEase = cubicBezier(0.5, 0, 0.1, 1)

interface ChannelTiming {
  /** Fraction of the travel at which the channel starts and finishes moving. */
  from: number
  to: number
  ease?: (t: number) => number
}

type Channels = Readonly<Record<keyof StagePose, ChannelTiming>>

/**
 * Each channel moves over its own part of the travel, as in the HIVEN
 * reference ("array channels can give each axis its own duration, which bends
 * the path"): the product sets off sideways a little before it rises, and
 * settles its size last, so it follows a curve instead of a straight line.
 */
export const TRAVEL_CHANNELS: Channels = {
  x: { from: 0, to: 0.9 },
  y: { from: 0.06, to: 1 },
  size: { from: 0, to: 0.92 },
  depth: { from: 0, to: 1 },
  turn: { from: 0.1, to: 1 },
  tiltX: { from: 0, to: 1 },
  tiltZ: { from: 0, to: 1 },
  glow: { from: 0, to: 1 },
}

/** One step between two zones. */
export interface TransitionProfile {
  /** Duration of the whole step. */
  seconds: number
  /** How far the product swings towards the viewer half-way, in world units. */
  depth: number
  channels: Channels
  /** Portrait screens (text above or below: the product must not cross it). */
  narrowChannels: Channels
}

/**
 * The three steps. Portrait screens stack text above and below the product,
 * so there the product rises and resizes early and is in place before the next
 * text comes in (`LAYER_WINDOWS.enter`).
 *
 * The last step lands the product on the pedestal, as in the HIVEN reference:
 * it glides to the centre quickly while it shrinks and sinks slowly onto the
 * surface, and its glow goes out on the way.
 */
export const TRANSITIONS: readonly TransitionProfile[] = [
  {
    seconds: 1.5,
    depth: 0.6,
    channels: TRAVEL_CHANNELS,
    narrowChannels: {
      ...TRAVEL_CHANNELS,
      y: { from: 0, to: 0.62 },
      size: { from: 0, to: 0.62 },
    },
  },
  {
    seconds: 1.6,
    depth: 0.6,
    channels: TRAVEL_CHANNELS,
    narrowChannels: {
      ...TRAVEL_CHANNELS,
      y: { from: 0, to: 0.62 },
      size: { from: 0, to: 0.62 },
    },
  },
  {
    seconds: 2,
    depth: 0.3,
    channels: {
      ...TRAVEL_CHANNELS,
      x: { from: 0, to: 0.5 },
      y: { from: 0.1, to: 1, ease: dropEase },
      size: { from: 0, to: 1 },
      glow: { from: 0, to: 0.6 },
    },
    narrowChannels: {
      ...TRAVEL_CHANNELS,
      x: { from: 0, to: 0.5 },
      y: { from: 0.1, to: 1, ease: dropEase },
      size: { from: 0, to: 1 },
      glow: { from: 0, to: 0.6 },
    },
  },
]

/** With reduced motion every step is short and plain. */
export const REDUCED_STEP_SECONDS = 0.35

function transitionAt(index: number): TransitionProfile {
  const profile = TRANSITIONS[clamp(index, 0, TRANSITIONS.length - 1)]
  if (!profile) throw new Error('No transitions defined')
  return profile
}

/**
 * Time to travel from one position to another: each part of the journey takes
 * its share of that step's duration, so reversing half-way takes half a step.
 */
export function travelSeconds(from: number, to: number, reducedMotion = false): number {
  const low = Math.min(from, to)
  const high = Math.max(from, to)
  if (reducedMotion) return (high - low) * REDUCED_STEP_SECONDS
  let total = 0
  for (let index = Math.floor(low); index < Math.ceil(high); index++) {
    const covered = Math.min(high, index + 1) - Math.max(low, index)
    if (covered > 0) total += covered * transitionAt(index).seconds
  }
  return total
}

/**
 * The zone a gesture leads to. While a step is playing, a gesture in the same
 * direction is ignored (trackpad inertia never skips a zone); one in the other
 * direction turns back to the zone the product just left.
 */
export function nextZone(
  progress: number,
  target: number,
  direction: 1 | -1,
  moving: boolean,
  count: number = ZONES.length,
): number {
  if (moving) {
    const heading = Math.sign(target - progress)
    if (heading === direction) return target
    return direction > 0 ? Math.ceil(progress) : Math.floor(progress)
  }
  return clamp(target + direction, 0, count - 1)
}

function channelAt(fraction: number, timing: ChannelTiming): number {
  const ease = timing.ease ?? travelEase
  return ease(clamp((fraction - timing.from) / (timing.to - timing.from)))
}

/**
 * Product pose at a point of the choreography. Continuous in `progress`: equal
 * to each zone's pose at whole numbers, and in between a blend whose channels
 * follow that step's profile. The reading scroll of tall zones carries the
 * product up with the text, like a page.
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
  const profile = transitionAt(index)
  const channels = options.narrow ? profile.narrowChannels : profile.channels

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
    out.depth += Math.sin(Math.PI * fraction) * profile.depth
  }
  return out
}

// --------------------------------------------------------------------------
// Final scene: photograph, pedestal and product
// --------------------------------------------------------------------------

/** On-screen rectangle of a picture shown like `object-fit: cover`. */
export interface CoverRect {
  left: number
  top: number
  width: number
  height: number
}

export function coverRect(
  framing: Pick<SceneFraming, 'width' | 'height' | 'focusX' | 'focusY'>,
  viewport: ViewportSize,
): CoverRect {
  const scale = Math.max(viewport.width / framing.width, viewport.height / framing.height)
  const width = framing.width * scale
  const height = framing.height * scale
  return {
    left: (viewport.width - width) * framing.focusX,
    top: (viewport.height - height) * framing.focusY,
    width,
    height,
  }
}

/** Where the product stands on screen, in px. */
export interface SceneAnchor {
  /** Centre of the pedestal's top surface. */
  x: number
  y: number
  /** Width of the pedestal's top surface. */
  pedestalWidth: number
  /** Height of the product standing on it. */
  productHeight: number
}

export function sceneAnchor(framing: SceneFraming, viewport: ViewportSize): SceneAnchor {
  const rect = coverRect(framing, viewport)
  const pedestalWidth = framing.pedestalWidth * rect.width
  return {
    x: rect.left + framing.contactX * rect.width,
    y: rect.top + framing.contactY * rect.height,
    pedestalWidth,
    productHeight: framing.productScale * pedestalWidth,
  }
}

/**
 * Pose of the product standing on the pedestal: the lowest point of its base on
 * the contact point. Turn, tilts and glow come from `base` (the closing pose).
 *
 * A forward tilt (`tiltX`, to match a camera that looks slightly down on the
 * pedestal) turns about the product's centre and lowers the front of the base
 * by `width/2 · sin(tilt) − height/2 · (1 − cos(tilt))`: the centre is raised
 * by as much, so the base still meets the surface.
 */
export function scenePose(
  anchor: SceneAnchor,
  viewport: ViewportSize,
  base: StagePose,
  aspect = 1,
): StagePose {
  const height = anchor.productHeight
  const tilt = Math.abs(base.tiltX)
  const drop = ((height * aspect) / 2) * Math.sin(tilt) - (height / 2) * (1 - Math.cos(tilt))
  return {
    ...base,
    x: anchor.x / viewport.width,
    y: (anchor.y - height / 2 - drop) / viewport.height,
    size: anchor.productHeight / referenceSize(viewport),
    depth: 0,
  }
}

/** Zone poses for a viewport, with the final one standing on the scene's pedestal. */
export function resolvePoses(
  poses: { wide: ZonePoses; narrow: ZonePoses },
  framing: { wide: SceneFraming; narrow: SceneFraming },
  viewport: ViewportSize,
  aspect = 1,
): ZonePoses {
  const narrow = isNarrowViewport(viewport)
  const set = narrow ? poses.narrow : poses.wide
  const anchor = sceneAnchor(narrow ? framing.narrow : framing.wide, viewport)
  return { ...set, closing: scenePose(anchor, viewport, set.closing, aspect) }
}

/** How present the final scene is: the backdrop and pedestal, and the contact shadow. */
export interface SceneAmount {
  /** Backdrop, pedestal and scene lighting (0–1). */
  set: number
  /** Contact shadow: only as the product lands. */
  contact: number
}

/** Part of the last step during which the scene replaces the black. */
export const SCENE_WINDOW = { from: 0.15, to: 0.85 } as const

export function sceneAmountAt(
  progress: number,
  out: SceneAmount = { set: 0, contact: 0 },
): SceneAmount {
  const fraction = clamp(progress - (ZONES.length - 2))
  out.set = travelEase(
    clamp((fraction - SCENE_WINDOW.from) / (SCENE_WINDOW.to - SCENE_WINDOW.from)),
  )
  out.contact = travelEase(clamp((fraction - 0.7) / 0.3))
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
