import { describe, expect, it } from 'vitest'
import imagesFile from '@/data/sceneImages.json'
import { ayurvedaExperience } from '@/data/experiences/ayurveda'
import { resolvePoses } from '@/experience/choreography'
import {
  IDENTITY_TRANSFORM,
  defaultStaging,
  isBackgroundPath,
  serializeComposition,
  validateComposition,
  type SceneComposition,
  type ZoneBackground,
} from '@/experience/compositionSchema'
import { choosePhotoFile } from '@/experience/photoVariants'
import { savedCompositions } from '@/experience/sceneComposition'
import {
  backgroundPhotos,
  backgroundScene,
  defaultBackground,
  ownPhoto,
  resolveBackground,
  scenePhoto,
  standsOnPedestal,
  zoneScenes,
} from '@/experience/zoneBackground'
import type { CarouselPhoto } from '@/types/carousel'

const manifest = (
  imagesFile as unknown as {
    photos: Record<
      string,
      CarouselPhoto & {
        source: { missing?: boolean }
        full?: { src: string; width: number; height: number }
      }
    >
  }
).photos
const experience = ayurvedaExperience

function composition(zone: SceneComposition['zone'], background?: unknown): unknown {
  return {
    version: 2,
    collection: 'ayurveda',
    zone,
    breakpoints: { desktop: [], tablet: null, mobile: null },
    staging: { desktop: null, tablet: null, mobile: null },
    ...(background === undefined ? {} : { background }),
  }
}

const look = (src: string | null): ZoneBackground => ({
  ...defaultBackground(experience, src),
  scrim: 0.4,
})

describe('zone background in the composition', () => {
  it('is optional: the saved files read and write exactly as before', () => {
    for (const saved of savedCompositions()) {
      const result = validateComposition(saved)
      expect(result.ok).toBe(true)
      if (!result.ok) continue
      expect('background' in result.value).toBe(saved.background !== undefined)
      if (saved.background === undefined) {
        expect(serializeComposition(result.value)).not.toContain('"background"')
      }
    }
  })

  it('accepts a photograph of the collection, or the black stage', () => {
    for (const src of [
      '/images/scenes/ayurveda/ingredients.webp',
      '/images/scenes/ayurveda/ingredients-night.webp',
      null,
    ]) {
      const result = validateComposition(composition('ingredients', look(src)))
      expect(result.ok).toBe(true)
      if (result.ok) expect(result.value.background?.src).toBe(src)
    }
  })

  it('refuses paths outside the collection, other names and other zones', () => {
    for (const src of [
      '/images/scenes/mehr/ingredients.webp',
      '/images/scenes/ayurveda/scene-wide.webp',
      '/images/scenes/ayurveda/parallax/ingredients.webp',
      '/images/scenes/ayurveda/../ingredients.webp',
      'https://example.com/ingredients.webp',
    ]) {
      expect(validateComposition(composition('ingredients', look(src))).ok).toBe(false)
    }
    // Zones standing on a pedestal take their photograph from the experience data.
    expect(validateComposition(composition('properties', look(null))).ok).toBe(false)
    expect(validateComposition(composition('carousel', look(null))).ok).toBe(false)
    // Out of range and malformed colours.
    expect(validateComposition(composition('ingredients', { ...look(null), scrim: 2 })).ok).toBe(
      false,
    )
    expect(
      validateComposition(
        composition('ingredients', {
          ...look(null),
          palette: { ...look(null).palette, text: 'url(x)' },
        }),
      ).ok,
    ).toBe(false)
  })

  it('keeps only the backgrounds of the collection folder, never a subfolder', () => {
    expect(isBackgroundPath('/images/scenes/ayurveda/ingredients.webp', 'ayurveda')).toBe(true)
    expect(isBackgroundPath('/images/scenes/ayurveda/generated/x.webp', 'ayurveda')).toBe(false)
  })
})

describe('resolving a zone background', () => {
  it('uses the zone’s own photograph automatically, only if the pipeline found it', () => {
    const own = ownPhoto('ayurveda', 'ingredients')
    const resolved = resolveBackground(experience, 'ingredients', null)
    expect(resolved?.src).toBe(own)
    const scene = backgroundScene(experience, 'ingredients', null)
    if (own) {
      expect(scene?.pedestal).toBe(false)
      expect(scene?.photo?.source.src).toBe(own)
    } else {
      // No file: the black stage, and nothing requested.
      expect(scene).toBeNull()
    }
  })

  it('keeps the black stage when asked, or when the file is not in the manifest', () => {
    const black = composition('ingredients', look(null)) as SceneComposition
    expect(backgroundScene(experience, 'ingredients', black)).toBeNull()
    const unknown = composition(
      'ingredients',
      look('/images/scenes/ayurveda/ingredients-does-not-exist.webp'),
    ) as SceneComposition
    expect(backgroundScene(experience, 'ingredients', unknown)).toBeNull()
  })

  it('never replaces a scene with a pedestal', () => {
    const scenes = zoneScenes(experience, () => null)
    expect(scenes.properties).toBe(experience.scenes.properties)
    expect(scenes.closing).toBe(experience.scenes.closing)
    expect(standsOnPedestal(scenes.properties)).toBe(true)
    expect(resolveBackground(experience, 'closing', null)).toBeNull()
  })

  it('lists only the photographs of the collection', () => {
    for (const src of backgroundPhotos('ayurveda')) {
      expect(isBackgroundPath(src, 'ayurveda')).toBe(true)
    }
    expect(backgroundPhotos('no-such-collection')).toEqual([])
  })

  it('never offers the photographs of the pedestal scenes as a background', () => {
    // The manifest also holds yozakura/scene-wide*.webp (their 1920 px variants).
    expect(Object.keys(manifest)).toContain('/images/scenes/yozakura/scene-wide.webp')
    expect(backgroundPhotos('yozakura')).toEqual(['/images/scenes/yozakura/ingredients.webp'])
    expect(scenePhoto('/images/scenes/yozakura/scene-wide.webp')?.desktop?.width).toBe(1920)
  })
})

