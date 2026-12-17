import { existsSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import imagesFile from '@/data/sceneImages.json'
import { experiences } from '@/data/experiences'
import { rituals } from '@/data/rituals'
import { sceneFraming, stageScene } from '@/experience/choreography'
import {
  BREAKPOINTS,
  PEDESTAL_ZONES,
  isAssetPath,
  serializeComposition,
  validateComposition,
  type SceneComposition,
} from '@/experience/compositionSchema'
import { getComposition, savedCompositions } from '@/experience/sceneComposition'
import { backgroundScene, scenePhoto, zoneScenes } from '@/experience/zoneBackground'
import { DEFAULT_TEXTURE_VARIANT, modelSources } from '@/three/models/modelSources'
import { ZONES } from '@/types/experience'
import type { RitualId } from '@/types/ritual'

/**
 * Integration of the eight collections (COLLECTIONS-INTEGRATION.md): every
 * collection has its experience, its three zone compositions, its own
 * photographs, model and ingredients, and nothing crosses between them.
 */

const IDS = rituals.map((ritual) => ritual.id)
const photos = (imagesFile as { photos: Record<string, unknown> }).photos
const sceneFiles = Object.keys(
  import.meta.glob('../public/images/scenes/*/*.{webp,png}', { query: '?url' }),
).map((path) => path.replace('../public', ''))
/** The compositions the user built by hand before this phase: never regenerated. */
const DECORATED = ['ayurveda', 'sakura', 'yozakura']
/** Collections integrated in this phase: clean scenes, ready for the Scene Editor. */
const NEW = ['amsterdam', 'mehr', 'hammam', 'jing', 'karma']

describe('eight collections', () => {
  it('every collection of the carousel has an experience', () => {
    expect(IDS).toHaveLength(8)
    for (const id of IDS) expect(experiences[id]?.ritualId).toBe(id)
  })

  it('has the 24 interior compositions plus the carousel one, all valid', () => {
    for (const id of IDS) {
      for (const zone of [...ZONES, 'carousel'] as const) {
        const composition = getComposition(id, zone)
        expect(composition, `${id}/${zone}`).not.toBeNull()
        const result = validateComposition(composition)
        expect(result.ok, `${id}/${zone}`).toBe(true)
      }
    }
    const interior = savedCompositions().filter((entry) => entry.zone !== 'carousel')
    expect(interior).toHaveLength(24)
  })

  it('keeps the new scenes valid, decorated or not, with images of their own library only', () => {
    // They started empty; the user decorates them in the Scene Editor.
    for (const id of NEW) {
      for (const zone of ZONES) {
        const composition = getComposition(id, zone) as SceneComposition
        const result = validateComposition(composition)
        expect(result.ok, `${id}/${zone}`).toBe(true)
        for (const breakpoint of BREAKPOINTS) {
          for (const item of composition.breakpoints[breakpoint] ?? []) {
            expect(item.asset.src.startsWith(`/images/scenes/${id}/parallax/`)).toBe(true)
          }
        }
      }
    }
  })

  it('keeps the hand-made compositions decorated', () => {
    for (const id of DECORATED) {
      const decor = ['properties', 'closing'].map(
        (zone) => getComposition(id, zone)?.breakpoints.desktop.length ?? 0,
      )
      for (const count of decor) expect(count).toBeGreaterThan(0)
    }
  })
})

describe.each(IDS)('%s', (id: RitualId) => {
  const experience = experiences[id]
  const ritual = rituals.find((entry) => entry.id === id)
  if (!experience || !ritual) throw new Error(`missing ${id}`)

  it('loads its own GLB (the original file, KTX2 stays off by default)', () => {
    const url = ritual.model.glbUrl ?? ''
    expect(url).toMatch(/^\/models\/[a-z]+-final\.glb$/)
    expect(DEFAULT_TEXTURE_VARIANT).toBe('original')
    expect(modelSources(url, DEFAULT_TEXTURE_VARIANT, true)).toEqual([url])
  })

  it('uses only its own photographs, and they exist', () => {
    for (const zone of PEDESTAL_ZONES) {
      const scene = experience.scenes[zone]
      expect(scene, zone).toBeDefined()
      if (!scene) continue
      const src = scene.image.wide?.src ?? ''
      expect(src.startsWith(`/images/scenes/${id}/`)).toBe(true)
      expect(src).toMatch(zone === 'properties' ? /\/scene-wide-2\./ : /\/scene-wide\./)
      // A master the user deleted once its variants existed (Karma's PNGs) is
      // kept in the manifest as `missing` and never requested: its variant is.
      const entry = photos[src] as { source?: { missing?: boolean } } | undefined
      if (entry?.source?.missing) {
        expect(existsSync(`public${scene.photo?.desktop?.src ?? '-'}`)).toBe(true)
      } else expect(sceneFiles).toContain(src)
      // Larger than the desktop variant: optimised variants in its own folder
      // (Ayurveda's 1672 px photographs are drawn as they are).
      if ((scene.image.wide?.width ?? 0) > 1920) {
        expect(photos[src], src).toBeDefined()
        expect(scene.photo?.desktop?.src.startsWith(`/images/scenes/${id}/generated/`)).toBe(true)
      } else expect(scene.photo).toBeUndefined()
    }
    const background = backgroundScene(experience, 'ingredients', getComposition(id, 'ingredients'))
    if (background?.photo) {
      expect(background.photo.source.src.startsWith(`/images/scenes/${id}/`)).toBe(true)
    }
  })

  it('places the pedestals where the photographs have them (left, then centre)', () => {
    const properties = experience.scenes.properties
    const closing = experience.scenes.closing
    if (!properties || !closing) throw new Error('scenes')
    expect(properties.framing.wide.contactX).toBeLessThan(0.35)
    expect(Math.abs(closing.framing.wide.contactX - 0.5)).toBeLessThan(0.02)
    for (const scene of [properties, closing]) {
      for (const framing of [scene.framing.wide, scene.framing.narrow]) {
        expect(framing.width).toBe(scene.image.wide?.width)
        // The product sits on the top surface: inside the pedestal.
        expect(framing.productScale * framing.pedestalWidth).toBeLessThan(framing.pedestalWidth)
        expect(Math.abs(framing.tilt - framing.surfaceRatio)).toBeLessThan(0.04)
      }
    }
  })

  it('keeps the product on screen and on its pedestal at every test size', () => {
    for (const viewport of [
      { width: 320, height: 568 },
      { width: 390, height: 844 },
      { width: 768, height: 1024 },
      { width: 1024, height: 768 },
      { width: 1440, height: 900 },
      { width: 1920, height: 1080 },
    ]) {
      for (const zone of PEDESTAL_ZONES) {
        const scene = experience.scenes[zone]
        if (!scene) continue
        const { rect, anchor } = stageScene(scene, viewport, experience.productAspect, null)
        expect(anchor.x - anchor.productWidth / 2, `${zone} ${viewport.width}`).toBeGreaterThan(-1)
        expect(anchor.x + anchor.productWidth / 2).toBeLessThan(viewport.width + 1)
        expect(anchor.y).toBeLessThan(viewport.height)
        expect(anchor.y - anchor.productHeight).toBeGreaterThan(0)
        // The pedestal's centre is inside the visible part of the picture.
        const framing = sceneFraming(scene, viewport)
        const pedestalX = rect.left + framing.contactX * rect.width
        expect(pedestalX).toBeGreaterThan(0)
        expect(pedestalX).toBeLessThan(viewport.width)
      }
    }
  })

  it('has ingredients matching the collection, with text from its official page', () => {
    expect(experience.ingredients).toHaveLength(2)
    const names = experience.ingredients.map((ingredient) => ingredient.name.toLowerCase())
    // The heading names both (in short: «Rosa de la India y almendra dulce»).
    for (const name of names) {
      const word = name.split(' ').at(-1) ?? name
      expect(experience.ingredientsIntro.title.toLowerCase()).toContain(word)
    }
    for (const source of experience.sources) expect(source).toMatch(/^https:\/\/www\.rituals\.com/)
    expect(experience.sources.some((source) => source.includes(`/collection/${id}`))).toBe(true)
    expect(experience.sources).toContain(ritual.product.url)
  })

  it('writes its ingredient zone with text colours chosen for its photograph', () => {
    const scenes = zoneScenes(experience, (zone) => getComposition(id, zone))
    expect(scenes.ingredients?.palette.text).toMatch(/^#|^rgb/)
  })
})

describe('independent compositions', () => {
  it('a change in one collection never reaches another', () => {
    const hammam = structuredClone(getComposition('hammam', 'properties')) as SceneComposition
    const before = serializeComposition(getComposition('karma', 'properties') as SceneComposition)
    const hammamBefore = serializeComposition(
      getComposition('hammam', 'properties') as SceneComposition,
    )
    hammam.breakpoints.desktop.push({
      id: 'probe',
      name: 'Probe',
      asset: { src: '/images/scenes/hammam/parallax/vapor-1.webp', width: 10, height: 10 },
      x: 0.5,
      y: 0.5,
      size: 0.1,
      rotate: 0,
      flip: false,
      anchor: { x: 0.5, y: 0.5 },
      layer: 'back',
      depth: 0,
      parallax: { x: 1, y: 1 },
      order: 0,
      opacity: 1,
      blur: 0,
      light: 1,
      shadow: null,
      drift: null,
      visible: true,
      locked: false,
    } as unknown as SceneComposition['breakpoints']['desktop'][number])
    expect(serializeComposition(getComposition('karma', 'properties') as SceneComposition)).toBe(
      before,
    )
    // The saved file is untouched by a change to a copy (the user decorates it).
    expect(serializeComposition(getComposition('hammam', 'properties') as SceneComposition)).toBe(
      hammamBefore,
    )
  })

  it('refuses another collection’s decor', () => {
    expect(isAssetPath('/images/scenes/karma/parallax/hoja-te-01.webp', 'karma')).toBe(true)
    expect(isAssetPath('/images/scenes/karma/parallax/hoja-te-01.webp', 'jing')).toBe(false)
    const jing = getComposition('jing', 'closing') as SceneComposition
    const crossed = {
      ...jing,
      breakpoints: {
        ...jing.breakpoints,
        desktop: [
          {
            id: 'x',
            name: 'x',
            asset: { src: '/images/scenes/karma/parallax/hoja-te-01.webp', width: 1, height: 1 },
          },
        ],
      },
    }
    expect(validateComposition(crossed).ok).toBe(false)
  })
})

describe('scene light from the Scene Editor', () => {
  const experience = experiences.mehr
  if (!experience) throw new Error('mehr')
  const light = {
    exposure: 0.7,
    key: 1.2,
    keyTint: '#ffeedd',
    rim: 0.8,
    rimTint: '#ddeeff',
    accentIntensity: 0.05,
  }

  it('is accepted on pedestal zones only, and only written when set', () => {
    const base = getComposition('mehr', 'properties') as SceneComposition
    const withLight = validateComposition({ ...base, lighting: light })
    expect(withLight.ok && withLight.value.lighting).toEqual(light)
    const ingredients = getComposition('mehr', 'ingredients') as SceneComposition
    expect(validateComposition({ ...ingredients, lighting: light }).ok).toBe(false)
    expect(validateComposition({ ...base, lighting: { ...light, exposure: 9 } }).ok).toBe(false)
    expect(serializeComposition(base)).not.toContain('"lighting": {\n    "exposure"')
  })

  it('overrides the data’s light of that zone only', () => {
    const scenes = zoneScenes(experience, (zone) =>
      zone === 'closing'
        ? { ...(getComposition('mehr', 'closing') as SceneComposition), lighting: light }
        : getComposition('mehr', zone),
    )
    expect(scenes.closing?.lighting).toEqual(light)
    expect(scenes.properties?.lighting).toEqual(experience.scenes.properties?.lighting)
    // The data itself is untouched.
    expect(experience.scenes.closing?.lighting).not.toEqual(light)
  })
})

describe('on-demand loading', () => {
  it('a PNG master is never what the page draws', () => {
    for (const src of Object.keys(photos)) {
      const photo = scenePhoto(src)
      expect(photo?.source.src.endsWith('.png'), src).toBe(false)
    }
  })

  it('photographs are only referenced as data, never imported into the bundle', () => {
    for (const experience of Object.values(experiences)) {
      for (const scene of Object.values(experience.scenes)) {
        expect(scene.image.wide?.src).toMatch(/^\/images\//)
      }
    }
  })
})
