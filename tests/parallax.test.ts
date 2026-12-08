import { describe, expect, it } from 'vitest'
import { itemsFor, type DecorItem } from '@/experience/compositionSchema'
import {
  MAX_LAG,
  SLIDE_DEPTH,
  damp,
  decorOffset,
  hashUnit,
  pointerToParallax,
  resolveItems,
} from '@/experience/parallax'
import { getComposition } from '@/experience/sceneComposition'

const properties = getComposition('ayurveda', 'properties')
const closing = getComposition('ayurveda', 'closing')
const compositions = [properties, closing].flatMap((entry) => (entry ? [entry] : []))
const petals = (items: DecorItem[]) => items.filter((item) => item.drift)

describe('Ayurveda compositions', () => {
  it('exist for both photographic scenes', () => {
    expect(compositions).toHaveLength(2)
  })

  it('fill zones 3 and 4 with petals in four planes on desktop', () => {
    for (const composition of compositions) {
      const floating = petals(composition.breakpoints.desktop)
      const plane = (min: number, max: number) =>
        floating.filter((item) => item.depth >= min && item.depth <= max).length
      expect(plane(5, 15)).toBe(6)
      expect(plane(16, 40)).toBe(8)
      expect(plane(41, 80)).toBe(6)
      expect(plane(81, 120)).toBe(3)
      // Some behind the product, some in front of it.
      expect(floating.some((item) => item.layer === 'back')).toBe(true)
      expect(floating.filter((item) => item.layer === 'front').length).toBeGreaterThanOrEqual(5)
    }
  })

  it('gives the nearest petals a bigger size and a light optical blur, only to them', () => {
    for (const composition of compositions) {
      const floating = petals(composition.breakpoints.desktop)
      const far = floating.filter((item) => item.depth <= 15)
      const fore = floating.filter((item) => item.depth > 80)
      expect(Math.min(...fore.map((item) => item.size))).toBeGreaterThan(
        Math.max(...far.map((item) => item.size)),
      )
      for (const item of floating) {
        if (item.depth > 80) expect(item.blur).toBeGreaterThan(1)
        else expect(item.blur).toBe(0)
      }
    }
  })

  it('shows 8–12 petals on phones', () => {
    for (const composition of compositions) {
      const mobile = petals(itemsFor(composition, 'mobile'))
      expect(mobile.length).toBeGreaterThanOrEqual(8)
      expect(mobile.length).toBeLessThanOrEqual(12)
      // No costly blur on phones.
      expect(mobile.every((item) => item.blur === 0)).toBe(true)
    }
  })

  it('keeps the ambient motion slow and small', () => {
    for (const composition of compositions) {
      for (const item of petals(composition.breakpoints.desktop)) {
        const drift = item.drift
        if (!drift) continue
        expect(drift.seconds).toBeGreaterThanOrEqual(10)
        expect(Math.abs(drift.x)).toBeLessThanOrEqual(16)
        expect(Math.abs(drift.y)).toBeLessThanOrEqual(16)
        expect(Math.abs(drift.rotate)).toBeLessThanOrEqual(15)
      }
    }
  })

  it('keeps objects standing on the table almost still vertically', () => {
    for (const composition of compositions) {
      for (const item of composition.breakpoints.desktop) {
        if (item.shadow) {
          expect(item.parallax.y).toBeLessThanOrEqual(0.2)
          expect(item.depth).toBeLessThanOrEqual(20)
        }
      }
    }
  })

  it('keeps the texts and the label clear (desktop)', () => {
    const inside = (item: DecorItem, box: [number, number, number, number]) =>
      item.x > box[0] && item.x < box[1] && item.y > box[2] && item.y < box[3]
    // Measured with Playwright at 1440 × 900, in fractions of the picture.
    for (const item of properties?.breakpoints.desktop ?? []) {
      expect(inside(item, [0.52, 0.86, 0.15, 0.9])).toBe(false)
      if (item.layer === 'front') expect(inside(item, [0.17, 0.34, 0.48, 0.78])).toBe(false)
    }
    for (const item of closing?.breakpoints.desktop ?? []) {
      expect(inside(item, [0.29, 0.71, 0.12, 0.36])).toBe(false)
      if (item.layer === 'front') expect(inside(item, [0.42, 0.58, 0.5, 0.79])).toBe(false)
    }
  })
})

