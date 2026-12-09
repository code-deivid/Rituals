import { describe, expect, it } from 'vitest'
import {
  COMPOSITION_VERSION,
  IDENTITY_TRANSFORM,
  compositionFile,
  defaultStaging,
  inheritedFrom,
  stagingFor,
  stagingInheritedFrom,
  isAssetPath,
  itemsFor,
  serializeComposition,
  validateComposition,
  type SceneComposition,
} from '@/experience/compositionSchema'
import { breakpointOf, savedCompositions } from '@/experience/sceneComposition'

const files = import.meta.glob<string>('../src/data/scenes/*/*.json', {
  eager: true,
  query: '?raw',
  import: 'default',
})

/** The saved composition with the most decor (carousel files have none). */
function sample(): SceneComposition {
  const richest = [...savedCompositions()].sort(
    (a, b) => b.breakpoints.desktop.length - a.breakpoints.desktop.length,
  )[0]
  if (!richest) throw new Error('no saved composition')
  return structuredClone(richest)
}

describe('saved compositions', () => {
  it('are valid, match their file name and are written as the editor writes them', () => {
    const entries = Object.entries(files)
    expect(entries.length).toBeGreaterThanOrEqual(2)
    for (const [path, text] of entries) {
      const result = validateComposition(JSON.parse(text))
      if (!result.ok) throw new Error(`${path}: ${result.errors.join('; ')}`)
      const { collection, zone } = result.value
      expect(path.endsWith(`/scenes/${collection}/${zone}.json`)).toBe(true)
      // Saving an unchanged file from the editor changes nothing.
      expect(serializeComposition(result.value)).toBe(text.replace(/\r\n/g, '\n'))
    }
  })

  it('only point to images that exist in the collection folder', () => {
    const images = Object.keys(
      import.meta.glob('../public/images/scenes/*/parallax/**/*.webp'),
    ).map((path) => path.replace('../public', ''))
    for (const composition of savedCompositions()) {
      const { desktop, tablet, mobile } = composition.breakpoints
      for (const item of [...desktop, ...(tablet ?? []), ...(mobile ?? [])]) {
        expect(images).toContain(item.asset.src)
      }
    }
  })
})

describe('validateComposition', () => {
  it('accepts a valid composition and drops unknown fields', () => {
    const input = sample() as SceneComposition & { extra?: string }
    input.extra = 'x'
    const first = input.breakpoints.desktop[0] as unknown as Record<string, unknown>
    first.onclick = 'alert(1)'
    const result = validateComposition(input)
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect('extra' in result.value).toBe(false)
    expect('onclick' in (result.value.breakpoints.desktop[0] ?? {})).toBe(false)
  })

  it('rejects images outside the collection folder, path tricks and other formats', () => {
    for (const src of [
      '/images/scenes/ayurveda/parallax/../../../../secret.webp',
      '/images/scenes/mehr/parallax/09-rama-almendro.webp',
      'https://example.com/petal.webp',
      '/images/scenes/ayurveda/parallax/petal.svg',
    ]) {
      const input = sample()
      const item = input.breakpoints.desktop[0]
      if (item) item.asset.src = src
      expect(validateComposition(input).ok).toBe(false)
    }
    expect(isAssetPath('/images/scenes/ayurveda/parallax/petalos/petalo-1.webp', 'ayurveda')).toBe(
      true,
    )
  })

  it('reports out-of-range values, duplicated ids and wrong types', () => {
    const input = sample()
    const [a, b] = input.breakpoints.desktop
    if (!a || !b) throw new Error('sample too small')
    a.depth = 999
    a.opacity = 2
    b.id = a.id
    ;(b as unknown as Record<string, unknown>).visible = 'yes'
    const result = validateComposition(input)
    expect(result.ok).toBe(false)
    if (result.ok) return
    const text = result.errors.join('\n')
    expect(text).toMatch(/depth: fuera de rango/)
    expect(text).toMatch(/opacity: fuera de rango/)
    expect(text).toMatch(/está repetido/)
    expect(text).toMatch(/visible: debe ser true o false/)
  })

  it('rejects anything that is not a composition', () => {
    for (const input of [null, [], 'text', 42, { version: 1 }]) {
      expect(validateComposition(input).ok).toBe(false)
    }
  })
})

