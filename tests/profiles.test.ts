import { describe, expect, it } from 'vitest'
import {
  createFoamCanProfiles,
  createJarProfiles,
  labelTextureSize,
  profileLength,
  resampleByArcLength,
} from '@/three/geometry/profiles'

describe.each([
  ['jar', createJarProfiles()],
  ['foam can', createFoamCanProfiles()],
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

describe('parametric dimensions', () => {
  it('a taller jar body moves the lid joint up', () => {
    const base = createJarProfiles()
    const tall = createJarProfiles({ bodyHeight: 1.6 })
    expect(tall.bodyTop).toBeGreaterThan(base.bodyTop)
  })

  it('the foam can is much taller than wide', () => {
    const can = createFoamCanProfiles()
    expect(1 / (can.maxRadius * 2)).toBeGreaterThan(3)
  })

  it('label texture size follows the band aspect', () => {
    const jar = createJarProfiles()
    const { width, height } = labelTextureSize(jar, 2048)
    const ratio = (jar.label.top - jar.label.bottom) / (jar.label.radius * jar.label.arc)
    expect(height / width).toBeCloseTo(ratio, 2)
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
