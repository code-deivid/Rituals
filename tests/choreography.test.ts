import { describe, expect, it } from 'vitest'
import { ayurvedaExperience } from '@/data/experiences/ayurveda'
import {
  LAYER_WINDOWS,
  REST_POSE,
  TRANSITIONS,
  activeZone,
  blendPose,
  coverRect,
  createStagePose,
  ingredientArc,
  isNarrowViewport,
  layerVisibility,
  nextZone,
  poseToPixels,
  productBounds,
  productPoseAt,
  referenceSize,
  resolvePoses,
  sceneAmountAt,
  sceneAnchor,
  travelEase,
  travelSeconds,
  zoneKind,
} from '@/experience/choreography'

const VH = 900
const poses = ayurvedaExperience.poses.wide
const { framing } = ayurvedaExperience.scene

describe('zone steps', () => {
  it('names the four zones in order, and the nearest one', () => {
    expect([0, 1, 2, 3].map(zoneKind)).toEqual([
      'presentation',
      'ingredients',
      'properties',
      'closing',
    ])
    expect(zoneKind(9)).toBe('closing')
    expect(activeZone(1.49)).toBe(1)
    expect(activeZone(1.51)).toBe(2)
    expect(activeZone(7)).toBe(3)
  })

  it('takes one full step per gesture, never skipping a zone', () => {
    expect(nextZone(0, 0, 1, false)).toBe(1)
    expect(nextZone(1, 1, -1, false)).toBe(0)
    expect(nextZone(3, 3, 1, false)).toBe(3)
    expect(nextZone(0, 0, -1, false)).toBe(0)
    // Inertia: same direction while moving keeps the same destination.
    expect(nextZone(1.4, 2, 1, true)).toBe(2)
    // Turning back half-way returns to the zone just left.
    expect(nextZone(1.4, 2, -1, true)).toBe(1)
    expect(nextZone(1.6, 1, 1, true)).toBe(2)
  })

  it('times each step, and partial steps in proportion', () => {
    expect(travelSeconds(1, 2)).toBeCloseTo(TRANSITIONS[1]?.seconds ?? 0)
    expect(travelSeconds(2, 1)).toBeCloseTo(TRANSITIONS[1]?.seconds ?? 0)
    expect(travelSeconds(1.5, 2)).toBeCloseTo((TRANSITIONS[1]?.seconds ?? 0) / 2)
    const all = TRANSITIONS.reduce((sum, step) => sum + step.seconds, 0)
    expect(travelSeconds(0, 3)).toBeCloseTo(all)
    expect(travelSeconds(0, 1, true)).toBeLessThan(0.5)
    // Every step is long enough to be seen.
    for (const step of TRANSITIONS) expect(step.seconds).toBeGreaterThanOrEqual(1.4)
  })
})

describe('final scene', () => {
  it('covers the screen like object-fit: cover', () => {
    const rect = coverRect(framing.wide, { width: 1440, height: 900 })
    expect(rect.width).toBeGreaterThanOrEqual(1440)
    expect(rect.height).toBeGreaterThanOrEqual(900)
    expect(rect.left).toBeLessThanOrEqual(0)
    expect(rect.left + rect.width).toBeGreaterThanOrEqual(1440)
    const sixteenNine = { ...framing.wide, width: 1920, height: 1080 }
    expect(coverRect(sixteenNine, { width: 1280, height: 720 })).toEqual({
      left: 0,
      top: 0,
      width: 1280,
      height: 720,
    })
  })

  it('stands the product on the pedestal at every resolution', () => {
    for (const viewport of [
      { width: 1920, height: 1080 },
      { width: 1440, height: 900 },
      { width: 1280, height: 720 },
      { width: 768, height: 1024 },
      { width: 390, height: 844 },
      { width: 320, height: 568 },
    ]) {
      const narrow = isNarrowViewport(viewport)
      const sceneFraming = narrow ? framing.narrow : framing.wide
      const anchor = sceneAnchor(sceneFraming, viewport)
      const pose = resolvePoses(ayurvedaExperience.poses, framing, viewport).closing
      const pixels = poseToPixels(pose, viewport, { x: 0, y: 0, height: 0 })
      // Lowest point of the (slightly tilted) base exactly on the contact point.
      const tilt = Math.abs(pose.tiltX)
      const lowest =
        pixels.y + (pixels.height / 2) * Math.cos(tilt) + (pixels.height / 2) * Math.sin(tilt)
      expect(lowest).toBeCloseTo(anchor.y, 6)
      expect(pixels.x).toBeCloseTo(anchor.x, 6)
      // The contact point follows the picture after scaling and cropping.
      const rect = coverRect(sceneFraming, viewport)
      expect(anchor.y).toBeCloseTo(rect.top + sceneFraming.contactY * rect.height, 6)
      // On screen, and narrower than the pedestal.
      expect(anchor.y).toBeLessThan(viewport.height)
      expect(pixels.height).toBeLessThan(anchor.pedestalWidth)
      expect(pose.glow).toBe(0)
    }
  })

  it('fades the scene in during the last step only, with the shadow as it lands', () => {
    expect(sceneAmountAt(2)).toEqual({ set: 0, contact: 0 })
    expect(sceneAmountAt(1.5)).toEqual({ set: 0, contact: 0 })
    const half = sceneAmountAt(2.5)
    expect(half.set).toBeGreaterThan(0.2)
    expect(half.set).toBeLessThan(0.8)
    expect(half.contact).toBe(0)
    expect(sceneAmountAt(3)).toEqual({ set: 1, contact: 1 })
  })
})