describe('resolveItems', () => {
  const base: DecorItem = {
    id: 'petal',
    name: 'Pétalo',
    asset: {
      src: '/images/scenes/ayurveda/parallax/petalos/petalo-1.webp',
      width: 200,
      height: 174,
    },
    x: 0.4,
    y: 0.2,
    size: 0.02,
    rotate: 0,
    flip: false,
    anchor: { x: 0.5, y: 0.5 },
    depth: 24,
    parallax: { x: 1, y: 1 },
    layer: 'back',
    order: 2,
    opacity: 1,
    blur: 0,
    light: 1,
    shadow: null,
    drift: { x: 10, y: 10, rotate: 10, seconds: 12, phase: 0 },
    visible: true,
    locked: false,
  }

  it('splits layers, hides invisible items and sorts by order', () => {
    const items = [
      base,
      { ...base, id: 'front', layer: 'front' as const },
      { ...base, id: 'first', order: 1 },
      { ...base, id: 'hidden', visible: false },
    ]
    expect(resolveItems(items, 'back').map((item) => item.id)).toEqual(['first', 'petal'])
    expect(resolveItems(items, 'front').map((item) => item.id)).toEqual(['front'])
  })

  it('gives every instance its own lag, stable for its id', () => {
    const [a] = resolveItems([base], 'back')
    const [b] = resolveItems([{ ...base, id: 'petal-2' }], 'back')
    expect(a?.lag).toBe(resolveItems([base], 'back')[0]?.lag)
    expect(a?.lag).not.toBe(b?.lag)
    for (const id of ['a', 'petal-far-1', 'petal-fore-3']) {
      expect(hashUnit(id)).toBeGreaterThanOrEqual(0)
      expect(hashUnit(id)).toBeLessThanOrEqual(1)
    }
    expect(a?.lag).toBeLessThanOrEqual(MAX_LAG)
  })
})

describe('parallax motion', () => {
  const still = { lag: 0, parallax: { x: 1, y: 1 } }

  it('moves each element by its depth, against the cursor', () => {
    expect(decorOffset({ ...still, depth: 30 }, { x: 1, y: 0 }).x).toBe(-30)
    const zero = decorOffset({ ...still, depth: 0 }, { x: 1, y: 1 })
    expect(Math.abs(zero.x) + Math.abs(zero.y)).toBe(0)
    const fore = decorOffset({ ...still, depth: 110 }, { x: 0.5, y: 0 })
    const far = decorOffset({ ...still, depth: 8 }, { x: 0.5, y: 0 })
    expect(Math.abs(fore.x)).toBeGreaterThan(Math.abs(far.x) * 10)
  })

  it('scales each axis by its parallax share (table objects barely move vertically)', () => {
    const resting = decorOffset({ lag: 0, depth: 12, parallax: { x: 1, y: 0.15 } }, { x: 1, y: 1 })
    expect(resting.x).toBe(-12)
    expect(resting.y).toBeCloseTo(-12 * 0.15)
  })

  it('mixes the slow cursor by its lag, so neighbours do not move in lockstep', () => {
    const pointer = { x: 1, y: 0 }
    const slow = { x: 0.2, y: 0 }
    const eager = decorOffset({ ...still, depth: 50 }, pointer, 0, slow)
    const late = decorOffset({ ...still, lag: 0.5, depth: 50 }, pointer, 0, slow)
    expect(eager.x).toBe(-50)
    expect(late.x).toBeCloseTo(-50 * (0.5 + 0.5 * 0.2))
    // Once the cursor rests, both meet at the same place.
    expect(decorOffset({ ...still, lag: 0.5, depth: 50 }, pointer).x).toBe(-50)
  })

  it('adds a little travel by depth while the scene slides, nothing at rest', () => {
    expect(decorOffset({ ...still, depth: 30 }, { x: 0, y: 0 }, 0).y).toBeCloseTo(0)
    const near = decorOffset({ ...still, depth: 30 }, { x: 0, y: 0 }, -0.5).y
    const far = decorOffset({ ...still, depth: 5 }, { x: 0, y: 0 }, -0.5).y
    expect(near).toBeCloseTo(-0.5 * 30 * SLIDE_DEPTH)
    expect(near).toBeLessThan(far)
    expect(far).toBeLessThan(0)
  })

  it('maps the cursor to −1…1 from the screen centre', () => {
    const viewport = { width: 1440, height: 900 }
    expect(pointerToParallax(720, 450, viewport)).toEqual({ x: 0, y: 0 })
    expect(pointerToParallax(1440, 0, viewport)).toEqual({ x: 1, y: -1 })
    expect(pointerToParallax(-50, 2000, viewport)).toEqual({ x: -1, y: 1 })
  })

  it('damps smoothly, independent of the frame rate, and never overshoots', () => {
    const once = damp(0, 1, 0.032)
    const twice = damp(damp(0, 1, 0.016), 1, 0.016)
    expect(once).toBeCloseTo(twice, 9)
    let value = 0
    let previous = 0
    for (let frame = 0; frame < 120; frame++) {
      value = damp(value, 1, 1 / 60)
      expect(value).toBeGreaterThan(previous)
      expect(value).toBeLessThan(1)
      previous = value
    }
    expect(value).toBeGreaterThan(0.95)
    expect(damp(0.4, 0.4, 1 / 60)).toBe(0.4)
  })
})
