import { describe, expect, it } from 'vitest'
import { inkHalo, isDarkInk, luminance } from '@/experience/sceneInk'

describe('scene ink', () => {
  it('reads hex and rgb() colours', () => {
    expect(luminance('#ffffff')).toBeCloseTo(1)
    expect(luminance('#000')).toBeCloseTo(0)
    expect(luminance('rgb(255 255 255 / 80%)')).toBeCloseTo(1)
    expect(luminance('not a colour')).toBeNull()
  })

  it('tells dark words (Sakura) from light ones (Ayurveda, Yozakura)', () => {
    expect(isDarkInk('#3f2329')).toBe(true)
    expect(isDarkInk('#f6eee2')).toBe(false)
    expect(isDarkInk('#f7edf3')).toBe(false)
    expect(isDarkInk('nonsense')).toBe(false)
  })

  it('keeps the original dark halo behind light words', () => {
    expect(inkHalo('#f6eee2')).toBe('0 1px 18px rgb(0 0 0 / 40%)')
    expect(inkHalo('#3f2329')).toContain('255 247 242')
  })
})
