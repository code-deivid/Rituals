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
import {
  STANDING_TRAVEL_MAX,
  compositionWarnings,
  pointerTravel,
} from '@/experience/compositionAdvice'
import { getComposition } from '@/experience/sceneComposition'

const properties = getComposition('ayurveda', 'properties')
const closing = getComposition('ayurveda', 'closing')
const compositions = [properties, closing].flatMap((entry) => (entry ? [entry] : []))

describe('saved Ayurveda compositions (technical checks)', () => {
  it('exist for both photographic scenes', () => {
    expect(compositions).toHaveLength(2)
  })

  it('keep objects standing on the table still when the cursor moves (real travel)', () => {
    // The real offset is depth × parallax share × cursor: an object at depth 0
    // never moves, whatever its parallax share. The cursor parallax only runs
    // with a mouse (usePointerParallax: hover + fine pointer), so it is checked
    // on the desktop and tablet compositions; on the phone composition the
    // Scene Editor shows it as advice instead.
    for (const composition of compositions) {
      for (const breakpoint of ['desktop', 'tablet'] as const) {
        for (const item of itemsFor(composition, breakpoint)) {
          if (!item.shadow || !item.visible) continue
          expect(
            pointerTravel(item).y,
            `${composition.zone}/${breakpoint}/${item.id}`,
          ).toBeLessThanOrEqual(STANDING_TRAVEL_MAX)
        }
      }
    }
  })

  it('draw no costly blur on phones', () => {
    // A soft focus on a phone element is the user's artistic choice (Ayurveda
    // properties' almond branch, 1.4 px). What makes a CSS blur costly is its
    // radius and the area it covers: every element is its own composited
    // layer (`.decor`, will-change) and the drift only moves and turns it, so
    // the blur is rasterised once, not on every frame. Budget: at most two
    // blurred elements per phone composition, 2 px at most each.
    for (const composition of compositions) {
      const blurred = itemsFor(composition, 'mobile').filter((item) => item.blur > 0)
      expect(blurred.length, composition.zone).toBeLessThanOrEqual(2)
      for (const item of blurred) expect(item.blur, item.id).toBeLessThanOrEqual(2)
    }
  })

  it('keep every layer resolvable and in a stable drawing order', () => {
    for (const composition of compositions) {
      for (const breakpoint of ['desktop', 'tablet', 'mobile'] as const) {
        const items = itemsFor(composition, breakpoint)
        const back = resolveItems(items, 'back')
        const front = resolveItems(items, 'front')
        // Every visible element is drawn exactly once, in its own plane.
        expect(back.length + front.length).toBe(items.filter((item) => item.visible).length)
        for (const plane of [back, front]) {
          const orders = plane.map((item) => item.order)
          expect(orders).toEqual([...orders].sort((a, b) => a - b))
        }
      }
    }
  })
})

describe('composition advice (never blocking)', () => {
  it('lists the art-direction notes of the saved scenes without failing', () => {
    for (const composition of compositions) {
      const notes = compositionWarnings(composition, 'desktop')
      // Informative only: the composition is the art director's decision.
      if (notes.length) {
        console.info(
          `Avisos de composición en ${composition.collection}/${composition.zone}:`,
          notes.map((note) => `${note.id}: ${note.message}`),
        )
      }
      expect(Array.isArray(notes)).toBe(true)
    }
  })

  it('points out an element over the texts, only on the screens measured', () => {
    if (!properties) throw new Error('missing composition')
    const composition = structuredClone(properties)
    const [first] = composition.breakpoints.desktop
    if (!first) throw new Error('empty composition')
    Object.assign(first, { x: 0.7, y: 0.5, visible: true, layer: 'back', shadow: null })
    const notes = compositionWarnings(composition, 'desktop').filter((n) => n.id === first.id)
    expect(notes.map((note) => note.message)).toContain('Sobre textos de la zona.')
    composition.breakpoints.mobile = [first]
    expect(compositionWarnings(composition, 'mobile')).toEqual([])
  })

  it('points out a standing object that would bob with the cursor', () => {
    if (!properties) throw new Error('missing composition')
    const composition = structuredClone(properties)
    const [first] = composition.breakpoints.desktop
    if (!first) throw new Error('empty composition')
    Object.assign(first, {
      x: 0.05,
      y: 0.05,
      visible: true,
      depth: 30,
      parallax: { x: 1, y: 1 },
      shadow: { width: 1, height: 0.2, opacity: 0.5, offsetX: 0 },
      drift: null,
    })
    const notes = compositionWarnings(composition, 'desktop').filter((n) => n.id === first.id)
    expect(notes).toHaveLength(1)
    expect(notes[0]?.message).toMatch(/30\.0 px/)
  })

  it('measures the real travel: depth 0 never moves, whatever its parallax share', () => {
    expect(pointerTravel({ depth: 0, parallax: { x: 1, y: 1.35 } })).toEqual({ x: 0, y: 0 })
    expect(pointerTravel({ depth: 20, parallax: { x: 1, y: 0.2 } }).y).toBeCloseTo(4)
    expect(pointerTravel({ depth: 10, parallax: { x: 0.5, y: 1 } })).toEqual({ x: 5, y: 10 })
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