describe('product travel', () => {
  const at = (progress: number, offsets = [0, 0, 0, 0]) =>
    productPoseAt({ progress, offsets }, poses, VH, {}, createStagePose())

  it('rests exactly on each composition', () => {
    for (const [progress, kind] of [
      [1, 'ingredients'],
      [2, 'properties'],
      [3, 'closing'],
    ] as const) {
      const pose = at(progress)
      for (const [key, value] of Object.entries(poses[kind])) {
        expect(pose[key as keyof typeof pose]).toBeCloseTo(value, 6)
      }
    }
  })

  it('travels continuously from the ingredients to the properties', () => {
    const quarter = at(1.25)
    const half = at(1.5)
    const threeQuarters = at(1.75)
    // Leftwards, smaller and higher, step by step.
    expect(quarter.x).toBeLessThan(poses.ingredients.x)
    expect(half.x).toBeLessThan(quarter.x)
    expect(threeQuarters.x).toBeLessThan(half.x)
    expect(half.size).toBeLessThan(poses.ingredients.size)
    expect(half.size).toBeGreaterThan(poses.properties.size)
    expect(half.y).toBeLessThan(poses.ingredients.y)
    expect(half.y).toBeGreaterThan(poses.properties.y)
    // It swings towards the viewer half-way, and is back at rest at both ends.
    expect(half.depth).toBeGreaterThan(0.4)
  })

  it('never jumps: small steps of progress give small pose steps', () => {
    const resolved = resolvePoses(ayurvedaExperience.poses, framing, { width: 1440, height: VH })
    const at = (progress: number) =>
      productPoseAt({ progress, offsets: [] }, resolved, VH, {}, createStagePose())
    let previous = at(0)
    for (let progress = 0.002; progress <= 3; progress += 0.002) {
      const pose = at(progress)
      expect(Math.abs(pose.x - previous.x)).toBeLessThan(0.01)
      expect(Math.abs(pose.y - previous.y)).toBeLessThan(0.01)
      expect(Math.abs(pose.size - previous.size)).toBeLessThan(0.01)
      expect(Math.abs(pose.depth - previous.depth)).toBeLessThan(0.01)
      previous = pose
    }
  })

  it('lands on the pedestal: centre first, then shrinking and sinking', () => {
    const resolved = resolvePoses(ayurvedaExperience.poses, framing, { width: 1440, height: VH })
    const at = (progress: number) =>
      productPoseAt({ progress, offsets: [] }, resolved, VH, {}, createStagePose())
    const quarter = at(2.25)
    const half = at(2.5)
    // Sideways movement is mostly done half-way…
    expect(Math.abs(half.x - resolved.closing.x)).toBeLessThan(0.02)
    // …while the drop is still under way, and the glow fades on the way.
    expect(Math.abs(half.y - resolved.closing.y)).toBeGreaterThan(0.01)
    expect(quarter.glow).toBeLessThan(poses.properties.glow)
    expect(at(3).glow).toBeCloseTo(0)
  })

  it('on portrait screens, is in place before the next text enters', () => {
    const narrowPoses = ayurvedaExperience.poses.narrow
    const pose = productPoseAt(
      { progress: 1 + LAYER_WINDOWS.enter.from + 0.2, offsets: [] },
      narrowPoses,
      844,
      { narrow: true },
    )
    expect(pose.y).toBeCloseTo(narrowPoses.properties.y, 2)
  })

  it('carries the product up with the text while a tall composition is read', () => {
    const resting = at(2)
    const reading = at(2, [0, 0, 180, 0])
    expect(resting.y - reading.y).toBeCloseTo(180 / VH)
  })

  it('keeps only position and scale with reduced motion', () => {
    const pose = productPoseAt({ progress: 1.5, offsets: [] }, poses, VH, {
      reducedMotion: true,
    })
    expect(pose.turn).toBe(0)
    expect(pose.tiltX).toBe(0)
    expect(pose.depth).toBe(0)
  })

  it('eases softly at both ends', () => {
    expect(travelEase(0)).toBe(0)
    expect(travelEase(1)).toBe(1)
    expect(travelEase(0.1)).toBeLessThan(0.1)
    expect(travelEase(0.9)).toBeGreaterThan(0.9)
  })
})

