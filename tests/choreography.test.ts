import { describe, expect, it } from 'vitest'
import { ayurvedaExperience } from '@/data/experiences/ayurveda'
import {
  LAYER_WINDOWS,
  REST_POSE,
  TRACK,
  activeZone,
  blendPose,
  buildTrack,
  createStagePose,
  ingredientArc,
  isNarrowViewport,
  layerVisibility,
  poseToPixels,
  productBounds,
  productPoseAt,
  referenceSize,
  trackAt,
  travelEase,
  zoneKind,
} from '@/experience/choreography'

const VH = 900
const poses = ayurvedaExperience.poses.wide

describe('scroll track', () => {
  it('alternates still stretches at each composition with long travels', () => {
    const track = buildTrack([0, 0, 0, 0], VH)
    const hold = TRACK.hold * VH
    const travel = TRACK.travel * VH
    expect(track.zones.map((zone) => zone.start)).toEqual([
      0,
      hold / 2 + travel,
      hold / 2 + travel + hold + travel,
      hold / 2 + travel + 2 * (hold + travel),
    ])
    expect(track.length).toBe(track.zones[3]?.end)
    // The travel is long enough to watch: more than a full screen of scroll.
    expect(travel).toBeGreaterThan(VH)
  })

  it('adds reading scroll to compositions taller than the screen', () => {
    const flat = buildTrack([0, 0, 0, 0], VH)
    const tall = buildTrack([0, 0, 300, 0], VH)
    expect(tall.length).toBe(flat.length + 300)
    expect(tall.zones[2]?.overflow).toBe(300)
    expect(buildTrack([-40, 0, 0, 0], VH).zones[0]?.overflow).toBe(0)
  })

  it('maps scroll to a continuous position, in both directions', () => {
    const track = buildTrack([0, 0, 0, 0], VH)
    const [first, second] = track.zones
    if (!first || !second) throw new Error('track')
    expect(trackAt(0, track).progress).toBe(0)
    expect(trackAt(first.end, track).progress).toBe(0)
    const middle = (first.end + second.start) / 2
    expect(trackAt(middle, track).progress).toBeCloseTo(0.5)
    expect(trackAt(second.start, track).progress).toBe(1)
    expect(trackAt(track.length, track).progress).toBe(3)
    expect(trackAt(track.length + 500, track).progress).toBe(3)
    // Never goes backwards as the scroll grows.
    let previous = -1
    for (let scroll = 0; scroll <= track.length; scroll += 7) {
      const { progress } = trackAt(scroll, track)
      expect(progress).toBeGreaterThanOrEqual(previous)
      previous = progress
    }
  })

  it('reads a tall composition before travelling on', () => {
    const track = buildTrack([0, 0, 300, 0], VH)
    const zone = track.zones[2]
    if (!zone) throw new Error('track')
    expect(trackAt(zone.readFrom - 10, track).offsets[2]).toBe(0)
    expect(trackAt(zone.readFrom + 120, track).offsets[2]).toBe(120)
    expect(trackAt(zone.readFrom + 120, track).progress).toBe(2)
    expect(trackAt(zone.end, track).offsets[2]).toBe(300)
  })

  it('names the four compositions in order, and the nearest one', () => {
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

  it('never jumps: small scroll steps give small pose steps', () => {
    const track = buildTrack([0, 0, 0, 0], VH)
    let previous = productPoseAt(trackAt(0, track), poses, VH)
    for (let scroll = 4; scroll <= track.length; scroll += 4) {
      const pose = productPoseAt(trackAt(scroll, track), poses, VH)
      expect(Math.abs(pose.x - previous.x)).toBeLessThan(0.01)
      expect(Math.abs(pose.y - previous.y)).toBeLessThan(0.01)
      expect(Math.abs(pose.size - previous.size)).toBeLessThan(0.01)
      previous = pose
    }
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
    const pose = productPoseAt({ progress: 1.5, offsets: [] }, poses, VH, { reducedMotion: true })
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
