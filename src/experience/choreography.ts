import type {
  ExperienceScene,
  SceneFraming,
  StagePose,
  ZoneKind,
  ZonePoses,
} from '@/types/experience'
import { ZONES } from '@/types/experience'
import { cubicBezier } from '@/utils/easing'
import { clamp, lerp } from '@/utils/math'
import type { BackdropFraming, ProductTransform, Staging } from './compositionSchema'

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
 * The three zones are its resting points (0, 1, 2). A scroll gesture animates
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
  return ZONES[Math.min(Math.max(index, 0), ZONES.length - 1)] ?? 'ingredients'
}

// --------------------------------------------------------------------------
// Zones and steps
// --------------------------------------------------------------------------

/** Where the visitor is in the choreography. */
export interface TrackFrame {
  /**
   * Continuous position across the zones: 0 = ingredients, 1 = properties…
   * 1.5 = half-way from properties to the final scene. It rests on whole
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
  /** How far it rises half-way, as a fraction of the screen height (an arc). */
  lift: number
  channels: Channels
  /** Portrait screens (text above or below: the product must not cross it). */
  narrowChannels: Channels
}

/**
 * Landing on a pedestal, as in the HIVEN reference: the product glides into
 * place sideways first while it shrinks and sinks slowly onto the surface; its
 * glow goes out on the way.
 */
const LANDING: Channels = {
  ...TRAVEL_CHANNELS,
  x: { from: 0, to: 0.6 },
  y: { from: 0.1, to: 1, ease: dropEase },
  size: { from: 0, to: 1 },
  glow: { from: 0, to: 0.6 },
}

/**
 * From one pedestal to another: one continuous flight. Sideways, size and
 * height move together over the whole step; `lift` adds the arc, so the
 * product leaves the first surface, crosses above the table and sets down.
 */
const PEDESTAL_TO_PEDESTAL: Channels = {
  ...TRAVEL_CHANNELS,
  x: { from: 0.04, to: 0.96 },
  y: { from: 0.04, to: 0.96 },
  size: { from: 0.04, to: 0.96 },
  turn: { from: 0.04, to: 0.96 },
  glow: { from: 0, to: 0.3 },
}

/**
 * The two steps (the way in, from the carousel to the ingredients, is the
 * director's: RitualDirector.enter).
 * 1. Ingredients → properties: it lands on the pedestal of the properties scene.
 * 2. Properties → closing: it flies from that pedestal to the final one.
 */
export const TRANSITIONS: readonly TransitionProfile[] = [
  {
    seconds: 1.9,
    depth: 0.35,
    lift: 0,
    channels: LANDING,
    narrowChannels: LANDING,
  },
  {
    seconds: 2.2,
    depth: 0.25,
    lift: 0.075,
    channels: PEDESTAL_TO_PEDESTAL,
    narrowChannels: PEDESTAL_TO_PEDESTAL,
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
    out.y -= Math.sin(Math.PI * fraction) * profile.lift
  }
  return out
}

// --------------------------------------------------------------------------
// Photographic scenes: photograph, pedestal and product
// --------------------------------------------------------------------------

/** On-screen rectangle of a picture shown like `object-fit: cover`. */
export interface CoverRect {
  left: number
  top: number
  width: number
  height: number
}

export function coverRect(
  framing: Pick<
    SceneFraming,
    'width' | 'height' | 'focusX' | 'focusY' | 'contactX' | 'centerPedestal' | 'zoom'
  >,
  viewport: ViewportSize,
): CoverRect {
  const scale =
    Math.max(viewport.width / framing.width, viewport.height / framing.height) *
    Math.max(framing.zoom ?? 1, 1)
  const width = framing.width * scale
  const height = framing.height * scale
  const spare = viewport.width - width
  const left = framing.centerPedestal
    ? clamp(viewport.width / 2 - framing.contactX * width, spare, 0)
    : spare * framing.focusX
  return { left, top: (viewport.height - height) * framing.focusY, width, height }
}

