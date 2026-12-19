/**
 * Phase 4.6: resolution of the WebGL canvas, the adaptive resolution, the
 * comparison knobs and the frame statistics.
 */
import { gsap } from 'gsap'
import { describe, expect, it, vi } from 'vitest'
import { FrameStats } from '@/three/core/frameStats'
import { GRAPHICS, graphicsFor, screenClassOf } from '@/three/core/graphics'
import {
  AdaptiveResolution,
  NO_LAB,
  parseRenderLab,
  pixelRatioFor,
  renderLab,
} from '@/three/core/renderQuality'
import { configureMotionTiming, LAG_ADJUSTED_MS, LAG_THRESHOLD_MS } from '@/experience/motionTiming'

const phone = {
  width: 430,
  height: 932,
  devicePixelRatio: 3,
  coarsePointer: true,
  reducedMotion: false,
}
const tablet = {
  width: 820,
  height: 1180,
  devicePixelRatio: 2,
  coarsePointer: true,
  reducedMotion: false,
}
const desktop = {
  width: 1920,
  height: 1080,
  devicePixelRatio: 1,
  coarsePointer: false,
  reducedMotion: false,
}

describe('pixel ratio of the canvas', () => {
  it('is capped, never above the screen’s own, never below 1', () => {
    expect(pixelRatioFor({ devicePixelRatio: 3, width: 430, height: 932, maxPixelRatio: 2 })).toBe(
      2,
    )
    expect(
      pixelRatioFor({ devicePixelRatio: 3, width: 430, height: 932, maxPixelRatio: 1.5 }),
    ).toBe(1.5)
    expect(
      pixelRatioFor({ devicePixelRatio: 1, width: 1920, height: 1080, maxPixelRatio: 2 }),
    ).toBe(1)
    expect(
      pixelRatioFor({ devicePixelRatio: 2, width: 390, height: 844, maxPixelRatio: 0.5 }),
    ).toBe(1)
  })

  it('a very large screen stays within the pixel budget', () => {
    const ratio = pixelRatioFor({
      devicePixelRatio: 2,
      width: 2560,
      height: 1440,
      maxPixelRatio: 2,
    })
    expect(2560 * 1440 * ratio * ratio).toBeLessThanOrEqual(5_200_001)
  })
})

describe('graphics settings per screen class', () => {
  it('classes screens by pointer and size', () => {
    expect(screenClassOf(phone)).toBe('phone')
    expect(screenClassOf(tablet)).toBe('tablet')
    expect(screenClassOf(desktop)).toBe('desktop')
  })

  it('uses the site’s settings without knobs', () => {
    for (const screen of [phone, tablet, desktop]) {
      const settings = graphicsFor(screen, NO_LAB)
      expect(settings.maxPixelRatio).toBe(GRAPHICS[settings.screenClass].maxPixelRatio)
      expect(settings.antialias).toBe(GRAPHICS.antialias)
    }
  })

  it('the knobs override them; reduced motion never adapts', () => {
    const lab = parseRenderLab('?dpr=1.25&aa=0&adaptive=1')
    const settings = graphicsFor(phone, lab)
    expect(settings).toMatchObject({ maxPixelRatio: 1.25, antialias: false, adaptive: true })
    expect(graphicsFor({ ...phone, reducedMotion: true }, lab).adaptive).toBe(false)
    expect(graphicsFor({ ...phone, editorFrame: true }, lab).adaptive).toBe(false)
  })

  it('keeps the desktop at 2 (its screens are 1×: unchanged)', () => {
    expect(GRAPHICS.desktop.maxPixelRatio).toBe(2)
    expect(GRAPHICS.desktop.adaptive).toBe(false)
    // Phase 4.6 decision: phones unchanged, tablets capped at 1.5, no adaptive resolution.
    expect(GRAPHICS.phone.maxPixelRatio).toBe(2)
    expect(GRAPHICS.tablet.maxPixelRatio).toBe(1.5)
    expect([GRAPHICS.phone.adaptive, GRAPHICS.tablet.adaptive]).toEqual([false, false])
  })
})

