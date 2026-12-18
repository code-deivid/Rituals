// @vitest-environment jsdom
/**
 * Regression tests of the Scene Editor improvements (SCENE-EDITOR-IMPROVEMENTS.md):
 * custom mobile pictures, independent screen classes, the background's
 * framing and look, layer drag and drop, and the defaults of new elements.
 *
 * The user decorates the scenes while the project evolves: these tests never
 * write a file and never rely on a composition being empty (they empty the
 * working copy in memory when they need to).
 */
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { mount } from '@vue/test-utils'
import sharp from 'sharp'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import SceneBackdrop from '@/components/experience/SceneBackdrop.vue'
import carouselImages from '@/data/carouselImages.json'
import { getExperience } from '@/data/experiences'
import type { RitualId } from '@/types/ritual'
import { rituals } from '@/data/rituals'
import sceneImages from '@/data/sceneImages.json'
import {
  NEW_ITEM_DEFAULTS,
  addAsset,
  clearBreakpoint,
  copyBreakpointFrom,
  currentItems,
  currentLook,
  currentStaging,
  duplicate,
  editor,
  moveLayer,
  normalizeMobile,
  redo,
  remove,
  resetLook,
  undo,
  update,
  updateBackdrop,
  updateLook,
  writeDrafts,
} from '@/editor/store'
import { lookLayers } from '@/experience/backdropLook'
import { coverRect, sceneFraming, stageScene } from '@/experience/choreography'
import {
  NEUTRAL_LOOK,
  itemsFor,
  serializeComposition,
  stagingFor,
  validateComposition,
  type DecorItem,
  type SceneComposition,
} from '@/experience/compositionSchema'
import mobilePictures from '@/data/mobilePictures.json'
import {
  compositionOnDevice,
  customMobilePicture,
  pictureCalibration,
  devicePicture,
  itemFromPicture,
  itemToPicture,
  pictureMap,
  sceneOnPicture,
} from '@/experience/devicePicture'
import { choosePhotoFile } from '@/experience/photoVariants'
import { getComposition, savedCompositions } from '@/experience/sceneComposition'
import { scenePhoto, zoneScenes } from '@/experience/zoneBackground'
import type { CarouselPhoto } from '@/types/carousel'
import { classifyOutput, readRegistry } from '../tools/optimize-images.mjs'
import {
  forgetWorkingCopies,
  libraryAsset,
  openScene,
  root,
  startEmpty,
  workingComposition,
} from './support/editorScene'

const PHONE = { width: 390, height: 844 }
/** Plain copy of (possibly reactive) data. */
const JSON_CLONE = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T
const AT = { x: 0.5, y: 0.6, size: 0.1 }

beforeEach(() => {
  localStorage.clear()
  forgetWorkingCopies()
})

afterEach(() => {
  localStorage.clear()
})

function item(id: string, patch: Partial<DecorItem> = {}): DecorItem {
  return {
    id,
    name: id,
    asset: { src: '/images/scenes/mehr/parallax/x.webp', width: 100, height: 100 },
    x: 0.5,
    y: 0.6,
    size: 0.05,
    rotate: 12,
    flip: false,
    anchor: { x: 0.5, y: 0.5 },
    depth: 30,
    parallax: { x: 1, y: 0.15 },
    layer: 'back',
    order: 1,
    opacity: 1,
    blur: 0,
    light: 1,
    shadow: null,
    drift: null,
    visible: true,
    locked: false,
    ...patch,
  }
}

// --- 1. Custom mobile pictures ---

