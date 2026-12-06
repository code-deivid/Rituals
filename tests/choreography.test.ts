import { describe, expect, it } from 'vitest'
import {
  REST_POSE,
  chapterPositionFromScroll,
  chapterReveal,
  easeInOut,
  isNarrowViewport,
  poseToPixels,
  resolveKeyframes,
  samplePose,
} from '@/experience/choreography'

describe('choreography engine', () => {
  const keyframes = resolveKeyframes([
    { chapter: 1, at: 0, x: 0.7, lidLift: 0.4 },
    { chapter: 0, at: 0, x: 0.5, y: 0.4, lidLift: 0 },
    { chapter: 2, at: 0.5, y: 0.6 },
  ])

  it('sorts keyframes and carries unchanged values forward', () => {
    expect(keyframes.map((k) => k.position)).toEqual([0, 1, 2.5])
    expect(keyframes[1]?.pose.y).toBe(0.4)
    expect(keyframes[2]?.pose.x).toBe(0.7)
    expect(keyframes[2]?.pose.lidLift).toBe(0.4)
    expect(keyframes[0]?.pose.size).toBe(REST_POSE.size)
  })

  it('samples exact keyframes, eases between them and holds beyond the ends', () => {
    expect(samplePose(keyframes, 0).x).toBe(0.5)
    expect(samplePose(keyframes, 1).x).toBe(0.7)
    expect(samplePose(keyframes, 0.5).x).toBeCloseTo(0.6)
    expect(samplePose(keyframes, 0.25).x).toBeLessThan(0.55) // eased, not linear
    expect(samplePose(keyframes, -3).x).toBe(0.5)
    expect(samplePose(keyframes, 9).y).toBe(0.6)
  })

  it('is reversible: the same position always gives the same pose', () => {
    const forward = samplePose(keyframes, 1.7)
    samplePose(keyframes, 2.4)
    expect(samplePose(keyframes, 1.7)).toEqual(forward)
  })

  it('eases with zero velocity at both ends', () => {
    expect(easeInOut(0)).toBe(0)
    expect(easeInOut(1)).toBe(1)
    expect(easeInOut(0.5)).toBeCloseTo(0.5)
    expect(easeInOut(0.01)).toBeLessThan(0.0001)
  })

  it('maps the native scroll to a continuous chapter position', () => {
    const chapters = [
      { top: 0, length: 1000 },
      { top: 1000, length: 2000 },
      { top: 3000, length: 500 },
    ]
    expect(chapterPositionFromScroll(0, chapters)).toBe(0)
    expect(chapterPositionFromScroll(500, chapters)).toBe(0.5)
    expect(chapterPositionFromScroll(2000, chapters)).toBe(1.5)
    expect(chapterPositionFromScroll(3500, chapters)).toBe(3)
    expect(chapterPositionFromScroll(99999, chapters)).toBe(3)
  })

  it('reveals each kind of chapter text at the right moment', () => {
    expect(chapterReveal('intro', 0)).toBe(1)
    expect(chapterReveal('intro', 1)).toBe(0)
    expect(chapterReveal('ingredient', -0.5)).toBe(0)
    expect(chapterReveal('ingredient', 0.5)).toBe(1)
    expect(chapterReveal('ingredient', 1)).toBe(0)
    expect(chapterReveal('closing', 0)).toBe(0)
    expect(chapterReveal('closing', 1)).toBe(1)
  })

  it('converts viewport fractions to pixels and detects portrait screens', () => {
    const pixels = poseToPixels(
      { ...REST_POSE, x: 0.5, y: 0.5, size: 0.5 },
      { width: 1440, height: 900 },
      { x: 0, y: 0, height: 0 },
    )
    expect(pixels).toEqual({ x: 720, y: 450, height: 450 })
    expect(isNarrowViewport({ width: 1440, height: 900 })).toBe(false)
    expect(isNarrowViewport({ width: 390, height: 844 })).toBe(true)
    expect(isNarrowViewport({ width: 820, height: 1180 })).toBe(true)
  })
})