describe('the product over a background without pedestal', () => {
  const src = Object.keys(manifest).find((key) => key.startsWith('/images/scenes/ayurveda/'))
  const scene = src
    ? backgroundScene(
        experience,
        'ingredients',
        composition('ingredients', {
          ...look(src),
          glow: 0.5,
        }) as SceneComposition,
      )
    : null

  it.runIf(Boolean(scene))('keeps the zone’s own pose, with the editor transform', () => {
    if (!scene) return
    const viewport = { width: 1440, height: 900 }
    const plain = resolvePoses(experience.poses, experience.scenes, viewport, 1.16)
    const withBackground = resolvePoses(
      experience.poses,
      { ...experience.scenes, ingredients: scene },
      viewport,
      1.16,
    )
    expect(withBackground.ingredients.x).toBe(plain.ingredients.x)
    expect(withBackground.ingredients.y).toBe(plain.ingredients.y)
    expect(withBackground.ingredients.size).toBe(plain.ingredients.size)
    expect(withBackground.ingredients.glow).toBeCloseTo(plain.ingredients.glow * 0.5)
    // Other zones are untouched.
    expect(withBackground.properties).toEqual(plain.properties)

    const staging = defaultStaging()
    staging.product = { ...IDENTITY_TRANSFORM, x: 0.05, scale: 1.1 }
    const moved = resolvePoses(
      experience.poses,
      { ...experience.scenes, ingredients: scene },
      viewport,
      1.16,
      { ingredients: staging },
    )
    expect(moved.ingredients.x).toBeCloseTo(plain.ingredients.x + 0.05)
    expect(moved.ingredients.size).toBeCloseTo(plain.ingredients.size * 1.1)
  })
})

describe('photograph variants', () => {
  const photo: CarouselPhoto = {
    source: { src: '/s.webp', width: 3000, height: 2000 },
    desktop: {
      src: '/d.webp',
      width: 1620,
      height: 1080,
      crop: { left: 0, top: 0, width: 1, height: 1 },
    },
    mobile: {
      src: '/m.webp',
      width: 1080,
      height: 1620,
      crop: { left: 0.2778, top: 0, width: 0.4444, height: 1 },
    },
  }

  it('takes the portrait crop on a phone when it covers what is visible', () => {
    // A 390 × 844 screen covered by a 3:2 picture: the visible band is centred.
    const rect = { left: -438, top: 0, width: 1266, height: 844 }
    const file = choosePhotoFile(photo, rect, { width: 390, height: 844 }, true)
    expect(file?.src).toBe('/m.webp')
    expect(file?.box.left).toBe('27.7800%')
  })

  it('falls back to the landscape variant when the crop does not cover it, then to the source', () => {
    // Framed far to the left: the portrait crop does not contain it.
    const rect = { left: 0, top: 0, width: 1266, height: 844 }
    expect(choosePhotoFile(photo, rect, { width: 390, height: 844 }, true)?.src).toBe('/d.webp')
    const failed = new Set(['/d.webp'])
    expect(choosePhotoFile(photo, rect, { width: 390, height: 844 }, true, failed)?.src).toBe(
      '/s.webp',
    )
    failed.add('/s.webp')
    expect(choosePhotoFile(photo, rect, { width: 390, height: 844 }, true, failed)).toBeNull()
  })

  it('describes every generated background as a crop of its source', () => {
    for (const [src, entry] of Object.entries(manifest)) {
      // A PNG master is replaced by its full-size WebP of the same size.
      const source = scenePhoto(src)?.source
      if (entry.full) {
        expect(source?.src).toBe(entry.full.src)
        expect(entry.full.src).toMatch(/\/generated\/[a-z0-9-]+\/full\.webp$/)
        expect([entry.full.width, entry.full.height]).toEqual([
          entry.source.width,
          entry.source.height,
        ])
      } else if (entry.source.missing) {
        // Deleted by the user after its variants were made: never requested.
        expect(source?.src).toBe(entry.desktop?.src)
      } else expect(source?.src).toBe(src)
      for (const variant of [entry.desktop, entry.mobile]) {
        if (!variant) continue
        // The user's own mobile picture is no crop: it only stands in for one.
        if (variant.custom) continue
        expect(variant.crop.left + variant.crop.width).toBeLessThanOrEqual(1.0001)
        expect(variant.crop.top + variant.crop.height).toBeLessThanOrEqual(1.0001)
        expect(variant.width).toBeLessThanOrEqual(entry.source.width * variant.crop.width + 1)
      }
    }
  })
})