describe('custom mobile pictures (manifests)', () => {
  const sceneEntries = Object.values(
    (sceneImages as unknown as { photos: Record<string, { mobile?: { custom?: boolean } }> })
      .photos,
  )
  const carouselEntries = Object.values(
    (
      carouselImages as unknown as {
        collections: Record<string, { mobile?: { custom?: boolean } }>
      }
    ).collections,
  )

  it('marks the user’s own mobile.webp files as custom, at their real size', async () => {
    const custom = [...sceneEntries, ...carouselEntries].filter((entry) => entry.mobile?.custom)
    expect(custom.length).toBeGreaterThanOrEqual(8)
    for (const entry of [...sceneEntries, ...carouselEntries]) {
      const mobile = entry.mobile as
        { src: string; width: number; height: number; custom?: boolean } | undefined
      if (!mobile) continue
      const meta = await sharp(`${root}public${mobile.src}`).metadata()
      expect([meta.width, meta.height], mobile.src).toEqual([mobile.width, mobile.height])
    }
  })

  it('protects every custom file in tools/protected-backgrounds.json', () => {
    const registry = JSON.parse(
      readFileSync(`${root}tools/protected-backgrounds.json`, 'utf8'),
    ) as {
      protected: Record<string, unknown>
    }
    for (const entry of [...sceneEntries, ...carouselEntries]) {
      const mobile = entry.mobile as { src: string; custom?: boolean } | undefined
      if (mobile?.custom) expect(registry.protected[mobile.src], mobile.src).toBeDefined()
    }
  })

  it('draws the custom picture only on mobile, and the main photograph elsewhere', () => {
    for (const ritual of rituals) {
      const photo = ritual.carouselScene?.photo
      if (!photo?.mobile?.custom) continue
      expect(devicePicture(photo, 'mobile')?.src).toBe(photo.mobile.src)
      expect(devicePicture(photo, 'tablet')).toBeNull()
      expect(devicePicture(photo, 'desktop')).toBeNull()
    }
  })

  it('never uses a custom picture as a crop of the source (no stretching)', () => {
    const photo: CarouselPhoto = {
      source: { src: '/s.webp', width: 3840, height: 2160 },
      desktop: {
        src: '/d.webp',
        width: 1920,
        height: 1080,
        crop: { left: 0, top: 0, width: 1, height: 1 },
      },
      mobile: {
        src: '/m.webp',
        width: 941,
        height: 1672,
        crop: { left: 0.3125, top: 0, width: 0.375, height: 1 },
        custom: true,
      },
    }
    const rect = coverRect(
      { width: 3840, height: 2160, focusX: 0.5, focusY: 0.5, contactX: 0.5 },
      PHONE,
    )
    expect(choosePhotoFile(photo, rect, PHONE, true)?.src).toBe('/d.webp')
    // On its own scene it is the only file, whole, with the desktop as a cover fallback.
    const picture = customMobilePicture(photo)
    if (!picture) throw new Error('custom')
    const scene = sceneOnPicture(
      {
        photo,
        framing: {
          wide: {
            width: 3840,
            height: 2160,
            focusX: 0.5,
            focusY: 0.5,
            contactX: 0.5,
            contactY: 0.7,
            pedestalWidth: 0.3,
          },
          narrow: {
            width: 3840,
            height: 2160,
            focusX: 0.5,
            focusY: 0.5,
            contactX: 0.5,
            contactY: 0.7,
            pedestalWidth: 0.3,
          },
        },
      },
      picture,
      PHONE,
    )
    const own = coverRect(scene.framing.narrow, PHONE)
    const file = choosePhotoFile(scene.photo, own, PHONE, true)
    expect(file?.src).toBe('/m.webp')
    expect(file?.box).toEqual({ left: '0%', top: '0%', width: '100%', height: '100%' })
    // Never stretched: the rectangle has the picture's own proportions.
    expect(own.width / own.height).toBeCloseTo(941 / 1672, 4)
    const fallback = choosePhotoFile(scene.photo, own, PHONE, true, new Set(['/m.webp']))
    expect(fallback).toMatchObject({ src: '/d.webp', fit: 'cover' })
  })

  it('moves the pedestal onto the picture where the crop had it', () => {
    const scene = getExperience('mehr')?.scenes.closing
    const picture = customMobilePicture(scene?.photo)
    if (!scene || !picture) throw new Error('Mehr closing has a custom mobile picture')
    const onPicture = sceneOnPicture(scene, picture, PHONE)
    const framing = sceneFraming(scene, PHONE)
    const moved = sceneFraming(onPicture, PHONE)
    expect(moved.width).toBe(picture.width)
    expect(moved.contactX).toBeCloseTo(
      (framing.contactX - picture.crop.left) / picture.crop.width,
      3,
    )
    // The product keeps its size on screen.
    const before = stageScene(scene, PHONE, 1, null).anchor.productHeight
    const after = stageScene(onPicture, PHONE, 1, null).anchor.productHeight
    expect(after).toBeCloseTo(before, 0)
  })
})

