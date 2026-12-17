import type {
  CarouselFraming,
  CarouselLighting,
  CarouselPhoto,
  CarouselPhotoVariant,
  CarouselScene,
} from '@/types/carousel'
import type { ShadowLook } from '@/experience/contactShadow'
import type { RitualId } from '@/types/ritual'
import calibrationFile from './carouselCalibration.json'
import imagesFile from './carouselImages.json'

/**
 * Photographic settings of the home carousel, one per collection (ASSETS.md,
 * section 8).
 *
 * - The photographs are the user's sources in /public/images/carousel/<id>.webp,
 *   never modified. `npm run optimize:images` writes their optimised variants
 *   (generated/<id>/desktop.webp and mobile.webp) and the manifest
 *   carouselImages.json read here; a variant that is not in it is never
 *   requested (the source is used).
 * - The pedestal, light, shadow and text colours of each photograph are
 *   measured on it, in carouselCalibration.json (never copied from another
 *   collection). Per-screen fine-tuning is the Scene Editor's (zone
 *   «Inicio · Carrusel»), saved in src/data/scenes/<id>/carousel.json.
 */

interface Calibration {
  pedestal: { x: number; y: number; width: number; surfaceRatio: number }
  tilt: number
  productScale: number
  framing: {
    wide: { focusX?: number; focusY?: number; zoom?: number }
    narrow: { focusX?: number; focusY?: number; zoom?: number }
  }
  lighting: CarouselLighting
  shadow: ShadowLook
  palette: CarouselScene['palette']
  /** Width ÷ height of the product silhouette (places its shadow). Default 1.16. */
  productAspect?: number
}

interface ImageEntry {
  /** `missing`: removed by the user after its variants were made (never requested). */
  source: { src: string; width: number; height: number; missing?: boolean }
  desktop?: CarouselPhotoVariant
  mobile?: CarouselPhotoVariant
}

const calibrations = calibrationFile as unknown as Partial<Record<string, Calibration>>
const images = (imagesFile as { collections: Partial<Record<string, ImageEntry>> }).collections

/** The photograph and its variants, from the manifest (sizes only: no request here). */
export function carouselPhoto(entry: ImageEntry): CarouselPhoto {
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
  const source = entry.source.missing && entry.desktop ? entry.desktop : entry.source
  return {
    source: { src: source.src, width: source.width, height: source.height },
    desktop: variant(entry.desktop),
    mobile: variant(entry.mobile),
  }
}

/**
 * Framings of a photograph, in fractions of its source. Portrait screens keep
 * the pedestal centred and enlarge the picture a little (`zoom`, anchored at
 * the bottom), so the pedestal rises to where the carousel puts the active
 * product: the texts never move.
 */
export function carouselFramings(
  calibration: Calibration,
  size: { width: number; height: number },
): CarouselScene['framing'] {
  const wide: CarouselFraming = {
    width: size.width,
    height: size.height,
    focusX: calibration.framing.wide.focusX ?? 0.5,
    focusY: calibration.framing.wide.focusY ?? 0.5,
    zoom: calibration.framing.wide.zoom ?? 1,
    contactX: calibration.pedestal.x,
    contactY: calibration.pedestal.y,
    pedestalWidth: calibration.pedestal.width,
    surfaceRatio: calibration.pedestal.surfaceRatio,
    tilt: calibration.tilt,
    productScale: calibration.productScale,
  }
  return {
    wide,
    narrow: {
      ...wide,
      focusX: calibration.framing.narrow.focusX ?? 0.5,
      focusY: calibration.framing.narrow.focusY ?? 1,
      zoom: calibration.framing.narrow.zoom ?? 1.1,
      centerPedestal: true,
    },
  }
}

function buildScene(id: string): CarouselScene | null {
  const calibration = calibrations[id]
  const entry = images[id]
  if (!calibration || !entry) return null
  const photo = carouselPhoto(entry)
  return {
    photo,
    framing: carouselFramings(calibration, photo.source),
    lighting: { ...calibration.lighting },
    shadow: { ...calibration.shadow },
    productAspect: calibration.productAspect ?? 1.16,
    palette: { ...calibration.palette },
  }
}

const IDS: readonly RitualId[] = [
  'sakura',
  'yozakura',
  'ayurveda',
  'mehr',
  'karma',
  'jing',
  'hammam',
  'amsterdam',
]

export const carouselScenes: Partial<Record<RitualId, CarouselScene>> = Object.fromEntries(
  IDS.flatMap((id) => {
    const scene = buildScene(id)
    return scene ? [[id, scene]] : []
  }),
)

export function getCarouselScene(id: RitualId): CarouselScene | null {
  return carouselScenes[id] ?? null
}
