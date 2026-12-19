// @vitest-environment jsdom
import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { nextTick, ref } from 'vue'
import sizes from '@/data/imageSizes.json'
import sceneImages from '@/data/sceneImages.json'
import { measured, previewOf, sizeSrc, sizesOf, srcsetOf } from '@/experience/imageSizes'
import { choosePhotoFile, PHONE_BACKGROUND_MAX_WIDTH } from '@/experience/photoVariants'
import { createZoneLoading } from '@/experience/zoneLoading'
import {
  customMobilePicture,
  pictureCalibration,
  pictureForFrame,
  sceneOnPicture,
} from '@/experience/devicePicture'
import { coverRect } from '@/experience/choreography'
import { hammamExperience } from '@/data/experiences/hammam'
import type { CarouselPhoto } from '@/types/carousel'

const ROOT = path.resolve(__dirname, '..')
const files = Object.fromEntries(
  Object.entries((sizes as { files: Record<string, number[]> }).files).map(([src, entry]) => [
    src,
    { width: entry[0] ?? 0, height: entry[1] ?? 0, sizes: entry.slice(2) },
  ]),
)

/** A `schedule` run by hand. */
function manualSchedule() {
  const tasks: (() => void)[] = []
  return {
    schedule: (task: () => void) => {
      tasks.push(task)
      return () => {
        const i = tasks.indexOf(task)
        if (i >= 0) tasks.splice(i, 1)
      }
    },
    run: () => {
      const list = tasks.splice(0)
      for (const task of list) task()
    },
    tasks,
  }
}

describe('image size copies (Phase 4.5)', () => {
  it('are up to date with their originals and never replace them', () => {
    // Throws (exit 1) when an original changed after its copies were made.
    execFileSync(process.execPath, [path.join(ROOT, 'tools/image-sizes.mjs'), '--check'], {
      cwd: ROOT,
      stdio: 'pipe',
    })
    for (const [src, entry] of Object.entries(files)) {
      expect(existsSync(path.join(ROOT, 'public', src))).toBe(true)
      for (const width of entry.sizes) {
        const copy = sizeSrc(src, width)
        expect(copy.startsWith('/images/sizes/')).toBe(true)
        expect(width).toBeLessThan(entry.width)
        expect(existsSync(path.join(ROOT, 'public', copy))).toBe(true)
      }
    }
  })

  it('keep the original as the largest srcset candidate', () => {
    const src = '/images/scenes/hammam/generated/scene-wide-2/mobile.webp'
    const entry = files[src]
    if (!entry) return
    const srcset = srcsetOf([{ src, width: entry.width, height: entry.height }])
    expect(srcset?.split(', ').at(-1)).toBe(`${src} ${String(entry.width)}w`)
    expect(srcset?.split(', ')).toHaveLength(entry.sizes.length + 1)
  })

  it('are ignored for a picture whose size no longer matches (replaced, not regenerated)', () => {
    const [src, entry] = Object.entries(files)[0] ?? []
    if (!src || !entry) return
    expect(sizesOf({ src, width: entry.width + 1, height: entry.height })).toEqual([])
    expect(srcsetOf([{ src, width: entry.width + 1, height: entry.height }])).toBeUndefined()
    expect(measured(src)).toEqual({ src, width: entry.width, height: entry.height })
  })

  it('leave out a copy that failed', () => {
    const src = '/images/scenes/hammam/generated/scene-wide-2/mobile.webp'
    const entry = files[src]
    const first = entry?.sizes[0]
    if (!entry || first === undefined) return
    const copy = sizeSrc(src, first)
    const srcset = srcsetOf([{ src, width: entry.width, height: entry.height }], new Set([copy]))
    expect(srcset ?? '').not.toContain(copy)
  })

  it('copies keep the shape of their original (never cropped or stretched)', async () => {
    const { default: sharp } = await import('sharp')
    for (const src of [
      '/images/scenes/hammam/generated/scene-wide-2/mobile.webp',
      '/images/scenes/jing/parallax/bambu-abundante.webp',
    ]) {
      const entry = files[src]
      if (!entry) continue
      for (const width of entry.sizes) {
        const meta = await sharp(path.join(ROOT, 'public', sizeSrc(src, width))).metadata()
        expect(meta.width).toBe(width)
        expect(Math.abs(meta.height / width - entry.height / entry.width)).toBeLessThan(1.5 / width)
      }
    }
  })

  it('a custom mobile picture keeps its own file (and only portrait copies) on phones', () => {
    const scene = hammamExperience.scenes.properties
    if (!scene?.photo) return
    const phone = { width: 390, height: 844 }
    const picture = customMobilePicture(scene.photo, scene.framing.narrow)
    if (!picture) return
    const shown = sceneOnPicture(scene, picture, phone)
    const file = choosePhotoFile(
      shown.photo as CarouselPhoto,
      coverRect(shown.framing.narrow, phone),
      phone,
      true,
    )
    expect(file?.src).toBe(picture.src)
    // Every candidate is the picture or one of its copies: never the landscape photograph.
    for (const candidate of file?.srcset?.split(', ') ?? []) {
      const [url] = candidate.split(' ')
      expect(url === picture.src || url?.includes('/mobile-')).toBe(true)
    }
  })

  it('the image manifests are untouched by the copies (same files, same sizes)', () => {
    const photos = (sceneImages as { photos: Record<string, { mobile?: { src: string } }> }).photos
    for (const photo of Object.values(photos)) {
      if (photo.mobile) expect(photo.mobile.src.startsWith('/images/sizes/')).toBe(false)
    }
    const registry = readFileSync(path.join(ROOT, 'tools/protected-backgrounds.json'), 'utf8')
    expect(registry).not.toContain('/images/sizes/')
  })
})