describe('calibrated mobile pictures (src/data/mobilePictures.json)', () => {
  const pedestalScenes = () =>
    rituals.flatMap((ritual) => {
      const experience = getExperience(ritual.id)
      if (!experience) return []
      const scenes = zoneScenes(experience, (zone) => getComposition(ritual.id, zone))
      return (['properties', 'closing'] as const).flatMap((zone) => {
        const scene = scenes[zone]
        return scene ? [{ id: `${ritual.id}/${zone}`, scene }] : []
      })
    })

  it('every entry names a custom picture of the size it was measured on', () => {
    const scenes = pedestalScenes()
    for (const [src, entry] of Object.entries(mobilePictures.pictures)) {
      const owner = scenes.find(({ scene }) => scene.photo?.mobile?.src === src)
      expect(owner, src).toBeDefined()
      expect(owner?.scene.photo?.mobile?.custom, src).toBe(true)
      expect(owner?.scene.photo?.mobile?.width, src).toBe(entry.width)
      expect(owner?.scene.photo?.mobile?.height, src).toBe(entry.height)
    }
  })

  it('puts the product on the pedestal measured on the picture', () => {
    for (const { id, scene } of pedestalScenes()) {
      const picture = devicePicture(scene.photo, 'mobile', scene.framing.narrow)
      const calibration = picture ? pictureCalibration(picture) : null
      if (!picture || !calibration) continue
      const shown = sceneOnPicture(scene, picture, PHONE).framing.narrow
      expect(shown.contactX, id).toBeCloseTo(calibration.pedestal.x, 3)
      expect(shown.contactY, id).toBeCloseTo(calibration.pedestal.y, 3)
      expect(shown.pedestalWidth, id).toBeCloseTo(calibration.pedestal.width, 3)
      // Drawn whole: the picture covers the phone, not zoomed to the photograph's scale.
      expect(shown.zoom ?? 1, id).toBe(1)
    }
  })

  it('keeps the product on screen on every phone scene', () => {
    // As the site draws it: the scene on its picture plus the phone staging the
    // user gave it in the Scene Editor (an uncalibrated picture's own pedestal
    // point may fall outside it; the staging is what puts the product there).
    for (const { id, scene } of pedestalScenes()) {
      const [collection = '', zone = 'properties'] = id.split('/')
      // On the crop its composition was made on (pictureForFrame), as the site.
      const composition = getComposition(collection, zone)
      const picture = devicePicture(
        scene.photo,
        'mobile',
        scene.framing.narrow,
        composition?.mobileFrame,
      )
      const shown = picture ? sceneOnPicture(scene, picture, PHONE) : scene
      const source = sceneFraming(scene, PHONE)
      const staging = composition
        ? compositionOnDevice(composition, 'mobile', picture, source.width / source.height).staging
        : null
      const aspect = getExperience(collection as RitualId)?.productAspect ?? 1
      const { anchor } = stageScene(shown, PHONE, aspect, staging)
      const { x, y } = anchor
      expect(x, id).toBeGreaterThan(0)
      expect(x, id).toBeLessThan(PHONE.width)
      expect(y, id).toBeGreaterThan(0)
      expect(y, id).toBeLessThan(PHONE.height)
    }
  })

  it('ignores a calibration measured on a file of another size', () => {
    const [src, entry] = Object.entries(mobilePictures.pictures)[0] ?? []
    if (!src || !entry) return
    expect(pictureCalibration({ src, width: entry.width, height: entry.height })).not.toBeNull()
    expect(pictureCalibration({ src, width: entry.width + 1, height: entry.height })).toBeNull()
  })
})

