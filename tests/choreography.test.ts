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
  sceneFraming,
  SLIDE_WINDOW,
  zoneLayerAt,
  travelEase,
  travelSeconds,
  zoneKind,
} from '@/experience/choreography'

const VH = 900
const { scenes } = ayurvedaExperience
const hasScene = ['ingredients', 'properties', 'closing'].map((kind) =>
  Boolean(scenes[kind as keyof typeof scenes]),
)
const wide = { width: 1440, height: VH }
const resolved = resolvePoses(ayurvedaExperience.poses, scenes, wide)

describe('zone steps', () => {
  it('names the three zones in order, and the nearest one', () => {
    expect([0, 1, 2].map(zoneKind)).toEqual(['ingredients', 'properties', 'closing'])
    expect(zoneKind(9)).toBe('closing')
    expect(zoneKind(-1)).toBe('ingredients')
    expect(activeZone(0.49)).toBe(0)
    expect(activeZone(0.51)).toBe(1)
    expect(activeZone(7)).toBe(2)
  })

  it('starts on the ingredients: the carousel presented the product', () => {
    expect(zoneKind(0)).toBe('ingredients')
    expect(TRANSITIONS).toHaveLength(2)
  })

  it('takes one full step per gesture, never skipping a zone', () => {
    expect(nextZone(0, 0, 1, false)).toBe(1)
    expect(nextZone(1, 1, -1, false)).toBe(0)
    expect(nextZone(2, 2, 1, false)).toBe(2)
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
    expect(travelSeconds(0, 2)).toBeCloseTo(all)
    expect(travelSeconds(0, 1, true)).toBeLessThan(0.5)
    // Every step is long enough to be seen.
    for (const step of TRANSITIONS) expect(step.seconds).toBeGreaterThanOrEqual(1.4)
  })
})