describe('createZoneLoading (Phase 4.5)', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  function setup(expected: Record<number, string[]>) {
    const manual = manualSchedule()
    const parts = ref(expected)
    const loading = createZoneLoading({
      count: 3,
      expected: (zone) => parts.value[zone] ?? [],
      schedule: manual.schedule,
      timeout: 1500,
    })
    return { loading, manual, parts }
  }

  it('loads zone 0 alone, then each zone once the previous one is decoded, at a quiet moment', () => {
    const { loading, manual } = setup({
      0: ['photo', 'portrait:0'],
      1: ['photo', 'back'],
      2: ['photo'],
    })
    expect(loading.allowed.value).toBe(1)
    loading.report(0, 'photo')
    expect(manual.tasks).toHaveLength(0)
    loading.report(0, 'portrait:0')
    // Not at once: when the page is idle.
    expect(loading.allowed.value).toBe(1)
    manual.run()
    expect(loading.allowed.value).toBe(2)
    loading.report(1, 'photo')
    manual.run()
    expect(loading.allowed.value).toBe(2)
    loading.report(1, 'back')
    manual.run()
    expect(loading.allowed.value).toBe(3)
  })

  it('a move to a zone that is not ready asks for it and waits for it (bounded)', async () => {
    vi.useFakeTimers()
    const { loading } = setup({ 0: ['photo'], 1: ['photo'], 2: ['photo'] })
    loading.report(0, 'photo')
    const wait = loading.prepare(2, 0)
    expect(wait).not.toBeNull()
    // Every zone on the way may load now.
    expect(loading.allowed.value).toBe(3)
    let done = false
    void wait?.then(() => (done = true))
    loading.report(1, 'photo')
    await Promise.resolve()
    expect(done).toBe(false)
    loading.report(2, 'photo')
    await Promise.resolve()
    expect(done).toBe(true)
    expect(loading.prepare(2, 0)).toBeNull()

    // A file that never arrives does not block the visitor for long.
    const other = setup({ 0: [], 1: ['photo'], 2: [] }).loading
    const late = other.prepare(1, 0)
    let resolved = false
    void late?.then(() => (resolved = true))
    vi.advanceTimersByTime(1499)
    await Promise.resolve()
    expect(resolved).toBe(false)
    vi.advanceTimersByTime(2)
    await Promise.resolve()
    expect(resolved).toBe(true)
  })

  it('the Scene Editor gets everything at once', () => {
    const loading = createZoneLoading({
      count: 3,
      expected: () => [],
      schedule: manualSchedule().schedule,
      all: true,
    })
    expect(loading.allowed.value).toBe(3)
    expect(loading.prepare(2, 0)).toBeNull()
  })

  it('stops scheduling once disposed', async () => {
    const { loading, manual } = setup({ 0: ['photo'], 1: [], 2: [] })
    loading.report(0, 'photo')
    loading.dispose()
    manual.run()
    await nextTick()
    expect(loading.allowed.value).toBe(1)
  })
})

