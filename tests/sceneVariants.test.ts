import { execFileSync } from 'node:child_process'
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import sharp from 'sharp'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { coverRect } from '@/experience/choreography'
import { devicePicture, sceneOnPicture } from '@/experience/devicePicture'
import { choosePhotoFile } from '@/experience/photoVariants'
import type { CarouselPhoto, CarouselPhotoVariant } from '@/types/carousel'

type Entry = {
  source: { src: string; width: number; height: number; missing?: boolean }
  desktop: CarouselPhotoVariant
  mobile?: CarouselPhotoVariant
}
const prefix = '/images/scenes/ayurveda/'
const other = '/images/scenes/sakura/scene-wide.webp'
const unrelated = { source: { src: other, width: 3840, height: 2160 } }
const temporary: string[] = []

function fixture() {
  // Child script resolves the project's installed sharp; all writes happen in
  // this isolated fake project, never in the user's public/ or manifests.
  const root = mkdtempSync(join(process.cwd(), '.scene-variants-test-'))
  temporary.push(root)
  mkdirSync(join(root, 'tools'), { recursive: true })
  mkdirSync(join(root, 'src/data'), { recursive: true })
  copyFileSync('tools/optimize-images.mjs', join(root, 'tools/optimize-images.mjs'))
  writeFileSync(join(root, 'tools/protected-backgrounds.json'), '{"protected":{},"generated":{}}')
  writeFileSync(
    join(root, 'src/data/sceneImages.json'),
    JSON.stringify({ photos: { [other]: unrelated } }),
  )
  return root
}

async function makePicture(
  root: string,
  url: string,
  width: number,
  height: number,
  color: string,
) {
  const file = join(root, 'public', url)
  mkdirSync(join(file, '..'), { recursive: true })
  const bytes = await sharp({ create: { width, height, channels: 3, background: color } })
    .webp()
    .toBuffer()
  writeFileSync(file, bytes)
  return file
}

function refresh(root: string, ...args: string[]) {
  execFileSync(process.execPath, [
    join(root, 'tools/optimize-images.mjs'),
    '--collection=ayurveda',
    ...args,
  ])
  return JSON.parse(readFileSync(join(root, 'src/data/sceneImages.json'), 'utf8')).photos as Record<
    string,
    Entry
  >
}

function required<T>(value: T | null | undefined): T {
  if (value == null) throw new Error('Missing fixture value')
  return value
}

function asPhoto(entry: Entry): CarouselPhoto {
  return {
    source: entry.source.missing ? entry.desktop : entry.source,
    desktop: entry.desktop,
    mobile: entry.mobile ?? null,
  }
}

afterEach(() => {
  for (const root of temporary.splice(0)) rmSync(root, { recursive: true, force: true })
})