/** Where the product stands on screen, in px. */
export interface SceneAnchor {
  /** Where the front of the product's base meets the surface. */
  x: number
  y: number
  /** Centre of the pedestal's top surface (and of the product's footprint). */
  surfaceY: number
  /** Width of the pedestal's top surface. */
  pedestalWidth: number
  /** Size of the product standing on it. */
  productHeight: number
  productWidth: number
  /** Perspective of the surface (height ÷ width of its ellipse). */
  surfaceRatio: number
  /**
   * Staging (Scene Editor): how far the product is lifted above the surface,
   * in px (the shadow stays on the surface and softens), its sideways lean in
   * radians, and a multiplier of the shadow's darkness.
   */
  lift?: number
  lean?: number
  shadowAmount?: number
}

/**
 * The product's place in a scene, after the picture is scaled and cropped.
 * Its footprint is centred on the pedestal's surface; seen slightly from
 * above, the front of its base is lower by half its width × `surfaceRatio`.
 */
export function sceneAnchor(
  framing: SceneFraming,
  viewport: ViewportSize,
  aspect = 1,
): SceneAnchor {
  const rect = coverRect(framing, viewport)
  const pedestalWidth = framing.pedestalWidth * rect.width
  const productHeight = framing.productScale * pedestalWidth
  const productWidth = productHeight * aspect
  const surfaceY = rect.top + framing.contactY * rect.height
  return {
    x: rect.left + framing.contactX * rect.width,
    y: surfaceY + (productWidth / 2) * framing.surfaceRatio,
    surfaceY,
    pedestalWidth,
    productHeight,
    productWidth,
    surfaceRatio: framing.surfaceRatio,
  }
}

/**
 * Pose of the product standing on a pedestal: the lowest point of its base on
 * the contact point. Only the turn comes from `base`; no glow in a scene.
 *
 * The forward tilt (`tilt`, to match a camera that looks slightly down on the
 * pedestal) turns about the product's centre and lowers the front of the base
 * by `width/2 · sin(tilt) − height/2 · (1 − cos(tilt))`: the centre is raised
 * by as much, so the base still meets the surface.
 */
export function scenePose(
  anchor: SceneAnchor,
  viewport: ViewportSize,
  base: StagePose,
  tilt: number,
): StagePose {
  const { productHeight: height, productWidth: width } = anchor
  const drop = (width / 2) * Math.sin(Math.abs(tilt)) - (height / 2) * (1 - Math.cos(tilt))
  return {
    ...base,
    x: anchor.x / viewport.width,
    y: (anchor.y - height / 2 - drop) / viewport.height,
    size: height / referenceSize(viewport),
    depth: 0,
    tiltX: tilt,
    tiltZ: 0,
    glow: 0,
  }
}

export type ZoneScenes = Partial<Record<ZoneKind, ExperienceScene>>
/** Staging of each zone (Scene Editor), for this screen class. */
export type ZoneStaging = Partial<Record<ZoneKind, Staging | null>>

const DEG = Math.PI / 180

/** The scene's framing with the editor's framing patch applied. */
export function applyBackdrop<
  T extends Pick<SceneFraming, 'focusX' | 'focusY' | 'zoom' | 'contactX' | 'contactY'>,
>(framing: T, backdrop: BackdropFraming | null | undefined): T {
  if (!backdrop) return framing
  return {
    ...framing,
    // A focus chosen in the editor is obeyed: it replaces the pedestal centring.
    ...(backdrop.focusX !== null && 'centerPedestal' in framing ? { centerPedestal: false } : {}),
    focusX: backdrop.focusX ?? framing.focusX,
    focusY: backdrop.focusY ?? framing.focusY,
    zoom: backdrop.zoom ?? framing.zoom,
    contactX: backdrop.contactX ?? framing.contactX,
    contactY: backdrop.contactY ?? framing.contactY,
  }
}

/**
 * The product's place in a scene with its staging: the contact point moves
 * with the offset (fractions of the picture), the size with the scale. A lift
 * (negative `y`) raises the product while its shadow stays on the surface.
 */
export function stagedAnchor(
  anchor: SceneAnchor,
  rect: CoverRect,
  staging: Staging | null | undefined,
): SceneAnchor {
  if (!staging) return anchor
  const { product, backdrop } = staging
  const scale = product.scale
  const productWidth = anchor.productWidth * scale
  const dx = product.x * rect.width
  const dy = product.y * rect.height
  // The front of the base, for the scaled footprint, then the offset.
  const baseY = anchor.surfaceY + (productWidth / 2) * anchor.surfaceRatio
  return {
    ...anchor,
    x: anchor.x + dx,
    y: baseY + dy,
    surfaceY: anchor.surfaceY + Math.max(dy, 0),
    productHeight: anchor.productHeight * scale,
    productWidth,
    lift: Math.max(-dy, 0),
    lean: product.rotateZ * DEG,
    shadowAmount: backdrop.shadow ?? 1,
  }
}