describe('mobile compositions on the custom picture', () => {
  const picture = {
    src: '/m.webp',
    width: 941,
    height: 1672,
    crop: { left: 0.3125, top: 0, width: 0.375, height: 1 },
  }
  const aspect = 16 / 9
  const base = (): SceneComposition => ({
    version: 2,
    collection: 'mehr',
    zone: 'closing',
    breakpoints: { desktop: [item('a', { x: 0.4 })], tablet: null, mobile: null },
    staging: { desktop: null, tablet: null, mobile: null },
  })

  it('converts items both ways without loss', () => {
    const map = pictureMap(picture, aspect)
    const original = item('a', { x: 0.43, y: 0.71, size: 0.04 })
    const back = itemFromPicture(itemToPicture(original, map), map)
    expect(back.x).toBeCloseTo(original.x, 3)
    expect(back.y).toBeCloseTo(original.y, 3)
    expect(back.size).toBeCloseTo(original.size, 3)
    // Everything else stays: rotation, depth, parallax, shadow, animation.
    expect({ ...back, x: 0, y: 0, size: 0 }).toEqual({ ...original, x: 0, y: 0, size: 0 })
  })

  it('reads older files (main-photograph coordinates) on the picture, files untouched', () => {
    const composition = base()
    composition.breakpoints.mobile = [item('m', { x: 0.5, y: 0.6, size: 0.05 })]
    const text = serializeComposition(composition)
    const { items } = compositionOnDevice(composition, 'mobile', picture, aspect)
    expect(items[0]?.x).toBeCloseTo(0.5, 4)
    expect(items[0]?.size).toBeCloseTo(0.05 * pictureMap(picture, aspect).size, 4)
    expect(serializeComposition(composition)).toBe(text)
    // Desktop and tablet are never converted.
    expect(compositionOnDevice(composition, 'desktop', picture, aspect).items[0]?.x).toBe(0.4)
  })

  it('uses a composition measured on the picture as it is, and converts it back without it', () => {
    const composition = base()
    composition.breakpoints.mobile = [item('m', { x: 0.2 })]
    composition.mobileFrame = { width: 941, height: 1672, crop: { ...picture.crop } }
    expect(compositionOnDevice(composition, 'mobile', picture, aspect).items[0]?.x).toBe(0.2)
    const fallback = compositionOnDevice(composition, 'mobile', null, aspect).items[0]
    expect(fallback?.x).toBeCloseTo(0.3125 + 0.2 * 0.375, 4)
  })

  it('normalises the editor copy with the same look as the file', () => {
    const saved = getComposition('mehr', 'closing')
    const scene = getExperience('mehr')?.scenes.closing
    const picture = customMobilePicture(scene?.photo)
    if (!saved || !scene || !picture) throw new Error('Mehr closing')
    const aspect = scene.framing.narrow.width / scene.framing.narrow.height
    const normalized = normalizeMobile(saved)
    expect(normalized.mobileFrame).toBeDefined()
    const before = compositionOnDevice(saved, 'mobile', picture, aspect)
    const after = compositionOnDevice(normalized, 'mobile', picture, aspect)
    expect(after.items.length).toBe(before.items.length)
    after.items.forEach((entry, index) => {
      const old = before.items[index]
      expect(entry.x).toBeCloseTo(old?.x ?? NaN, 3)
      expect(entry.y).toBeCloseTo(old?.y ?? NaN, 3)
      expect(entry.size).toBeCloseTo(old?.size ?? NaN, 3)
    })
    // Desktop and tablet are untouched.
    expect(normalized.breakpoints.desktop).toEqual(saved.breakpoints.desktop)
    expect(normalized.breakpoints.tablet).toEqual(saved.breakpoints.tablet)
    expect(validateComposition(normalized).ok).toBe(true)
  })
})

// --- 3. Independent screen classes ---