describe('Ayurveda responsive scene pictures', () => {
  it('registers existing desktop and mobile images even without an original or manifest entry', async () => {
    const root = fixture()
    for (const base of ['scene-wide', 'scene-wide-2']) {
      const desktop = await makePicture(
        root,
        prefix + 'generated/' + base + '/desktop.webp',
        300,
        180,
        '#633',
      )
      const mobile = await makePicture(
        root,
        prefix + 'generated/' + base + '/mobile.webp',
        94,
        167,
        '#963',
      )
      const before = [readFileSync(desktop), readFileSync(mobile)]
      const photos = refresh(root, '--force')
      const entry = required(photos[prefix + base + '.webp'])
      expect(entry.source.missing).toBe(true)
      expect(entry.desktop.src).toBe(prefix + 'generated/' + base + '/desktop.webp')
      expect(entry.mobile).toMatchObject({
        src: prefix + 'generated/' + base + '/mobile.webp',
        width: 94,
        height: 167,
        custom: true,
      })
      expect(photos[other]).toEqual(unrelated)
      expect([readFileSync(desktop), readFileSync(mobile)]).toEqual(before)
      const photo = asPhoto(entry)
      expect(devicePicture(photo, 'mobile')?.src).toBe(entry.mobile?.src)
      expect(devicePicture(photo, 'desktop')).toBeNull()
      const desktopChoice = choosePhotoFile(
        photo,
        { left: 0, top: 0, width: 1440, height: 900 },
        { width: 1440, height: 900 },
        false,
      )
      expect(desktopChoice?.src).toBe(entry.desktop.src)
      expect(desktopChoice?.srcset).toBeUndefined()
    }
  })

  it('the actual Ayurveda experience uses the registered files for both scenes and the mobile picture', async () => {
    const root = fixture()
    for (const base of ['scene-wide', 'scene-wide-2']) {
      await makePicture(root, prefix + 'generated/' + base + '/desktop.webp', 300, 180, '#633')
      await makePicture(root, prefix + 'generated/' + base + '/mobile.webp', 94, 167, '#963')
    }
    const photos = refresh(root)
    vi.resetModules()
    vi.doMock('@/data/sceneImages.json', () => ({ default: { photos } }))
    try {
      const { ayurvedaExperience } = await import('@/data/experiences/ayurveda')
      for (const zone of ['properties', 'closing'] as const) {
        const base = zone === 'properties' ? 'scene-wide-2' : 'scene-wide'
        const scene = required(ayurvedaExperience.scenes[zone])
        expect(scene.photo?.desktop?.src).toBe(prefix + 'generated/' + base + '/desktop.webp')
        const phone = { width: 390, height: 844 }
        const mobile = required(devicePicture(scene.photo, 'mobile', scene.framing.narrow))
        expect(mobile.src).toBe(prefix + 'generated/' + base + '/mobile.webp')
        const shown = sceneOnPicture(scene, mobile, phone)
        expect(
          choosePhotoFile(
            required(shown.photo),
            coverRect(shown.framing.narrow, phone),
            phone,
            true,
          )?.src,
        ).toBe(mobile.src)
      }
    } finally {
      vi.doUnmock('@/data/sceneImages.json')
      vi.resetModules()
    }
  })

  it('recognises a handmade mobile added after the desktop-only entry was registered', async () => {
    const root = fixture()
    const base = prefix + 'generated/scene-wide/'
    await makePicture(root, base + 'desktop.webp', 160, 90, '#633')
    expect(refresh(root)[prefix + 'scene-wide.webp']?.mobile).toBeUndefined()
    const mobile = await makePicture(root, base + 'mobile.webp', 90, 160, '#963')
    const before = readFileSync(mobile)
    const entry = required(refresh(root)[prefix + 'scene-wide.webp'])
    expect(entry.mobile?.src).toBe(base + 'mobile.webp')
    expect(entry.mobile?.custom).toBe(true)
    expect(readFileSync(mobile)).toEqual(before)
  })

  it('registers small originals and respects both manually supplied variants even with --force', async () => {
    const root = fixture()
    const src = prefix + 'scene-wide-2.webp'
    const base = prefix + 'generated/scene-wide-2/'
    const original = await makePicture(root, src, 160, 100, '#633')
    const desktop = await makePicture(root, base + 'desktop.webp', 160, 100, '#963')
    const mobile = await makePicture(root, base + 'mobile.webp', 90, 160, '#936')
    const before = [original, desktop, mobile].map((file) => readFileSync(file))
    const entry = required(refresh(root, '--force')[src])
    expect(entry.source.missing).toBeUndefined()
    expect(entry.desktop.src).toBe(base + 'desktop.webp')
    expect(entry.mobile?.custom).toBe(true)
    expect([original, desktop, mobile].map((file) => readFileSync(file))).toEqual(before)
    // Equal-width original and desktop may not create duplicate srcset descriptors.
    const displayed = choosePhotoFile(
      asPhoto(entry),
      { left: 0, top: 0, width: 160, height: 100 },
      { width: 160, height: 100 },
      false,
    )
    expect(displayed?.src).toBe(base + 'desktop.webp')
    expect(displayed?.srcset).toBeUndefined()
  })

  it('generates variants without enlarging a small source', async () => {
    const root = fixture()
    const src = prefix + 'scene-wide.webp'
    await makePicture(root, src, 160, 90, '#633')
    const entry = required(refresh(root)[src])
    expect(entry.desktop).toMatchObject({ width: 160, height: 90 })
    expect(entry.mobile).toMatchObject({ width: 60, height: 90 })
  })
})