describe('compositionFile', () => {
  it('only names <collection>/<zone>.json, never a path from the browser', () => {
    expect(compositionFile('ayurveda', 'closing')).toBe('ayurveda/closing.json')
    for (const [collection, zone] of [
      ['../ayurveda', 'closing'],
      ['ayurveda', '../../vite.config'],
      ['ayurveda/x', 'closing'],
      ['Ayurveda', 'closing'],
      ['ayurveda', 'hero'],
      [{}, 'closing'],
      ['', 'closing'],
    ]) {
      expect(compositionFile(collection, zone)).toBeNull()
    }
  })
})

describe('breakpoints', () => {
  it('classifies screens as desktop, tablet or mobile', () => {
    expect(breakpointOf({ width: 1440, height: 900 })).toBe('desktop')
    expect(breakpointOf({ width: 1024, height: 768 })).toBe('desktop')
    expect(breakpointOf({ width: 768, height: 1024 })).toBe('tablet')
    expect(breakpointOf({ width: 900, height: 700 })).toBe('tablet')
    expect(breakpointOf({ width: 390, height: 844 })).toBe('mobile')
  })

  it('inherits mobile → tablet → desktop when a list is null', () => {
    const input = sample()
    input.breakpoints.tablet = null
    input.breakpoints.mobile = null
    expect(itemsFor(input, 'mobile')).toBe(input.breakpoints.desktop)
    expect(inheritedFrom(input, 'mobile')).toBe('desktop')
    input.breakpoints.tablet = []
    expect(itemsFor(input, 'mobile')).toBe(input.breakpoints.tablet)
    expect(inheritedFrom(input, 'mobile')).toBe('tablet')
    expect(inheritedFrom(input, 'desktop')).toBeNull()
  })
})

describe('staging (version 2)', () => {
  it('migrates a version 1 file: same decor, no staging', () => {
    const input = sample() as unknown as Record<string, unknown>
    input.version = 1
    delete input.staging
    const result = validateComposition(input)
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.value.version).toBe(COMPOSITION_VERSION)
    expect(result.value.breakpoints).toEqual(sample().breakpoints)
    expect(result.value.staging).toEqual({ desktop: null, tablet: null, mobile: null })
  })

  it('keeps a product transform and a framing per screen class, with inheritance', () => {
    const input = sample()
    const desktop = defaultStaging()
    desktop.product = { ...IDENTITY_TRANSFORM, x: 0.02, y: -0.05, rotateY: 30, scale: 1.2 }
    desktop.backdrop.zoom = 1.1
    input.staging = { desktop, tablet: null, mobile: null }
    const result = validateComposition(input)
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(stagingFor(result.value, 'mobile')).toEqual(desktop)
    expect(stagingInheritedFrom(result.value, 'mobile')).toBe('desktop')
    expect(stagingInheritedFrom(result.value, 'desktop')).toBeNull()
    // Saved and read again: identical.
    const again = validateComposition(JSON.parse(serializeComposition(result.value)))
    expect(again.ok && again.value.staging).toEqual(result.value.staging)
  })

  it('rejects non-uniform or out-of-range transforms', () => {
    const input = sample()
    const staging = defaultStaging()
    staging.product.scale = 9
    staging.product.rotateX = 400
    ;(staging.product as unknown as Record<string, unknown>).scaleX = 2
    input.staging = { desktop: staging, tablet: null, mobile: null }
    const result = validateComposition(input)
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.errors.join(' | ')).toMatch(/scale: fuera de rango/)
    expect(result.errors.join(' | ')).toMatch(/rotateX: fuera de rango/)
  })

  it('names carousel files like the zones', () => {
    expect(compositionFile('yozakura', 'carousel')).toBe('yozakura/carousel.json')
  })
})

describe('collections never cross', () => {
  it('reads every Sakura and Yozakura scene, and refuses one collection’s images in another', () => {
    const own = savedCompositions().filter((entry) =>
      ['sakura', 'yozakura'].includes(entry.collection),
    )
    expect(own.map((entry) => `${entry.collection}/${entry.zone}`).sort()).toEqual([
      'sakura/carousel',
      'sakura/closing',
      'sakura/ingredients',
      'sakura/properties',
      'yozakura/carousel',
      'yozakura/closing',
      'yozakura/ingredients',
      'yozakura/properties',
    ])
    for (const entry of own) expect(validateComposition(entry).ok).toBe(true)
    const sakura = own.find((entry) => entry.collection === 'sakura' && entry.zone === 'closing')
    const crossed = validateComposition({ ...sakura, collection: 'yozakura' })
    expect(crossed.ok).toBe(false)
  })
})