describe('Phase 4.5.1: phone cap, previews and moves that cannot wait', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  const widths = (srcset: string | undefined) =>
    (srcset ?? '').split(', ').map((candidate) => Number(candidate.split(' ')[1]?.replace('w', '')))

  it('a phone never downloads more than 1440 px of a portrait background, even at 3×', () => {
    const scene = hammamExperience.scenes.properties
    if (!scene?.photo) return
    for (const phone of [
      { width: 390, height: 844 },
      { width: 430, height: 932 },
    ]) {
      const picture = customMobilePicture(scene.photo, scene.framing.narrow)
      if (!picture) return
      const shown = sceneOnPicture(scene, picture, phone)
      const file = choosePhotoFile(
        shown.photo as CarouselPhoto,
        coverRect(shown.framing.narrow, phone),
        phone,
        true,
      )
      const offered = widths(file?.srcset)
      expect(Math.max(...offered)).toBe(PHONE_BACKGROUND_MAX_WIDTH)
      expect(offered).toContain(1080)
      expect(file?.srcset ?? '').not.toContain(`${picture.src} `)
    }
  })

  it('desktop keeps its large candidates (no cap)', () => {
    const scene = hammamExperience.scenes.properties
    if (!scene?.photo?.desktop) return
    const desk = { width: 1440, height: 900 }
    const file = choosePhotoFile(
      scene.photo,
      { left: 0, top: 0, width: 1600, height: 900 },
      desk,
      false,
    )
    expect(Math.max(...widths(file?.srcset))).toBe(scene.photo.desktop.width)
  })

  it('the cap keeps a srcset even when one copy is left, so the original is not fetched', () => {
    const src = '/images/scenes/hammam/generated/scene-wide-2/mobile.webp'
    const entry = files[src]
    if (!entry) return
    const original = { src, width: entry.width, height: entry.height }
    const srcset = srcsetOf([original], new Set([sizeSrc(src, 1080)]), 1440)
    expect(srcset).toBe(`${sizeSrc(src, 1440)} 1440w`)
  })

  it('large scene backgrounds have a light preview', () => {
    const src = '/images/scenes/hammam/generated/scene-wide-2/mobile.webp'
    const entry = files[src]
    if (!entry) return
    const preview = previewOf({ src, width: entry.width, height: entry.height })
    expect(preview).toMatch(/-preview\.webp$/)
    expect(existsSync(path.join(ROOT, 'public', preview ?? ''))).toBe(true)
    expect(previewOf({ src, width: entry.width + 1, height: entry.height })).toBeNull()
  })

  it('a late zone: waits for its real pictures, then (after the grace) for its preview only', async () => {
    vi.useFakeTimers()
    const manual = manualSchedule()
    const loading = createZoneLoading({
      count: 3,
      expected: (zone) => (zone === 0 ? [] : ['photo']),
      schedule: manual.schedule,
      grace: 600,
      timeout: 2000,
    })
    let done = false
    void loading.prepare(1, 0)?.then(() => (done = true))
    loading.report(1, 'preview')
    await Promise.resolve()
    // The preview is there, but the real picture may still arrive within the grace.
    expect(done).toBe(false)
    vi.advanceTimersByTime(599)
    await Promise.resolve()
    expect(done).toBe(false)
    vi.advanceTimersByTime(2)
    await Promise.resolve()
    expect(done).toBe(true)

    // Without a preview either, the move waits until the timeout at most.
    let late = false
    void loading.prepare(2, 1)?.then(() => (late = true))
    vi.advanceTimersByTime(1999)
    await Promise.resolve()
    expect(late).toBe(false)
    vi.advanceTimersByTime(2)
    await Promise.resolve()
    expect(late).toBe(true)
  })
})

