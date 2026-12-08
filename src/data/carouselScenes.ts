import type { CarouselFraming, CarouselImage, CarouselScene } from '@/types/carousel'
import type { RitualId } from '@/types/ritual'

/**
 * Photographic settings of the home carousel, by collection. Only the
 * collections whose photograph exists are listed; the others keep the
 * night-black studio (see ASSETS.md, section 8).
 *
 * The originals (3840 × 2160) are kept in /public/images/carousel/<id>.webp
 * and never requested: the page uses the 1280, 1920 and 2560 px variants, and
 * on portrait screens a crop around the pedestal (720, 1080 and 1440 px).
 * Pedestal positions were measured on each photograph (they are not the
 * interior scenes' values).
 */

const WIDE = [1280, 1920, 2560] as const
const PORTRAIT = [720, 1080, 1440] as const

function image(id: RitualId): CarouselImage {
  const file = (width: number) => `/images/carousel/${id}-${width}.webp`
  return {
    src: file(1920),
    srcset: WIDE.map((width) => `${file(width)} ${width}w`).join(', '),
    width: 3840,
    height: 2160,
  }
}

/**
 * Portrait screens get their own file: a 1440 × 2160 crop of the original,
 * centred on the pedestal (the phone never downloads the whole landscape).
 */
function portraitImage(id: RitualId): CarouselImage {
  const file = (width: number) => `/images/carousel/${id}-portrait-${width}.webp`
  return {
    src: file(1080),
    srcset: PORTRAIT.map((width) => `${file(width)} ${width}w`).join(', '),
    width: 1440,
    height: 2160,
  }
}

/**
 * Framing of the portrait crop, which starts `left` px into the 3840 px wide
 * original. It is enlarged a little (`zoom`, anchored at the bottom) so the
 * pedestal rises to where the carousel puts the active product: the texts
 * never move.
 */
function portraitFraming(wide: CarouselFraming, left: number): CarouselFraming {
  const scale = wide.width / 1440
  return {
    ...wide,
    width: 1440,
    height: 2160,
    contactX: (wide.contactX * wide.width - left) / 1440,
    pedestalWidth: wide.pedestalWidth * scale,
    focusX: 0.5,
    focusY: 1,
    zoom: 1.1,
    centerPedestal: true,
  }
}

const ayurvedaFraming: CarouselFraming = {
  width: 3840,
  height: 2160,
  focusX: 0.5,
  focusY: 0.5,
  contactX: 0.496,
  contactY: 0.614,
  pedestalWidth: 0.523,
  surfaceRatio: 0.07,
  tilt: 0.05,
  productScale: 1,
}

const yozakuraFraming: CarouselFraming = {
  width: 3840,
  height: 2160,
  focusX: 0.5,
  focusY: 0.5,
  contactX: 0.5,
  contactY: 0.594,
  pedestalWidth: 0.508,
  surfaceRatio: 0.057,
  tilt: 0.04,
  productScale: 1,
}

export const carouselScenes: Partial<Record<RitualId, CarouselScene>> = {
  // Warm afternoon light through a window: soft, golden, from the upper left.
  ayurveda: {
    image: { wide: image('ayurveda'), narrow: portraitImage('ayurveda') },
    framing: { wide: ayurvedaFraming, narrow: portraitFraming(ayurvedaFraming, 1185) },
    lighting: {
      exposure: 1.02,
      key: 1.05,
      keyTint: '#ffdcb8',
      rim: 0.7,
      rimTint: '#ffd8b4',
      accent: 0.22,
      glow: 0.05,
    },
    shadow: { opacity: 0.68, size: 1.4, offsetX: 0.1, offsetZ: 0.55 },
    productAspect: 1.16,
    palette: {
      text: '#fffaf3',
      muted: 'rgb(255 248 238 / 92%)',
      control: 'rgb(58 34 22 / 26%)',
      scrim: 0.32,
    },
  },
  // Night under the cherry blossom: moonlight and a warm lantern.
  yozakura: {
    image: { wide: image('yozakura'), narrow: portraitImage('yozakura') },
    framing: { wide: yozakuraFraming, narrow: portraitFraming(yozakuraFraming, 1200) },
    lighting: {
      exposure: 0.98,
      key: 0.95,
      keyTint: '#ffd2df',
      rim: 0.85,
      rimTint: '#e6c9ff',
      accent: 0.28,
      glow: 0.06,
    },
    shadow: { opacity: 0.72, size: 1.4, offsetX: 0.08, offsetZ: 0.55 },
    productAspect: 1.16,
    palette: {
      text: '#fff7fa',
      muted: 'rgb(255 244 248 / 92%)',
      control: 'rgb(46 20 34 / 30%)',
      scrim: 0.3,
    },
  },
}

export function getCarouselScene(id: RitualId): CarouselScene | null {
  return carouselScenes[id] ?? null
}