/** A zone's pose with the editor's transform (zones without a photograph: screen fractions). */
export function transformPose(
  pose: StagePose,
  transform: ProductTransform | null | undefined,
): StagePose {
  if (!transform) return pose
  return {
    ...pose,
    x: pose.x + transform.x,
    y: pose.y + transform.y,
    size: pose.size * transform.scale,
    depth: pose.depth + transform.z,
    turn: pose.turn + transform.rotateY * DEG,
    tiltX: pose.tiltX + transform.rotateX * DEG,
    tiltZ: pose.tiltZ + transform.rotateZ * DEG,
  }
}

/** Everything a scene needs on this viewport, with its staging. */
export function stageScene(
  scene: ExperienceScene,
  viewport: ViewportSize,
  aspect: number,
  staging: Staging | null | undefined,
) {
  const framing = applyBackdrop(sceneFraming(scene, viewport), staging?.backdrop)
  const rect = coverRect(framing, viewport)
  const anchor = stagedAnchor(sceneAnchor(framing, viewport, aspect), rect, staging)
  return { framing, rect, anchor }
}

/** Framing of a scene for a viewport (portrait screens use `narrow`). */
export function sceneFraming(scene: ExperienceScene, viewport: ViewportSize): SceneFraming {
  return isNarrowViewport(viewport) ? scene.framing.narrow : scene.framing.wide
}

/**
 * Zone poses for a viewport, standing on the pedestal in every zone with a
 * scene (a background without pedestal keeps the zone's pose), with each
 * zone's staging (Scene Editor) applied. The transitions
 * blend between these poses, so an edited pose is both their origin and
 * their destination.
 */
export function resolvePoses(
  poses: { wide: ZonePoses; narrow: ZonePoses },
  scenes: ZoneScenes,
  viewport: ViewportSize,
  aspect = 1,
  staging: ZoneStaging = {},
): ZonePoses {
  const set: Record<ZoneKind, StagePose> = {
    ...(isNarrowViewport(viewport) ? poses.narrow : poses.wide),
  }
  for (const kind of ZONES) {
    const scene = scenes[kind]
    const zoneStaging = staging[kind]
    if (!scene) {
      set[kind] = transformPose(set[kind], zoneStaging?.product)
      continue
    }
    // A background without pedestal: the product keeps the zone's own pose
    // (screen fractions); only the studio light pool follows the picture.
    if (scene.pedestal === false) {
      const pose = transformPose(set[kind], zoneStaging?.product)
      set[kind] = { ...pose, glow: pose.glow * (scene.glow ?? 0) }
      continue
    }
    const { framing, anchor } = stageScene(scene, viewport, aspect, zoneStaging)
    const product = zoneStaging?.product
    const tilt = framing.tilt + (product?.rotateX ?? 0) * DEG
    const pose = scenePose(anchor, viewport, set[kind], tilt)
    if (product) {
      pose.depth += product.z
      pose.turn += product.rotateY * DEG
      pose.tiltZ += product.rotateZ * DEG
    }
    set[kind] = pose
  }
  return set
}

/** How present one zone's scene is at a point of the choreography. */
export interface SceneAmount {
  /** Opacity of its photograph (0–1). Only changes next to the black stage. */
  set: number
  /**
   * Vertical position of its photograph (and of everything on it: pedestal,
   * contact shadow, texts), in screen heights: 0 in place, −1 just above the
   * screen, 1 just below.
   */
  shift: number
  /** Share of its lighting (0–1). Between two scenes, the two shares add up to 1. */
  weight: number
  /** Its contact shadow: there only while the product stands on its pedestal. */
  contact: number
}

/** Part of a step during which a scene replaces the black (or the black returns). */
export const SCENE_WINDOW = { from: 0.15, to: 0.85 } as const
/**
 * From one scene to the next, the two photographs are consecutive full-screen
 * sections of one page: the first rises out of the screen as the second comes
 * up from below, both fully opaque and edge to edge. The slide is over before
 * the product settles, so it lands on a still pedestal.
 */