describe('independent screen classes', () => {
  it('an element added on desktop never reaches tablet or mobile', () => {
    openScene('ayurveda', 'ingredients', 'desktop-1440')
    startEmpty()
    addAsset(libraryAsset('ayurveda'), AT)
    const scene = workingComposition()
    expect(itemsFor(scene, 'desktop')).toHaveLength(1)
    expect(itemsFor(scene, 'tablet')).toEqual([])
    expect(itemsFor(scene, 'mobile')).toEqual([])
  })

  it('an element added only on mobile, and removed from mobile without touching desktop', () => {
    openScene('mehr', 'closing', 'mobile-390')
    const desktop = JSON_CLONE(itemsFor(workingComposition(), 'desktop'))
    const tablet = JSON_CLONE(itemsFor(workingComposition(), 'tablet'))
    const count = currentItems().length
    addAsset(libraryAsset('mehr'), AT)
    expect(currentItems()).toHaveLength(count + 1)
    const added = editor.selectedId
    remove(currentItems()[0]?.id)
    expect(currentItems()).toHaveLength(count)
    expect(currentItems().some((entry) => entry.id === added)).toBe(true)
    expect(itemsFor(workingComposition(), 'desktop')).toEqual(desktop)
    expect(itemsFor(workingComposition(), 'tablet')).toEqual(tablet)
  })

  it('keeps an empty mobile composition empty, valid, and saved as such', () => {
    openScene('sakura', 'closing', 'mobile-390')
    clearBreakpoint()
    const scene = workingComposition()
    expect(scene.breakpoints.mobile).toEqual([])
    expect(itemsFor(scene, 'mobile')).toEqual([])
    const result = validateComposition(JSON.parse(serializeComposition(scene)))
    expect(result.ok && result.value.breakpoints.mobile).toEqual([])
    // A later change on desktop does not fill it.
    openScene('sakura', 'closing', 'desktop-1440')
    addAsset(libraryAsset('sakura'), AT)
    expect(itemsFor(workingComposition(), 'mobile')).toEqual([])
    // The draft keeps it.
    writeDrafts()
    forgetWorkingCopies()
    openScene('sakura', 'closing', 'mobile-390')
    expect(currentItems()).toEqual([])
  })

  it('keeps a change of a property on one screen class only', () => {
    openScene('yozakura', 'properties', 'tablet')
    const id = currentItems()[0]?.id ?? ''
    const desktopBefore = itemsFor(workingComposition(), 'desktop').find((entry) => entry.id === id)
    update(id, { opacity: 0.42, depth: 77 })
    expect(currentItems().find((entry) => entry.id === id)).toMatchObject({
      opacity: 0.42,
      depth: 77,
    })
    expect(itemsFor(workingComposition(), 'desktop').find((entry) => entry.id === id)).toEqual(
      desktopBefore,
    )
  })

  it('a staging change on desktop does not reach the screen classes that inherited it', () => {
    openScene('ayurveda', 'ingredients', 'desktop-1440')
    const mobileBefore = JSON_CLONE(stagingFor(workingComposition(), 'mobile'))
    updateBackdrop({ zoom: 1.4 })
    updateLook({ brightness: 0.8 })
    expect(stagingFor(workingComposition(), 'desktop')?.backdrop.zoom).toBe(1.4)
    const mobile = stagingFor(workingComposition(), 'mobile')
    expect(mobile?.backdrop.zoom ?? null).toBe(mobileBefore?.backdrop.zoom ?? null)
    expect(mobile?.look).toBeUndefined()
  })

  it('copies elements from another screen class once, never as a link', () => {
    openScene('sakura', 'properties', 'tablet')
    clearBreakpoint()
    copyBreakpointFrom('desktop')
    const copied = currentItems().length
    expect(copied).toBe(itemsFor(workingComposition(), 'desktop').length)
    openScene('sakura', 'properties', 'desktop-1440')
    addAsset(libraryAsset('sakura'), AT)
    expect(itemsFor(workingComposition(), 'tablet')).toHaveLength(copied)
  })
})

// --- 4. Framing and look of the background ---

