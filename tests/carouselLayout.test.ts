import { describe, expect, it } from 'vitest'
import {
  computeCarouselMetrics,
  glideRotation,
  computeProductPose,
  drawnDistance,
  getLayoutMode,
  preloadOrder,
} from '@/three/carousel/carouselLayout'

const viewports = [
  [320, 568],
  [375, 812],
  [390, 844],
  [768, 1024],
  [1024, 768],
  [1440, 900],
  [1920, 1080],
  [2560, 1440],
] as const

describe('carousel layout', () => {
  it.each(viewports)('centres the active product at %ix%i', (width, height) => {
    const metrics = computeCarouselMetrics({ width, height })
    const pose = computeProductPose(2, 2, 8, metrics)
    expect(pose.x).toBe(width / 2)
    expect(pose.distance).toBe(0)
    expect(pose.height).toBe(metrics.activeHeight)
    expect(Math.abs(pose.tiltZ)).toBe(0)
    expect(Math.abs(pose.turnY)).toBe(0)
  })

  it.each(viewports)('keeps the wrap-around slot off-screen at %ix%i', (width, height) => {
    const metrics = computeCarouselMetrics({ width, height })
    const farthest = metrics.slotOffsets[metrics.slotOffsets.length - 1] ?? 0
    const scale = metrics.slotScales[metrics.slotScales.length - 1] ?? 0
    expect(farthest - (metrics.activeHeight * scale) / 2).toBeGreaterThan(width / 2)
  })

  it('only ever produces a single uniform size per product', () => {
    const metrics = computeCarouselMetrics({ width: 1440, height: 900 })
    const pose = computeProductPose(5, 2.37, 8, metrics)
    // There is no width/height pair to get out of proportion.
    expect(Object.keys(pose)).not.toContain('scaleX')
    expect(Object.keys(pose)).not.toContain('scaleY')
    expect(pose.height).toBeLessThan(metrics.activeHeight)
  })

  it('is symmetric: left and right neighbours mirror each other', () => {
    const metrics = computeCarouselMetrics({ width: 1440, height: 900 })
    const left = computeProductPose(1, 2, 8, metrics)
    const right = computeProductPose(3, 2, 8, metrics)
    expect(left.x - metrics.centerX).toBeCloseTo(metrics.centerX - right.x)
    expect(left.height).toBe(right.height)
    expect(left.tiltZ).toBeCloseTo(-right.tiltZ)
  })

  it('wraps around the ring (navigation is circular)', () => {
    const metrics = computeCarouselMetrics({ width: 1440, height: 900 })
    // From the first collection, the last one sits immediately to the left.
    expect(computeProductPose(7, 0, 8, metrics).distance).toBe(-1)
    // Position keeps counting across laps.
    expect(computeProductPose(0, 8, 8, metrics).distance).toBe(0)
  })

  it('dims and shrinks products as they move away from the centre', () => {
    const metrics = computeCarouselMetrics({ width: 1440, height: 900 })
    const poses = [0, 1, 2, 3].map((d) => computeProductPose(d, 0, 8, metrics))
    for (let i = 1; i < poses.length; i++) {
      const previous = poses[i - 1]
      const current = poses[i]
      if (!previous || !current) throw new Error('missing pose')
      expect(current.presence).toBeLessThanOrEqual(previous.presence)
      expect(current.height).toBeLessThanOrEqual(previous.height)
      expect(current.x).toBeGreaterThan(previous.x)
    }
  })

  it('picks a layout per device class', () => {
    expect(getLayoutMode({ width: 375, height: 812 })).toBe('compact')
    expect(getLayoutMode({ width: 1024, height: 768 })).toBe('medium')
    expect(getLayoutMode({ width: 1440, height: 900 })).toBe('wide')
  })
})

describe('glideRotation', () => {
  it('is front-on at every resting position', () => {
    for (const position of [-3, 0, 1, 2, 7]) {
      expect(Math.abs(glideRotation(position) % (Math.PI * 2))).toBeCloseTo(0)
    }
  })

  it('turns during the glide', () => {
    expect(Math.abs(glideRotation(2.5))).toBeGreaterThan(0.5)
  })
})

describe('glow', () => {
  const metrics = computeCarouselMetrics({ width: 1440, height: 900 })

  it('lights only the active product at rest', () => {
    for (let index = 0; index < 8; index++) {
      const pose = computeProductPose(index, 2, 8, metrics)
      expect(pose.glow).toBe(index === 2 ? 1 : 0)
    }
  })

  it('cross-fades between the outgoing and incoming product', () => {
    const outgoing = computeProductPose(2, 2.5, 8, metrics).glow
    const incoming = computeProductPose(3, 2.5, 8, metrics).glow
    expect(outgoing).toBeCloseTo(0.5)
    expect(incoming).toBeCloseTo(0.5)
    expect(computeProductPose(1, 2.5, 8, metrics).glow).toBe(0)
  })
})

describe('visible neighbours', () => {
  /** Products whose silhouette overlaps the screen at rest. */
  function onScreen(width: number, height: number): number[] {
    const metrics = computeCarouselMetrics({ width, height })
    const shown: number[] = []
    for (let index = 0; index < 8; index++) {
      const pose = computeProductPose(index, 0, 8, metrics)
      const half = (pose.height * 1.2) / 2
      const drawn = Math.abs(pose.distance) < drawnDistance(metrics, 8)
      if (drawn && pose.x + half > 0 && pose.x - half < width) shown.push(index)
    }
    return shown
  }

  it.each([
    [320, 568],
    [375, 812],
    [390, 844],
    [430, 932],
  ] as const)('shows only three products on a phone (%ix%i)', (width, height) => {
    expect(computeCarouselMetrics({ width, height }).neighbours).toBe(1)
    expect(onScreen(width, height).sort()).toEqual([0, 1, 7])
  })

  it('keeps the desktop carousel as it was: three on each side', () => {
    const metrics = computeCarouselMetrics({ width: 1440, height: 900 })
    expect(metrics.neighbours).toBe(3)
    expect(onScreen(1440, 900)).toHaveLength(7)
  })

  it('brings a product in from its side, never from the opposite one', () => {
    const metrics = computeCarouselMetrics({ width: 390, height: 844 })
    // Product 2 waits off-screen on the right and slides in as the carousel moves right.
    let previous = computeProductPose(2, 0, 8, metrics).x
    expect(previous).toBeGreaterThan(390)
    for (let position = 0.05; position <= 1.001; position += 0.05) {
      const x = computeProductPose(2, position, 8, metrics).x
      expect(x).toBeLessThan(previous)
      previous = x
    }
    // …and ends exactly where its neighbour stood, its edge inside the screen.
    const rest = computeProductPose(1, 0, 8, metrics)
    expect(previous).toBeCloseTo(rest.x, 6)
    expect(rest.x - (rest.height * 1.16) / 2).toBeLessThan(390)
  })

  it('prepares the active product first, then its neighbours, then one more each side', () => {
    expect(preloadOrder([0], 1, 8)).toEqual([0, 1, 7, 2, 6])
    // Desktop: everything within three neighbours plus one (the whole ring of 8).
    expect(new Set(preloadOrder([0], 3, 8)).size).toBe(8)
    // While moving, around the target and the current position.
    expect(preloadOrder([3, 2.4], 1, 8).slice(0, 2)).toEqual([3, 2])
    expect(preloadOrder([0], 1, 8)).not.toContain(4)
  })
})