export const SLIDE_WINDOW = { from: 0.04, to: 0.82 } as const
/** The contact shadow appears over the end of the landing… */
export const CONTACT_LANDING = 0.3
/** …and goes as soon as the product leaves the surface. */
export const CONTACT_LIFTOFF = 0.12

function windowed(fraction: number, window: { from: number; to: number }): number {
  return travelEase(clamp((fraction - window.from) / (window.to - window.from)))
}

/** Whether the step from zone `index` to the next slides from one scene to another. */
export function slidesBetweenScenes(index: number, hasScene: readonly boolean[]): boolean {
  return Boolean(hasScene[index] && hasScene[index + 1])
}

/**
 * Presence of the scene of zone `index`. `hasScene[i]` tells whether zone `i`
 * has one. Between two scenes they slide vertically, like consecutive sections
 * of a page; next to a zone without one, the scene fades from or to the black
 * stage. With reduced motion there is no slide: the next scene fades in over
 * the previous one, in place.
 */
export function sceneAmountAt(
  progress: number,
  index: number,
  hasScene: readonly boolean[],
  out: SceneAmount = { set: 0, shift: 0, weight: 0, contact: 0 },
  options: { reducedMotion?: boolean } = {},
): SceneAmount {
  const position = clamp(progress, 0, ZONES.length - 1)
  out.set = 0
  out.shift = 0
  out.weight = 0
  out.contact = 0
  if (position <= index) {
    // Arriving from the zone before.
    const fraction = position - (index - 1)
    const slides = slidesBetweenScenes(index - 1, hasScene)
    // Waiting below the screen, out of sight.
    if (fraction <= 0) {
      if (slides && !options.reducedMotion) out.shift = 1
      return out
    }
    if (slides) {
      const slide = windowed(fraction, SLIDE_WINDOW)
      out.set = options.reducedMotion ? slide : 1
      out.shift = options.reducedMotion ? 0 : 1 - slide
      out.weight = slide
    } else {
      out.set = windowed(fraction, SCENE_WINDOW)
      out.weight = out.set
    }
    out.contact = travelEase(clamp((fraction - (1 - CONTACT_LANDING)) / CONTACT_LANDING))
    return out
  }
  // Leaving for the zone after.
  const fraction = position - index
  const slides = slidesBetweenScenes(index, hasScene)
  // Gone above the screen.
  if (fraction >= 1) {
    if (slides && !options.reducedMotion) out.shift = -1
    return out
  }
  if (slides) {
    const slide = windowed(fraction, SLIDE_WINDOW)
    // Drawn beneath the next one: with reduced motion it simply stays.
    out.set = 1
    out.shift = options.reducedMotion ? 0 : -slide
    out.weight = 1 - slide
  } else {
    out.set = 1 - windowed(fraction, SCENE_WINDOW)
    out.weight = out.set
  }
  out.contact = 1 - travelEase(clamp(fraction / CONTACT_LIFTOFF))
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

/**
 * Texts of a scene that slides away stay visible and leave with it; those of
 * the scene that slides in arrive with it and come forward once it is nearly
 * in place (they would otherwise cross the product on their way up).
 */
export const SLIDE_LAYER_ENTER = { from: 0.68, to: 1 } as const

/**
 * `layerVisibility`, aware of the slide between two scenes (none with reduced
 * motion: the texts then fade as usual).
 */
export function zoneLayerAt(
  progress: number,
  index: number,
  hasScene: readonly boolean[],
  out: LayerVisibility,
  windows: { leave: { from: number; to: number }; enter: { from: number; to: number } },
  reducedMotion = false,
): LayerVisibility {
  layerVisibility(progress, index, ZONES.length, out, windows)
  if (reducedMotion) return out
  if (slidesBetweenScenes(index, hasScene) && progress - index < 1) out.leave = 0
  if (slidesBetweenScenes(index - 1, hasScene)) {
    const arriving = progress - (index - 1)
    out.enter = clamp(
      (arriving - SLIDE_LAYER_ENTER.from) / (SLIDE_LAYER_ENTER.to - SLIDE_LAYER_ENTER.from),
    )
  }
  return out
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
