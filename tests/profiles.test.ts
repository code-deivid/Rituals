import { describe, expect, it } from 'vitest'
import {
  createFlaconProfiles,
  createJarProfiles,
  profileLength,
  resampleByArcLength,
} from '@/three/geometry/profiles'

describe.each([
  ['jar', createJarProfiles()],
  ['flacon', createFlaconProfiles()],
])('%s profiles', (_name, profiles) => {
  it('spans exactly one unit, base at -0.5', () => {
    const ys = [...profiles.body, ...profiles.lid].map((p) => p.y)
    expect(Math.min(...ys)).toBeCloseTo(-0.5)
    expect(Math.max(...ys)).toBeCloseTo(0.5)
  })

  it('starts and ends on the axis so the lathe is closed', () => {
    for (const profile of [profiles.body, profiles.lid]) {
      expect(profile[0]?.x).toBe(0)
      expect(profile[profile.length - 1]?.x).toBe(0)
    }
  })

  it('places the label band on the body', () => {
    expect(profiles.label.bottom).toBeGreaterThan(-0.5)
    expect(profiles.label.top).toBeGreaterThan(profiles.label.bottom)
    const lidBottom = Math.min(...profiles.lid.map((p) => p.y))
    expect(profiles.label.top).toBeLessThan(lidBottom)
  })
})

describe('resampleByArcLength', () => {
  it('spaces points evenly and keeps both ends', () => {
    const points = [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 1, y: 3 },
    ]
    const result = resampleByArcLength(points, 5)
    expect(result).toHaveLength(5)
    expect(result[0]).toEqual({ x: 0, y: 0 })
    expect(result[4]).toEqual({ x: 1, y: 3 })
    expect(profileLength(result)).toBeCloseTo(4)
    expect(result[1]).toEqual({ x: 1, y: 0 })
  })
})
