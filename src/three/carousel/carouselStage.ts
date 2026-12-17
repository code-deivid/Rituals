import {
  applyBackdrop,
  coverRect,
  isNarrowViewport,
  type CoverRect,
} from '@/experience/choreography'
import { IDENTITY_TRANSFORM, type BackdropLook, type Staging } from '@/experience/compositionSchema'
import type { CarouselFraming, CarouselPhoto, CarouselScene } from '@/types/carousel'
import { clamp, lerp } from '@/utils/math'
import type { Viewport } from '../core/screenSpace'
import type { ProductPose } from './carouselLayout'

/**
 * The home carousel in a photographic setting. Pure (no Three.js, no DOM):
 * the 3D carousel stands the active product on the pedestal of its
 * collection's photograph with it, and the HTML backdrop draws that
 * photograph and the contact shadow with exactly the same numbers.
 *
 * Only the product at the centre stands on the pedestal. While the carousel
 * glides, the pedestal's hold fades with the ring distance (`stageWeight`):
 * the outgoing product rises back into the floating row as the incoming one
 * settles, so the transition is continuous in both directions.
 */

const DEG = Math.PI / 180

/** Where the active product stands in a collection's photograph, in px. */
export interface CarouselStage {
  framing: CarouselFraming
  /** On-screen rectangle of the photograph (`object-fit: cover`, plus zoom). */
  rect: CoverRect
  /** Where the front of the product's base meets the surface (when lifted: above it). */
  x: number
  y: number
  /** Size of the product on the pedestal. */
  height: number
  width: number
  /** Forward lean, turn on its own axis and sideways lean, in radians. */
  tilt: number
  turn: number
  lean: number
  /** Towards the viewer, in world units. */
  depth: number
  /** Lift above the surface, in px (Scene Editor). */
  lift: number
  surfaceRatio: number
  /** Multiplier of the contact shadow's darkness. */
  shadowAmount: number
  /**
   * The photograph this screen class draws (the scene's custom mobile picture
   * on phones, experience/devicePicture.ts), and its look (Scene Editor).
   */
  photo: CarouselPhoto
  look: BackdropLook | null
}

/** Framing of a setting for a viewport (portrait screens use `narrow`). */
export function carouselFraming(scene: CarouselScene, viewport: Viewport): CarouselFraming {
  return isNarrowViewport(viewport) ? scene.framing.narrow : scene.framing.wide
}

export function carouselStage(
  scene: CarouselScene,
  viewport: Viewport,
  activeHeight: number,
  staging: Staging | null = null,
): CarouselStage {
  const framing = applyBackdrop(carouselFraming(scene, viewport), staging?.backdrop)
  const rect = coverRect(framing, viewport)
  const product = staging?.product ?? IDENTITY_TRANSFORM
  const height = activeHeight * framing.productScale * product.scale
  const width = height * scene.productAspect
  const surfaceY = rect.top + framing.contactY * rect.height
  const dx = product.x * rect.width
  const dy = product.y * rect.height
  return {
    framing,
    rect,
    x: rect.left + framing.contactX * rect.width + dx,
    y: surfaceY + (width / 2) * framing.surfaceRatio + dy,
    height,
    width,
    tilt: framing.tilt + product.rotateX * DEG,
    turn: product.rotateY * DEG,
    lean: product.rotateZ * DEG,
    depth: product.z,
    lift: Math.max(-dy, 0),
    surfaceRatio: framing.surfaceRatio,
    shadowAmount: staging?.backdrop.shadow ?? 1,
    photo: scene.photo,
    look: staging?.look ?? null,
  }
}

/** How firmly a product stands on its pedestal at a ring distance (1 at the centre, 0 one slot away). */
export function stageWeight(distance: number): number {
  const away = clamp(Math.abs(distance))
  return 1 - away * away * (3 - 2 * away)
}

/**
 * How far the centre of a product leaning forward by `tilt` must rise so the
 * front of its base stays on the surface (the lean turns it about its centre).
 */
export function tiltDrop(height: number, width: number, tilt: number): number {
  return (width / 2) * Math.sin(Math.abs(tilt)) - (height / 2) * (1 - Math.cos(tilt))
}

/** Moves a carousel pose towards the pedestal by `weight` (0–1). */
export function applyStage(pose: ProductPose, stage: CarouselStage, weight: number): ProductPose {
  if (weight <= 0) return pose
  const centreY = stage.y - stage.height / 2 - tiltDrop(stage.height, stage.width, stage.tilt)
  pose.x = lerp(pose.x, stage.x, weight)
  pose.y = lerp(pose.y, centreY, weight)
  pose.height = lerp(pose.height, stage.height, weight)
  pose.tiltX = lerp(pose.tiltX, stage.tilt, weight)
  pose.turnY += stage.turn * weight
  pose.tiltZ = lerp(pose.tiltZ, stage.lean, weight)
  pose.depth = lerp(pose.depth, stage.depth, weight)
  return pose
}

/** Front of the base of a posed product, in px (where its contact shadow goes). */
export function poseBase(
  pose: ProductPose,
  aspect: number,
): { x: number; y: number; width: number } {
  const width = pose.height * aspect
  return {
    x: pose.x,
    y: pose.y + pose.height / 2 + tiltDrop(pose.height, width, pose.tiltX),
    width,
  }
}
