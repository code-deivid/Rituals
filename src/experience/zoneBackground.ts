import imagesFile from '@/data/sceneImages.json'
import type { CarouselPhoto, CarouselPhotoVariant } from '@/types/carousel'
import type { ExperienceScene, RitualExperience, SceneFraming, ZoneKind } from '@/types/experience'
import { ZONES } from '@/types/experience'
import {
  isBackgroundPath,
  isBackgroundZone,
  isPedestalZone,
  type SceneComposition,
  type ZoneBackground,
} from './compositionSchema'

/**
 * Photographic backgrounds of the zones without pedestal (zone ingredients),
 * for any collection.
 *
 * - The photographs are the user's files in
 *   public/images/scenes/<collection>/ingredients[-<name>].webp. Their
 *   optimised variants and sizes are in src/data/sceneImages.json, written by
 *   `npm run optimize:images` (or the Scene Editor's «Buscar fotografías»).
 *   A file that is not in that manifest is never requested.
 * - A zone uses its own photograph (`ingredients.webp`) automatically, with
 *   the default look below. Its composition (src/data/scenes/<collection>/
 *   <zone>.json) may choose another one, the black stage (`src: null`), and
 *   the light, text colours, scrim and glow (`background`). The framing per
 *   screen class is the usual `staging[…].backdrop` (focusX, focusY, zoom).
 * - Without a photograph the zone keeps the black stage, as before.
 *
 * The result is an ordinary `ExperienceScene` with `pedestal: false`: the
 * existing scene machinery draws it (fade from the black, slide between two
 * photographs, light blend, decor with parallax), and the product keeps the
 * zone's own pose instead of standing on a pedestal.
 */

interface ImageEntry {
  /**
   * `missing`: the user removed the source after its variants were made
   * (tools/optimize-images.mjs keeps the entry): it is never requested, the
   * desktop variant takes its place.
   */
  source: { src: string; width: number; height: number; missing?: boolean }
  /**
   * The whole picture as WebP at its native size, when the source is a PNG
   * master (tools/optimize-images.mjs): drawn instead of the master, which is
   * never requested.
   */
  full?: { src: string; width: number; height: number }
  desktop?: CarouselPhotoVariant
  mobile?: CarouselPhotoVariant
}

const photos = (imagesFile as { photos: Partial<Record<string, ImageEntry>> }).photos

/**
 * The photograph and its variants, if the file was found by the pipeline. A
 * PNG master is replaced by its full-size WebP (`full`): the largest file the
 * page may draw is always a web format.
 */
export function scenePhoto(src: string): CarouselPhoto | null {
  const entry = photos[src]
  if (!entry) return null
  const variant = (value: CarouselPhotoVariant | undefined) =>
    value
      ? {
          src: value.src,
          width: value.width,
          height: value.height,
          crop: { ...value.crop },
          ...(value.custom ? { custom: true } : {}),
        }
      : null
  const source =
    entry.full ?? (entry.source.missing && entry.desktop ? entry.desktop : entry.source)
  return {
    source: { src: source.src, width: source.width, height: source.height },
    desktop: variant(entry.desktop),
    mobile: variant(entry.mobile),
  }
}

/**
 * The `photo` of a pedestal scene in the experience data: the photograph with
 * its optimised variants, or nothing when the pipeline has not found it (the
 * scene then draws `image` as it is).
 */
export function photoFields(src: string): Pick<ExperienceScene, 'photo'> {
  const photo = scenePhoto(src)
  return photo ? { photo } : {}
}

/**
 * Every background photograph available for a collection (sorted): the
 * `ingredients[-name]` files only. The manifest also lists the photographs of
 * the scenes with a pedestal (`scene-wide*`), which are never a background.
 */
export function backgroundPhotos(collection: string): string[] {
  return Object.keys(photos)
    .filter((src) => isBackgroundPath(src, collection))
    .sort()
}

/** The zone's own photograph (`<zone>.webp`, or another format), if it exists. */
export function ownPhoto(collection: string, zone: string): string | null {
  const folder = `/images/scenes/${collection}/`
  return (
    backgroundPhotos(collection).find((src) => {
      const name = src.slice(folder.length)
      return name.slice(0, name.lastIndexOf('.')) === zone
    }) ?? null
  )
}