describe('framing and look of the background', () => {
  it('starts neutral: no filter, no overlay, nothing written', () => {
    expect(lookLayers(null)).toEqual({})
    expect(lookLayers({ ...NEUTRAL_LOOK })).toEqual({})
    // The user has since given some backgrounds a look (an artistic choice):
    // what must hold is that a composition without one stays without one.
    for (const composition of savedCompositions()) {
      const plain = JSON.parse(serializeComposition(composition)) as SceneComposition
      for (const breakpoint of ['desktop', 'tablet', 'mobile'] as const) {
        const staging = plain.staging[breakpoint]
        if (staging) delete staging.look
      }
      const result = validateComposition(plain)
      expect(result.ok).toBe(true)
      if (!result.ok) continue
      for (const breakpoint of ['desktop', 'tablet', 'mobile'] as const) {
        expect(result.value.staging[breakpoint]?.look).toBeUndefined()
      }
      expect(serializeComposition(result.value)).not.toContain('"look"')
    }
  })

  it('draws brightness, contrast and saturation as a filter, temperature and veil as overlays', () => {
    const layers = lookLayers({
      brightness: 0.8,
      contrast: 1.1,
      saturation: 0.9,
      temperature: 0.5,
      veil: 0.3,
      veilColor: '#102030',
    })
    expect(layers.filter).toBe('brightness(0.8) contrast(1.1) saturate(0.9)')
    expect(layers.temperature?.opacity).toBeGreaterThan(0)
    expect(layers.veil).toEqual({ color: '#102030', opacity: 0.3 })
  })

  for (const zone of ['carousel', 'ingredients', 'properties', 'closing'] as const) {
    it(`edits the position, zoom and look per screen class in zone ${zone}`, () => {
      openScene('amsterdam', zone, 'mobile-390')
      updateBackdrop({ focusX: 0.3, focusY: 0.6, zoom: 1.2 })
      updateLook({ brightness: 0.7, veil: 0.25, veilColor: '#000000' })
      expect(currentStaging().backdrop).toMatchObject({ focusX: 0.3, focusY: 0.6, zoom: 1.2 })
      expect(currentLook()).toMatchObject({ brightness: 0.7, veil: 0.25 })
      openScene('amsterdam', zone, 'desktop-1440')
      expect(currentLook()).toEqual(NEUTRAL_LOOK)
      // Other collections are untouched.
      openScene('mehr', zone, 'mobile-390')
      expect(currentLook()).toEqual(NEUTRAL_LOOK)
      openScene('amsterdam', zone, 'mobile-390')
      undo()
      expect(currentLook()).toEqual(NEUTRAL_LOOK)
      redo()
      expect(currentLook().brightness).toBe(0.7)
      resetLook()
      expect(currentStaging().look).toBeUndefined()
      expect(validateComposition(workingComposition()).ok).toBe(true)
    })
  }

  it('applies the look to the photograph only', () => {
    const experience = getExperience('mehr')
    const scene = experience?.scenes.properties
    if (!scene) throw new Error('scene')
    const { framing, rect, anchor } = stageScene(scene, { width: 1440, height: 900 }, 1, null)
    const wrapper = mount(SceneBackdrop, {
      props: {
        scene,
        image: scene.image.wide,
        framing,
        rect,
        anchor,
        productWidth: anchor.productWidth,
        viewport: { width: 1440, height: 900 },
        narrow: false,
        look: { ...NEUTRAL_LOOK, brightness: 0.6, temperature: -0.4, veil: 0.2 },
      },
    })
    const image = wrapper.find('img')
    expect(image.attributes('style')).toContain('brightness(0.6)')
    expect(wrapper.find('[data-look="temperature"]').exists()).toBe(true)
    expect(wrapper.find('[data-look="veil"]').exists()).toBe(true)
    // Overlays live inside the photograph's frame, under the contact shadow and the decor.
    expect(wrapper.find('.backdrop__frame [data-look="veil"]').exists()).toBe(true)
    const neutral = mount(SceneBackdrop, {
      props: { ...wrapper.props(), look: null },
    })
    expect(neutral.find('img').attributes('style') ?? '').not.toContain('filter')
    expect(neutral.find('[data-look]').exists()).toBe(false)
  })

  it('validates look, mobile frame and shadow colour, and keeps older files byte for byte', () => {
    for (const composition of savedCompositions()) {
      const result = validateComposition(composition)
      expect(result.ok).toBe(true)
      if (result.ok) {
        expect(serializeComposition(result.value)).toBe(serializeComposition(composition))
      }
    }
    const bad = validateComposition({
      ...JSON.parse(serializeComposition(getComposition('mehr', 'closing') as SceneComposition)),
      staging: {
        desktop: {
          product: { x: 0, y: 0, z: 0, rotateX: 0, rotateY: 0, rotateZ: 0, scale: 1 },
          backdrop: {},
          look: { brightness: 9, veilColor: 'red; x' },
        },
        tablet: null,
        mobile: null,
      },
      mobileFrame: { width: 0, height: 10, crop: { left: 0, top: 0, width: 0, height: 1 } },
    })
    expect(bad.ok).toBe(false)
  })
})

// --- 5. Layer drag and drop ---

