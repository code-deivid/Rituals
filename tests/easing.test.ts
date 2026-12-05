import { describe, expect, it } from 'vitest'
import { cubicBezier, easings } from '@/utils/easing'
import { ringDelta, sampleTable, wrap } from '@/utils/math'

describe('easing', () => {
  it('pins the end points and is monotonic', () => {
    for (const ease of Object.values(easings)) {
      expect(ease(0)).toBe(0)
      expect(ease(1)).toBe(1)
      let previous = 0
      for (let t = 0.05; t <= 1; t += 0.05) {
        const value = ease(t)
        expect(value).toBeGreaterThanOrEqual(previous - 1e-9)
        expect(value).toBeLessThanOrEqual(1 + 1e-9) // no overshoot
        previous = value
      }
    }
  })

  it('matches the linear curve', () => {
    expect(cubicBezier(0, 0, 1, 1)(0.3)).toBeCloseTo(0.3)
  })
})

describe('math helpers', () => {
  it('wraps and measures ring distances', () => {
    expect(wrap(-1, 8)).toBe(7)
    expect(ringDelta(0, 7, 8)).toBe(-1)
    expect(ringDelta(7, 0, 8)).toBe(1)
  })

  it('interpolates tables', () => {
    expect(sampleTable([0, 10, 20], 1.5)).toBe(15)
    expect(sampleTable([0, 10, 20], 9)).toBe(20)
  })
})