describe('Phase 4.5.1: a composition keeps the crop it was made on', () => {
  const picture = {
    src: '/images/x/mobile.webp',
    width: 2160,
    height: 3840,
    crop: { left: 0.1, top: -0.5, width: 0.6, height: 2 },
  }
  const centred = { left: 0.3125, top: 0, width: 0.375, height: 1 }

  it('uses the frame crop for a picture of the same shape (any resolution)', () => {
    const frame = { width: 941, height: 1672, crop: centred }
    expect(pictureForFrame(picture, frame)?.crop).toEqual(centred)
    expect(pictureForFrame(picture, { ...frame, width: 2160, height: 3840 })?.crop).toEqual(centred)
  })

  it('keeps its own crop without a frame, or for a picture of another shape', () => {
    expect(pictureForFrame(picture, null)?.crop).toEqual(picture.crop)
    expect(pictureForFrame(picture, { width: 1080, height: 1080, crop: centred })?.crop).toEqual(
      picture.crop,
    )
    expect(pictureForFrame(null, { width: 941, height: 1672, crop: centred })).toBeNull()
  })

  it('the three updated calibrations match their pictures again', () => {
    for (const id of ['amsterdam', 'karma', 'mehr']) {
      const src = `/images/scenes/${id}/generated/scene-wide-2/mobile.webp`
      const entry = files[src]
      if (!entry) continue
      const calibration = pictureCalibration({ src, width: entry.width, height: entry.height })
      expect(calibration, id).not.toBeNull()
    }
  })
})

describe('Phase 4.5.1: decor copies only for placed cut-outs', () => {
  const placed = new Set<string>()
  const scenesFolder = path.join(ROOT, 'src/data/scenes')
  for (const collection of readdirSync(scenesFolder)) {
    for (const name of readdirSync(path.join(scenesFolder, collection))) {
      if (!name.endsWith('.json')) continue
      const composition = JSON.parse(
        readFileSync(path.join(scenesFolder, collection, name), 'utf8'),
      ) as { breakpoints: Record<string, { asset: { src: string } }[] | null> }
      for (const items of Object.values(composition.breakpoints)) {
        for (const item of items ?? []) placed.add(item.asset.src)
      }
    }
  }
  const library = readdirSync(path.join(ROOT, 'public/images/scenes'), { recursive: true })
    .map(String)
    .filter((file) => /[\\/]parallax[\\/].+\.webp$/.test(file))
    .map((file) => `/images/scenes/${file.replaceAll('\\', '/')}`)

  it('every cut-out of the library keeps its original; only placed ones have copies', () => {
    expect(library.length).toBeGreaterThan(placed.size)
    for (const src of library) {
      expect(existsSync(path.join(ROOT, 'public', src)), src).toBe(true)
      if (!placed.has(src)) expect(files[src], src).toBeUndefined()
    }
  })

  it('a cut-out placed later, without copies yet, is drawn from its original', () => {
    const fresh = library.find((src) => !placed.has(src))
    if (!fresh) return
    // No srcset: the <img> keeps its `src`, the original.
    expect(srcsetOf([{ src: fresh, width: 600, height: 400 }])).toBeUndefined()
  })
})