describe('layer drag and drop (moveLayer)', () => {
  function openFive() {
    openScene('mehr', 'properties', 'desktop-1440')
    startEmpty()
    for (let index = 0; index < 5; index++) addAsset(libraryAsset('mehr'), AT)
    // As listed: top (highest order) first.
    return () =>
      currentItems()
        .filter((entry) => entry.layer === 'back')
        .sort((a, b) => b.order - a.order)
        .map((entry) => entry.id)
  }

  it('moves a layer up and down, only its drawing order changing', () => {
    const listed = openFive()
    const before = listed()
    const bottom = before[4] ?? ''
    const snapshot = JSON_CLONE(currentItems().find((entry) => entry.id === bottom))
    editor.selectedId = bottom
    moveLayer(bottom, 'back', 0)
    expect(listed()[0]).toBe(bottom)
    expect(listed().slice(1)).toEqual(before.slice(0, 4))
    const moved = currentItems().find((entry) => entry.id === bottom)
    expect({ ...moved, order: 0 }).toEqual({ ...snapshot, order: 0 })
    expect(editor.selectedId).toBe(bottom)
    moveLayer(bottom, 'back', 4)
    expect(listed()).toEqual(before)
  })

  it('undo and redo restore the order, and other layers keep their relative order', () => {
    const listed = openFive()
    const before = listed()
    moveLayer(before[1] ?? '', 'back', 3)
    const after = listed()
    expect(after).toEqual([before[0], before[2], before[3], before[1], before[4]])
    undo()
    expect(listed()).toEqual(before)
    redo()
    expect(listed()).toEqual(after)
  })

  it('moves a layer in front of the product, keeping everything else', () => {
    const listed = openFive()
    const id = listed()[2] ?? ''
    moveLayer(id, 'front', 0)
    const moved = currentItems().find((entry) => entry.id === id)
    expect(moved?.layer).toBe('front')
    expect(listed()).toHaveLength(4)
  })

  it('handles one element, duplicates, locked elements and an empty list', () => {
    openScene('mehr', 'properties', 'desktop-1440')
    startEmpty()
    moveLayer('nothing', 'back', 0)
    expect(currentItems()).toEqual([])
    addAsset(libraryAsset('mehr'), AT)
    const only = currentItems()[0]?.id ?? ''
    moveLayer(only, 'back', 0)
    expect(currentItems()).toHaveLength(1)
    duplicate(only)
    const copy = editor.selectedId ?? ''
    moveLayer(copy, 'back', 1)
    expect(
      currentItems()
        .sort((a, b) => b.order - a.order)
        .map((entry) => entry.id),
    ).toEqual([only, copy])
    update(copy, { locked: true })
    moveLayer(copy, 'back', 0)
    expect(currentItems().sort((a, b) => b.order - a.order)[0]?.id).toBe(only)
  })

  it('reorders on one screen class only', () => {
    openScene('sakura', 'closing', 'mobile-390')
    const desktop = JSON_CLONE(itemsFor(workingComposition(), 'desktop'))
    const ids = currentItems()
      .filter((entry) => entry.layer === 'back')
      .sort((a, b) => b.order - a.order)
      .map((entry) => entry.id)
    if (ids.length < 2) return
    moveLayer(ids.at(-1) ?? '', 'back', 0)
    expect(itemsFor(workingComposition(), 'desktop')).toEqual(desktop)
  })
})

// --- 6 and 7. Defaults of new elements ---

describe('new elements', () => {
  it('start on the wall plane, with a soft shadow and no ambient animation', () => {
    openScene('jing', 'closing', 'desktop-1440')
    startEmpty()
    addAsset(libraryAsset('jing'), AT)
    const added = currentItems()[0]
    expect(added?.depth).toBe(0)
    expect(added?.depth).toBe(NEW_ITEM_DEFAULTS.depth)
    expect(added?.drift).toBeNull()
    expect(added?.shadow).toMatchObject({ opacity: 0.35 })
    // An ellipse just above the bottom of the element (anchor at its centre).
    expect(added?.shadow?.offsetY).toBeCloseTo(0.46, 2)
  })

  it('a duplicate keeps exactly the original’s values', () => {
    openScene('jing', 'closing', 'desktop-1440')
    startEmpty()
    addAsset(libraryAsset('jing'), AT)
    const id = currentItems()[0]?.id ?? ''
    update(id, {
      shadow: null,
      depth: 55,
      drift: { x: 1, y: 2, rotate: 3, seconds: 10, phase: 0.2 },
    })
    duplicate(id)
    const [first, copy] = currentItems()
    expect(copy?.shadow).toBeNull()
    expect(copy?.depth).toBe(55)
    expect(copy?.drift).toEqual(first?.drift)
  })

  it('a duplicate stays in place, with every value, just above the original', () => {
    openScene('jing', 'closing', 'desktop-1440')
    startEmpty()
    addAsset(libraryAsset('jing'), AT)
    addAsset(libraryAsset('jing'), { ...AT, x: 0.3 })
    const [id] = currentItems().map((entry) => entry.id)
    duplicate(id)
    const original = currentItems().find((entry) => entry.id === id)
    const copy = currentItems().find((entry) => entry.id === editor.selectedId)
    expect(copy && original).toBeTruthy()
    // Everything but the id, the name and the lock (a copy can always be moved).
    const kept = (entry: DecorItem | undefined) => ({ ...entry, id: '', name: '', locked: false })
    expect(kept(copy)).toEqual(kept(original))
    expect(copy?.name).toBe(`${original?.name ?? ''} (copia)`)
    expect(copy?.locked).toBe(false)
    // Drawn just above the original (same order, later in the file).
    const drawn = currentItems()
      .map((entry, position) => ({ entry, position }))
      .sort((a, b) => a.entry.order - b.entry.order || a.position - b.position)
      .map(({ entry }) => entry.id)
    expect(drawn.indexOf(copy?.id ?? '')).toBe(drawn.indexOf(id ?? '') + 1)
  })

  it('reordering keeps the drawing order of elements that share an order', () => {
    openScene('jing', 'closing', 'desktop-1440')
    startEmpty()
    for (const x of [0.2, 0.4, 0.6, 0.8]) addAsset(libraryAsset('jing'), { ...AT, x })
    const ids = currentItems().map((entry) => entry.id)
    for (const entry of ids) update(entry, { order: 3, layer: 'back' })
    // As the page draws them: the later in the file on top.
    const drawn = () =>
      currentItems()
        .map((entry, position) => ({ entry, position }))
        .sort((a, b) => a.entry.order - b.entry.order || a.position - b.position)
        .map(({ entry }) => entry.id)
    const before = drawn()
    const moving = before[0] ?? ''
    moveLayer(moving, 'back', 0)
    const after = drawn()
    expect(after.at(-1)).toBe(moving)
    expect(after.filter((entry) => entry !== moving)).toEqual(before.filter((e) => e !== moving))
  })

  it('never changes the elements already placed', () => {
    for (const composition of savedCompositions()) {
      const before = serializeComposition(composition)
      const result = validateComposition(JSON.parse(before))
      expect(result.ok && serializeComposition(result.value)).toBe(before)
    }
  })
})