describe('layers', () => {
  it('fades a composition out as the product leaves and the next one in as it lands', () => {
    expect(layerVisibility(1, 1)).toEqual({ enter: 1, leave: 0 })
    // Ingredients leave during the first part of the travel…
    expect(layerVisibility(1.2, 1).leave).toBeGreaterThan(0.4)
    expect(layerVisibility(1 + LAYER_WINDOWS.leave.to, 1).leave).toBeCloseTo(1, 6)
    // …and the properties are not there yet, then arrive.
    expect(layerVisibility(1.2, 2).enter).toBe(0)
    expect(layerVisibility(1.7, 2).enter).toBeGreaterThan(0.4)
    expect(layerVisibility(2, 2)).toEqual({ enter: 1, leave: 0 })
    // The last composition never leaves; the first is always entered.
    expect(layerVisibility(3, 3).leave).toBe(0)
    expect(layerVisibility(0, 0).enter).toBe(1)
  })

  it('is fully reversible: the same position gives the same state', () => {
    expect(layerVisibility(1.6, 2)).toEqual(layerVisibility(1.6, 2))
    expect(layerVisibility(1.3, 1).leave).toBeCloseTo(layerVisibility(1.3, 1).leave)
  })
})

describe('layout', () => {
  it('blends poses linearly', () => {
    const a = { ...REST_POSE, x: 0.2, size: 0.4 }
    const b = { ...REST_POSE, x: 0.6, size: 0.8 }
    const out = blendPose(a, b, 0.5, createStagePose())
    expect(out.x).toBeCloseTo(0.4)
    expect(out.size).toBeCloseTo(0.6)
  })

  it('sizes poses from the smaller side, capped on tall portrait screens', () => {
    expect(referenceSize({ width: 1440, height: 900 })).toBe(900)
    expect(referenceSize({ width: 390, height: 844 })).toBe(390)
    expect(referenceSize({ width: 820, height: 1180 })).toBe(590)
    expect(isNarrowViewport({ width: 1440, height: 900 })).toBe(false)
    expect(isNarrowViewport({ width: 1024, height: 768 })).toBe(false)
    expect(isNarrowViewport({ width: 390, height: 844 })).toBe(true)
    expect(isNarrowViewport({ width: 820, height: 1180 })).toBe(true)
  })

  it('converts a pose to pixels and to on-screen bounds', () => {
    const pose = { ...REST_POSE, x: 0.5, y: 0.5, size: 0.5 }
    const viewport = { width: 1440, height: 900 }
    expect(poseToPixels(pose, viewport, { x: 0, y: 0, height: 0 })).toEqual({
      x: 720,
      y: 450,
      height: 450,
    })
    expect(productBounds(pose, viewport, 1)).toEqual({
      top: 225,
      bottom: 675,
      left: 495,
      right: 945,
      centerX: 720,
    })
  })

  it('lays any number of ingredients on an arc', () => {
    expect(ingredientArc(0)).toEqual([])
    expect(ingredientArc(1)).toEqual([{ x: 0.5, drop: 0 }])
    expect(ingredientArc(2)).toEqual([
      { x: 0, drop: 1 },
      { x: 1, drop: 1 },
    ])
    const five = ingredientArc(5)
    expect(five.map((p) => p.x)).toEqual([0, 0.25, 0.5, 0.75, 1])
    expect(five[2]?.drop).toBe(0) // the centre one is highest
    expect(five[0]?.drop).toBe(1) // the outer ones hug the product
    expect(five[1]?.drop).toBeCloseTo(0.25)
  })
})