describe('photographic scenes', () => {
  const closing = scenes.closing
  const properties = scenes.properties
  if (!closing || !properties) throw new Error('Ayurveda has two scenes')

  it('covers the screen like object-fit: cover', () => {
    const rect = coverRect(closing.framing.wide, { width: 1440, height: 900 })
    expect(rect.width).toBeGreaterThanOrEqual(1440)
    expect(rect.height).toBeGreaterThanOrEqual(900)
    expect(rect.left).toBeLessThanOrEqual(0)
    expect(rect.left + rect.width).toBeGreaterThanOrEqual(1440)
    const sixteenNine = { ...closing.framing.wide, width: 1920, height: 1080 }
    expect(coverRect(sixteenNine, { width: 1280, height: 720 })).toEqual({
      left: 0,
      top: 0,
      width: 1280,
      height: 720,
    })
  })

  it('keeps an off-centre pedestal centred on portrait screens, inside the picture', () => {
    for (const viewport of [
      { width: 390, height: 844 },
      { width: 320, height: 568 },
      { width: 768, height: 1024 },
    ]) {
      const framing = properties.framing.narrow
      const rect = coverRect(framing, viewport)
      const centre = rect.left + framing.contactX * rect.width
      expect(rect.left).toBeLessThanOrEqual(0)
      expect(rect.left + rect.width).toBeGreaterThanOrEqual(viewport.width - 1e-6)
      expect(Math.abs(centre - viewport.width / 2)).toBeLessThan(viewport.width * 0.12)
    }
  })

  it('stands the product on each pedestal at every resolution', () => {
    for (const viewport of [
      { width: 1920, height: 1080 },
      { width: 1440, height: 900 },
      { width: 1280, height: 720 },
      { width: 768, height: 1024 },
      { width: 390, height: 844 },
      { width: 320, height: 568 },
    ]) {
      const poses = resolvePoses(ayurvedaExperience.poses, scenes, viewport)
      for (const kind of ['properties', 'closing'] as const) {
        const scene = scenes[kind]
        if (!scene) continue
        const framing = sceneFraming(scene, viewport)
        const anchor = sceneAnchor(framing, viewport)
        const pose = poses[kind]
        const pixels = poseToPixels(pose, viewport, { x: 0, y: 0, height: 0 })
        // Lowest point of the (slightly tilted) base exactly on the contact point.
        const tilt = Math.abs(pose.tiltX)
        const lowest =
          pixels.y + (pixels.height / 2) * Math.cos(tilt) + (pixels.height / 2) * Math.sin(tilt)
        expect(lowest).toBeCloseTo(anchor.y, 6)
        expect(pixels.x).toBeCloseTo(anchor.x, 6)
        // The footprint is centred on the pedestal surface measured in the
        // picture, after scaling and cropping.
        const rect = coverRect(framing, viewport)
        expect(anchor.surfaceY).toBeCloseTo(rect.top + framing.contactY * rect.height, 6)
        expect(anchor.y - anchor.surfaceY).toBeCloseTo(
          (anchor.productWidth / 2) * framing.surfaceRatio,
          6,
        )
        // On screen, narrower than the pedestal, tilted like the picture, no glow.
        expect(anchor.y).toBeLessThan(viewport.height)
        expect(anchor.x).toBeGreaterThan(0)
        expect(anchor.x).toBeLessThan(viewport.width)
        expect(pixels.height).toBeLessThan(anchor.pedestalWidth)
        expect(pose.tiltX).toBe(framing.tilt)
        expect(pose.glow).toBe(0)
      }
    }
  })

  it('brings the first scene out of the black as the product lands on it', () => {
    expect(sceneAmountAt(0, 1, hasScene)).toEqual({ set: 0, shift: 0, weight: 0, contact: 0 })
    const half = sceneAmountAt(0.5, 1, hasScene)
    expect(half.set).toBeGreaterThan(0.2)
    expect(half.set).toBeLessThan(0.8)
    expect(half.contact).toBe(0)
    expect(sceneAmountAt(1, 1, hasScene)).toEqual({ set: 1, shift: 0, weight: 1, contact: 1 })
    // The final scene is not there yet.
    expect(sceneAmountAt(1, 2, hasScene).set).toBe(0)
  })

  it('slides from one photograph to the other like two sections of a page', () => {
    const at = (progress: number) => ({
      first: sceneAmountAt(progress, 1, hasScene),
      second: sceneAmountAt(progress, 2, hasScene),
    })
    // The first shadow goes as the product lifts off…
    expect(at(1.15).first.contact).toBe(0)
    let previous = at(1)
    for (let progress = 1.01; progress < 2; progress += 0.01) {
      const { first, second } = at(progress)
      // Both fully opaque, edge to edge (no gap, no overlap), moving upwards.
      expect(first.set).toBe(1)
      expect(second.set).toBe(1)
      expect(second.shift - first.shift).toBeCloseTo(1, 9)
      expect(first.shift).toBeLessThanOrEqual(previous.first.shift)
      // The light passes from one scene to the other.
      expect(first.weight + second.weight).toBeCloseTo(1, 6)
      previous = { first, second }
    }
    expect(at(1).first.shift).toBe(0)
    expect(at(1).second.set).toBe(0)
    expect(at(1 + SLIDE_WINDOW.to).second.shift).toBeCloseTo(0, 6)
    // …and the second shadow appears only as it lands, on a still pedestal.
    expect(at(1.6).second.contact).toBe(0)
    expect(at(2).second).toEqual({ set: 1, shift: 0, weight: 1, contact: 1 })
    expect(at(2).first.set).toBe(0)
    // Out of sight at either end: above once passed, below before its turn.
    expect(at(2).first.shift).toBe(-1)
    expect(at(1).second.shift).toBe(1)
    expect(zoneLayerAt(2, 1, hasScene, { enter: 0, leave: 0 }, LAYER_WINDOWS).leave).toBe(1)
  })

  it('does not slide with reduced motion: the next scene fades in, in place', () => {
    const first = sceneAmountAt(1.5, 1, hasScene, undefined, { reducedMotion: true })
    const second = sceneAmountAt(1.5, 2, hasScene, undefined, { reducedMotion: true })
    expect(first.shift).toBe(0)
    expect(second.shift).toBe(0)
    expect(first.set).toBe(1)
    expect(second.set).toBeGreaterThan(0)
    expect(second.set).toBeLessThan(1)
  })

  it('keeps the texts of a sliding scene on it, and brings the next ones late', () => {
    const out = { enter: 0, leave: 0 }
    // The properties stay and leave with their photograph.
    expect(zoneLayerAt(1.5, 1, hasScene, out, LAYER_WINDOWS).leave).toBe(0)
    // The closing words arrive with theirs, and come forward once it is in place.
    expect(zoneLayerAt(1.4, 2, hasScene, out, LAYER_WINDOWS).enter).toBe(0)
    expect(zoneLayerAt(2, 2, hasScene, out, LAYER_WINDOWS).enter).toBe(1)
    // Elsewhere, and with reduced motion, the usual fades.
    expect(zoneLayerAt(0.3, 0, hasScene, out, LAYER_WINDOWS).leave).toBeGreaterThan(0.5)
    expect(zoneLayerAt(1.5, 1, hasScene, out, LAYER_WINDOWS, true).leave).toBe(1)
  })

  it('is reversible: the same position gives the same scene state', () => {
    expect(sceneAmountAt(1.45, 2, hasScene)).toEqual(sceneAmountAt(1.45, 2, hasScene))
  })
})