describe('comparison knobs', () => {
  it('reads ?dpr, ?aa, ?adaptive, ?pbr, ?diag and ?lag', () => {
    expect(parseRenderLab('?dpr=1.5&aa=off&pbr=lite&diag=1&lag=gsap')).toEqual({
      maxPixelRatio: 1.5,
      antialias: false,
      adaptive: null,
      pbr: 'lite',
      diagnostics: true,
      lag: 'gsap',
    })
    expect(parseRenderLab('?dpr=actual').maxPixelRatio).toBeNull()
    expect(parseRenderLab('?dpr=abc').maxPixelRatio).toBeNull()
    expect(parseRenderLab('')).toEqual(NO_LAB)
  })

  it('tests run like a production build: no knobs', () => {
    expect(renderLab()).toEqual(NO_LAB)
  })
})

describe('adaptive resolution', () => {
  const options = { levels: [2, 1.75, 1.5], minFrames: 10, settleMs: 1000, raiseAfterMs: 5000 }

  it('lowers one step after enough slow frames, only once the scene is still', () => {
    const adaptive = new AdaptiveResolution(options, 0)
    for (let i = 0; i < 10; i++) adaptive.frame(40, 2000 + i * 40)
    expect(adaptive.cap).toBe(2)
    expect(adaptive.pending).toBe(1.75)
    expect(adaptive.applyPending(3000)).toBe(true)
    expect(adaptive.cap).toBe(1.75)
    expect(adaptive.pending).toBeNull()
  })

  it('ignores a few hiccups and pauses (no change)', () => {
    const adaptive = new AdaptiveResolution(options, 0)
    for (let i = 0; i < 10; i++) adaptive.frame(i < 2 ? 60 : 16.7, 2000 + i * 17)
    adaptive.frame(900, 3000) // a pause, not a frame
    expect(adaptive.pending).toBeNull()
  })

  it('waits between changes and raises only after a long, clean stretch (hysteresis)', () => {
    const adaptive = new AdaptiveResolution(options, 0)
    for (let i = 0; i < 10; i++) adaptive.frame(40, 2000)
    adaptive.applyPending(2000)
    // Slow again right away: too soon to lower another step.
    for (let i = 0; i < 10; i++) adaptive.frame(40, 2500)
    expect(adaptive.pending).toBeNull()
    // Fluid, but not for long enough: stays.
    for (let i = 0; i < 10; i++) adaptive.frame(16.7, 4000)
    expect(adaptive.pending).toBeNull()
    // Fluid after raiseAfterMs: one step up.
    for (let i = 0; i < 10; i++) adaptive.frame(16.7, 8000)
    expect(adaptive.pending).toBe(2)
  })

  it('never goes below its last level', () => {
    const adaptive = new AdaptiveResolution(options, 0)
    for (let step = 0; step < 5; step++) {
      for (let i = 0; i < 10; i++) adaptive.frame(40, 2000 + step * 2000)
      adaptive.applyPending(2000 + step * 2000)
    }
    expect(adaptive.cap).toBe(1.5)
  })
})

describe('frame statistics', () => {
  it('summarises percentiles and slow frames', () => {
    const stats = new FrameStats(100)
    for (let i = 0; i < 95; i++) stats.add(16.7, 0.5)
    for (let i = 0; i < 4; i++) stats.add(25, 1)
    stats.add(50, 2)
    stats.add(300, 1) // a pause: ignored
    const summary = stats.summary()
    expect(summary.frames).toBe(100)
    expect(summary.over16).toBe(5)
    expect(summary.over33).toBe(1)
    expect(summary.p50Ms).toBeCloseTo(16.7)
    expect(summary.p99Ms).toBe(50)
    stats.reset()
    expect(stats.summary().frames).toBe(0)
  })
})

describe('motion timing', () => {
  it('a stalled frame over 100 ms counts as 33 ms; ?lag=gsap restores GSAP’s 500 ms', () => {
    const spy = vi.spyOn(gsap.ticker, 'lagSmoothing')
    configureMotionTiming()
    expect(spy).toHaveBeenLastCalledWith(LAG_THRESHOLD_MS, LAG_ADJUSTED_MS)
    expect([LAG_THRESHOLD_MS, LAG_ADJUSTED_MS]).toEqual([100, 33])
    configureMotionTiming({ gsapDefault: true })
    expect(spy).toHaveBeenLastCalledWith(500, 33)
    configureMotionTiming()
    spy.mockRestore()
  })
})