/**
 * The look of a background nobody has tuned yet: the experience's own light
 * with a neutral warm key, ivory texts, a soft scrim behind them and no studio
 * light pool (the picture lights the scene).
 */
export function defaultBackground(
  experience: RitualExperience,
  src: string | null,
): ZoneBackground {
  const { lighting } = experience
  return {
    src,
    lighting: {
      exposure: lighting.exposure,
      key: lighting.key,
      keyTint: '#fff1e2',
      rim: lighting.rim,
      rimTint: lighting.rimTint,
      accentIntensity: lighting.accentIntensity,
    },
    palette: { text: '#fffaf3', muted: 'rgb(255 248 238 / 88%)', accent: experience.accent },
    scrim: 0.35,
    glow: 0,
  }
}

/**
 * The background a zone shows: the composition's, or the zone's own
 * photograph with the default look. `null` for zones that cannot have one.
 * Its `src` is `null` when the zone keeps the black stage.
 */
export function resolveBackground(
  experience: RitualExperience,
  zone: string,
  composition: SceneComposition | null,
): ZoneBackground | null {
  if (!isBackgroundZone(zone)) return null
  return (
    composition?.background ?? defaultBackground(experience, ownPhoto(experience.ritualId, zone))
  )
}

/** Framing of a picture without pedestal: the whole picture, centred (`cover`). */
function plainFraming(width: number, height: number): SceneFraming {
  return {
    width,
    height,
    focusX: 0.5,
    focusY: 0.5,
    zoom: 1,
    // No pedestal: the contact values are never used to place the product.
    contactX: 0.5,
    contactY: 1,
    pedestalWidth: 0.3,
    productScale: 1,
    surfaceRatio: 0.07,
    tilt: 0,
    horizon: 0.7,
  }
}

/** The scene drawn for a zone's background, or `null` (black stage). */
export function backgroundScene(
  experience: RitualExperience,
  zone: string,
  composition: SceneComposition | null,
): ExperienceScene | null {
  const background = resolveBackground(experience, zone, composition)
  if (!background?.src) return null
  // Only files the pipeline found: never a request for a file that may not exist.
  const photo = scenePhoto(background.src)
  if (!photo) return null
  const { width, height } = photo.source
  const framing = plainFraming(width, height)
  return {
    pedestal: false,
    photo,
    image: { wide: photo.source, narrow: photo.source },
    framing: { wide: framing, narrow: { ...framing } },
    lighting: { ...background.lighting },
    shadow: { opacity: 0, size: 1, offsetX: 0, offsetZ: 0 },
    palette: { ...background.palette },
    provisional: { wall: '#000', wallLight: '#000', table: '#000', wood: '#000', beam: '#000' },
    scrim: background.scrim,
    glow: background.glow,
  }
}

/**
 * The scenes of an experience: its own (photographs with a pedestal, in the
 * experience data, with the light of the zone's composition when the Scene
 * Editor set one) and, in the zones without one, the background of the zone's
 * composition.
 */
export function zoneScenes(
  experience: RitualExperience,
  compositionOf: (zone: ZoneKind) => SceneComposition | null,
): Partial<Record<ZoneKind, ExperienceScene>> {
  const scenes: Partial<Record<ZoneKind, ExperienceScene>> = { ...experience.scenes }
  for (const zone of ZONES) {
    const own = scenes[zone]
    if (own) {
      // The Scene Editor's light for this pedestal scene, over the data's.
      const lighting = isPedestalZone(zone) ? compositionOf(zone)?.lighting : undefined
      if (lighting) scenes[zone] = { ...own, lighting: { ...lighting } }
      continue
    }
    const scene = backgroundScene(experience, zone, compositionOf(zone))
    if (scene) scenes[zone] = scene
  }
  return scenes
}

/** Whether a zone's product stands on a pedestal (scenes from the experience data). */
export function standsOnPedestal(scene: ExperienceScene | undefined | null): boolean {
  return Boolean(scene && scene.pedestal !== false)
}