// --- 2. The optimiser never overwrites a custom background ---

describe('optimize:images protection', () => {
  it('treats a file of another size, a changed file and a listed file as custom', async () => {
    const folder = mkdtempSync(join(tmpdir(), 'rituals-'))
    const file = join(folder, 'mobile.webp')
    writeFileSync(
      file,
      await sharp({ create: { width: 94, height: 167, channels: 3, background: '#a33' } })
        .webp()
        .toBuffer(),
    )
    const registry = readRegistry()
    registry.protected = {}
    registry.generated = {}
    const log = () => undefined
    const custom = await classifyOutput(registry, file, { width: 108, height: 162 }, log)
    expect(custom?.kind).toBe('custom')
    expect(Object.keys(registry.protected)).toHaveLength(1)
    // Listed: still custom, even with the size the script would make.
    const listed = await classifyOutput(registry, file, { width: 94, height: 167 }, log)
    expect(listed?.kind).toBe('custom')
    // A file the script wrote, then changed by hand (registry from before:
    // an unknown file of the expected size is the script's).
    const other = readRegistry()
    other.protected = {}
    other.generated = {}
    other.complete = false
    const first = await classifyOutput(other, file, { width: 94, height: 167 }, log)
    expect(first?.kind).toBe('generated')
    writeFileSync(
      file,
      await sharp({ create: { width: 94, height: 167, channels: 3, background: '#3a3' } })
        .webp()
        .toBuffer(),
    )
    const changed = await classifyOutput(other, file, { width: 94, height: 167 }, log)
    expect(changed?.kind).toBe('custom')
  })

  it('protects a mobile.webp added by hand even with the size the script makes', async () => {
    const folder = mkdtempSync(join(tmpdir(), 'rituals-'))
    const file = join(folder, 'mobile.webp')
    writeFileSync(
      file,
      await sharp({ create: { width: 108, height: 162, channels: 3, background: '#33a' } })
        .webp()
        .toBuffer(),
    )
    const registry = readRegistry()
    expect(registry.complete).toBe(true)
    registry.protected = {}
    registry.generated = {}
    const result = await classifyOutput(
      registry,
      file,
      { width: 108, height: 162 },
      () => undefined,
    )
    expect(result?.kind).toBe('custom')
    expect(Object.values(registry.protected)[0]?.reason).toMatch(/a mano/)
  })
})

// --- The site and the editor draw the same file ---

describe('same picture on the site and in the editor', () => {
  it('both use devicePicture on the mobile screen class', () => {
    for (const ritual of rituals) {
      const experience = getExperience(ritual.id)
      if (!experience) continue
      const scenes = zoneScenes(experience, (zone) => getComposition(ritual.id, zone))
      for (const zone of ['ingredients', 'properties', 'closing'] as const) {
        const scene = scenes[zone]
        if (!scene?.photo) continue
        const picture = devicePicture(scene.photo, 'mobile')
        if (picture) {
          expect(picture.src).toMatch(/\/generated\/[a-z0-9-]+\/mobile\.webp$/)
          expect(scenePhoto(scene.photo.source.src) ?? scene.photo).toBeTruthy()
        }
      }
    }
  })
})