describe('product travel', () => {
  const at = (progress: number, offsets = [0, 0, 0], poses = resolved) =>
    productPoseAt({ progress, offsets }, poses, VH, {}, createStagePose())

  it('rests exactly on each composition', () => {
    for (const [progress, kind] of [
      [0, 'ingredients'],
      [1, 'properties'],
      [2, 'closing'],
    ] as const) {
      const pose = at(progress)
      for (const [key, value] of Object.entries(resolved[kind])) {
        expect(pose[key as keyof typeof pose]).toBeCloseTo(value, 6)
      }
    }
  })

  it('travels continuously from the ingredients onto the left pedestal', () => {
    const quarter = at(0.25)
    const half = at(0.5)
    const threeQuarters = at(0.75)
    // Leftwards and smaller, step by step; the glow goes out on the way.
    expect(quarter.x).toBeLessThan(resolved.ingredients.x)
    expect(half.x).toBeLessThan(quarter.x)
    expect(threeQuarters.x).toBeLessThanOrEqual(half.x)
    expect(half.size).toBeLessThan(resolved.ingredients.size)
    expect(half.size).toBeGreaterThan(resolved.properties.size)
    expect(half.glow).toBeLessThan(resolved.ingredients.glow)
    expect(resolved.properties.glow).toBe(0)
  })

  it('flies from one pedestal to the other in an arc', () => {
    const half = at(1.5)
    const straight = (resolved.properties.y + resolved.closing.y) / 2
    expect(half.x).toBeGreaterThan(resolved.properties.x)
    expect(half.x).toBeLessThan(resolved.closing.x)
    // Above the straight line between the two pedestals: it leaves the surface.
    expect(half.y).toBeLessThan(straight - 0.03)
    expect(half.glow).toBe(0)
  })

  it('never jumps: small steps of progress give small pose steps', () => {
    let previous = at(0)
    for (let progress = 0.002; progress <= 2; progress += 0.002) {
      const pose = at(progress)
      expect(Math.abs(pose.x - previous.x)).toBeLessThan(0.01)
      expect(Math.abs(pose.y - previous.y)).toBeLessThan(0.01)
      expect(Math.abs(pose.size - previous.size)).toBeLessThan(0.01)
      expect(Math.abs(pose.depth - previous.depth)).toBeLessThan(0.01)
      previous = pose
    }
  })

  it('carries the product up with the text while a tall composition is read', () => {
    const resting = at(0)
    const reading = at(0, [180, 0, 0])
    expect(resting.y - reading.y).toBeCloseTo(180 / VH)
  })

  it('keeps only position and scale with reduced motion', () => {
    const pose = productPoseAt({ progress: 0.5, offsets: [] }, resolved, VH, {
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
    expect(layerVisibility(0, 0)).toEqual({ enter: 1, leave: 0 })
    // Ingredients leave during the first part of the travel…
    expect(layerVisibility(0.2, 0).leave).toBeGreaterThan(0.4)
    expect(layerVisibility(LAYER_WINDOWS.leave.to, 0).leave).toBeCloseTo(1, 6)
    // …and the properties are not there yet, then arrive.
    expect(layerVisibility(0.2, 1).enter).toBe(0)
    expect(layerVisibility(0.7, 1).enter).toBeGreaterThan(0.4)
    expect(layerVisibility(1, 1)).toEqual({ enter: 1, leave: 0 })
    // The last composition never leaves; the first is always entered.
    expect(layerVisibility(2, 2).leave).toBe(0)
    expect(layerVisibility(0, 0).enter).toBe(1)
  })

  it('is fully reversible: the same position gives the same state', () => {
    expect(layerVisibility(0.6, 1)).toEqual(layerVisibility(0.6, 1))
    expect(layerVisibility(0.3, 0).leave).toBeCloseTo(layerVisibility(0.3, 0).leave)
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
