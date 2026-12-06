import type { PoseKeyframe, StagePose } from '@/types/experience'
import { clamp, lerp } from '@/utils/math'

/**
 * Choreography engine of the ritual experiences. Pure and free of Three.js:
 * the same functions drive the 3D product and are unit-tested.
 *
 * The scroll is expressed as a continuous "chapter position": 2.5 means half-way
 * through the third chapter. Keyframes are pinned to chapter positions, so the
 * product stays in step with the text whatever the length of each chapter.
 */

export interface ResolvedKeyframe {
  position: number
  pose: StagePose
}

export const REST_POSE: StagePose = {
  x: 0.5,
  y: 0.45,
  size: 0.5,
  turn: 0,
  tiltX: 0,
  tiltZ: 0,
  lidLift: 0,
  lidTilt: 0,
  glow: 1,
}

const POSE_KEYS = Object.keys(REST_POSE) as (keyof StagePose)[]

export function createStagePose(): StagePose {
  return { ...REST_POSE }
}

/**
 * Sorts the keyframes and fills every missing value with the previous one, so a
 * keyframe only has to state what changes.
 */
export function resolveKeyframes(keyframes: readonly PoseKeyframe[]): ResolvedKeyframe[] {
  const sorted = [...keyframes].sort((a, b) => a.chapter + a.at - (b.chapter + b.at))
  let previous: StagePose = REST_POSE
  return sorted.map((keyframe) => {
    const pose = { ...previous }
    for (const key of POSE_KEYS) {
      const value = keyframe[key]
      if (value !== undefined) pose[key] = value
    }
    previous = pose
    return { position: keyframe.chapter + clamp(keyframe.at, 0, 1), pose }
  })
}

/** Ease in and out with zero velocity at both ends: moves never start or stop abruptly. */
export function easeInOut(t: number): number {
  const x = clamp(t, 0, 1)
  return x * x * x * (x * (x * 6 - 15) + 10)
}

/** Pose at `position`, holding the first and last keyframes beyond the ends. */
export function samplePose(
  keyframes: readonly ResolvedKeyframe[],
  position: number,
  out: StagePose = createStagePose(),
): StagePose {
  const first = keyframes[0]
  if (!first) return Object.assign(out, REST_POSE)
  let from = first
  let to = first
  for (const keyframe of keyframes) {
    if (keyframe.position <= position) from = keyframe
    if (keyframe.position >= position) {
      to = keyframe
      break
    }
    to = keyframe
  }
  const span = to.position - from.position
  const t = span > 0 ? easeInOut((position - from.position) / span) : 0
  for (const key of POSE_KEYS) out[key] = lerp(from.pose[key], to.pose[key], t)
  return out
}

/** Linear blend of two poses (used to cross from the carousel into the experience). */
export function blendPose(a: StagePose, b: StagePose, t: number, out: StagePose): StagePose {
  for (const key of POSE_KEYS) out[key] = lerp(a[key], b[key], t)
  return out
}

export interface ViewportSize {
  width: number
  height: number
}

/** Portrait and small screens put the text under the product. */
export function isNarrowViewport({ width, height }: ViewportSize): boolean {
  return width < 640 || height > width * 1.05
}

/**
 * Reference size of `StagePose.size`, in px: the viewport height, limited by the
 * width on portrait screens so the product never overflows sideways.
 */
export function referenceSize({ width, height }: ViewportSize): number {
  return Math.min(height, width / 0.72)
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

/**
 * Continuous chapter position from the scroll offset, given each chapter's top
 * and scrollable length (both in px).
 */
export function chapterPositionFromScroll(
  scrollY: number,
  chapters: readonly { top: number; length: number }[],
): number {
  let position = 0
  for (let index = 0; index < chapters.length; index++) {
    const chapter = chapters[index]
    if (!chapter) continue
    if (scrollY < chapter.top) break
    const local = chapter.length > 0 ? (scrollY - chapter.top) / chapter.length : 1
    position = index + clamp(local, 0, 1)
  }
  return position
}

function smooth(value: number): number {
  const x = clamp(value, 0, 1)
  return x * x * (3 - 2 * x)
}

/**
 * Visibility (0–1) of a chapter's text at `local` progress through that chapter
 * (negative before it, above 1 after it).
 * - intro: visible on arrival, leaves as the product starts to open;
 * - opening / ingredient: arrives just before its chapter, leaves before the next;
 * - closing: arrives once the product has recomposed, and stays.
 */
export function chapterReveal(kind: 'intro' | 'opening' | 'ingredient' | 'closing', local: number) {
  switch (kind) {
    case 'intro':
      return 1 - smooth((local - 0.3) / 0.4)
    case 'closing':
      return smooth((local - 0.3) / 0.35)
    default:
      return Math.min(smooth((local + 0.08) / 0.38), 1 - smooth((local - 0.7) / 0.26))
  }
}
