import { scenePhoto } from '@/experience/zoneBackground'
import type { ExperienceScene, RitualExperience } from '@/types/experience'

/**
 * The Ritual of Sakura — cherry blossom and rice milk: Japanese spring,
 * renewal and serenity, in a sunlit wooden pavilion (powder pink, ivory, wood).
 *
 * Every claim was checked on 9 December 2026 against the official pages in
 * `sources`:
 * - collection page: "The Ritual of Sakura se inspira en la antigua tradición
 *   japonesa del hanami, que te invita a celebrar cada día como un nuevo
 *   despertar"; "Leche de Arroz y Flor de Cerezo"; "En toda Asia, el extracto
 *   de leche de arroz se usa en el cuidado corporal y de la piel para
 *   suavizarla y aportarle un sano brillo, mientras que la delicada flor de
 *   cerezo ayuda a calmar y homogeneizar el tono de la piel";
 * - product page: "crema corporal densa, 220 ml"; "Disfruta de una piel suave y
 *   perfumada gracias a esta crema corporal batida, con nuestro complejo que
 *   retiene la hidratación, relajante leche de arroz y el dulce aroma de la flor
 *   de cerezo"; "Frasco de vidrio recargable"; "Ofrece 48 horas de
 *   hidratación"; "Complejo Moisture-Lock … aceite de cártamo fermentado,
 *   karité y aceite de baobab … ayuda a retener la hidratación, suavizar la piel
 *   y potenciar su elasticidad"; the glass jar "no es compatible con el anterior
 *   sistema de recarga"; "Aplícala diariamente después de la ducha …".
 *
 * There are no ingredient photographs yet (`image: null`: the portrait is
 * labelled as pending and nothing is requested). ASSETS.md, section 6, lists
 * the files to prepare.
 */

/**
 * The two scene photographs (3840 × 2160, ASSETS.md §7): the pavilion, the
 * garden and an empty wooden pedestal. The decoration is added on top, layer
 * by layer, from src/data/scenes/sakura/*.json (Scene Editor). Their 1920 px
 * variants come from `npm run optimize:images` (src/data/sceneImages.json).
 */
const SIZE = { width: 3840, height: 2160 }
const sceneWide = { src: '/images/scenes/sakura/scene-wide.webp', ...SIZE }
const sceneWide2 = { src: '/images/scenes/sakura/scene-wide-2.webp', ...SIZE }

/**
 * What both scenes share: soft late-afternoon sun from the back right, on pale
 * wood. The jar is lit a little below the picture so its ivory label never
 * burns out; the texts are dark plum, legible over the bright garden.
 */
const springSet = {
  lighting: {
    exposure: 0.84,
    key: 1.05,
    keyTint: '#ffe4d8',
    rim: 0.75,
    rimTint: '#ffd0dc',
    accentIntensity: 0.03,
  },
  // Sun from the back right: the shadow falls forward and left, soft in daylight.
  shadow: { opacity: 0.55, size: 1.3, offsetX: -0.24, offsetZ: 0.6 },
  palette: { text: '#3f2329', muted: 'rgb(63 35 41 / 82%)', accent: '#9a4a5e' },
  // Cut-outs in the same warm daylight as the photographs.
  decorTone: { brightness: 0.97, saturate: 0.95, warmth: 0.06 },
  provisional: {
    wall: '#e9d6cf',
    wallLight: '#f7e9e2',
    table: '#c99c7e',
    wood: '#d2a888',
    beam: '#fff1e4',
  },
} as const

/** The photograph, drawn from its optimised variants when the pipeline made them. */
function photoOf(src: string): Pick<ExperienceScene, 'photo'> {
  const photo = scenePhoto(src)
  return photo ? { photo } : {}
}

export const sakuraExperience: RitualExperience = {
  ritualId: 'sakura',
  accent: '#F0B9C6',
  lighting: {
    accent: '#F4A6BC',
    accentIntensity: 0.32,
    key: 1,
    rim: 1.1,
    rimTint: '#ffe1ea',
    exposure: 0.95,
  },
  productAspect: 1,

  ingredientsIntro: {
    eyebrow: 'Ingredientes principales',
    title: 'Flor de cerezo y leche de arroz',
  },
  ingredients: [
    {
      name: 'Flor de cerezo',
      text: 'La delicada flor de cerezo ayuda a calmar y homogeneizar el tono de la piel.',
      image: {
        src: '/images/ingredients/sakura/flor-de-cerezo.webp',
        alt: 'Flor de cerezo',
      },
      tone: '#E9A5B8',
    },
    {
      name: 'Leche de arroz',
      text: 'En toda Asia, el extracto de leche de arroz se usa en el cuidado de la piel para suavizarla y aportarle un sano brillo.',
      image: {
        src: '/images/ingredients/sakura/leche-de-arroz.webp',
        alt: 'Leche de arroz',
      },
      tone: '#E8DCCB',
    },
  ],

  properties: {
    eyebrow: 'Body Cream',
    title: 'Una piel suave y perfumada',
    text: 'Crema corporal batida con un complejo que retiene la hidratación, relajante leche de arroz y el dulce aroma de la flor de cerezo.',
    side: 'right',
    items: [
      {
        title: '48 horas de hidratación',
        text: 'Una hidratación duradera para una piel suave y perfumada.',
      },
      {
        title: 'Complejo Moisture-Lock',
        text: 'Aceite de cártamo fermentado, karité y aceite de baobab: ayuda a retener la hidratación, suavizar la piel y potenciar su elasticidad.',
      },
      {
        title: 'Textura batida',
        text: 'Se aplica a diario, después de la ducha, con un suave masaje por todo el cuerpo.',
      },
      {
        title: 'Frasco de vidrio recargable',
        text: 'El nuevo frasco de vidrio no es compatible con el anterior sistema de recarga.',
      },
    ],
  },

  closing: {
    eyebrow: 'The Ritual of Sakura',
    quote: 'Inspirado en el hanami, te invita a celebrar cada día como un nuevo despertar.',
  },

  scenes: {
    // Zone 2: the product on the pedestal at the left; the properties read on
    // the right, over the garden.
    properties: {
      ...springSet,
      // Portrait: the words sit over the blossoming branch; an ivory veil lifts them.
      scrim: { wide: 0, narrow: 0.20 },
      image: { wide: sceneWide2, narrow: sceneWide2 },
      ...photoOf(sceneWide2.src),
      framing: {
        // Measured on scene-wide-2.webp (3840 × 2160): top of the pedestal from
        // x 5.8 % to 40.2 % (centre 0.230), back rim at y 66.6 %, front rim at
        // 74.5 % (centre 0.705); its ellipse is 0.129 times as tall as it is
        // wide (seen from ≈ 7.4° above).
        wide: {
          ...SIZE,
          focusX: 0.5,
          focusY: 0.62,
          contactX: 0.23,
          contactY: 0.705,
          pedestalWidth: 0.344,
          productScale: 0.48,
          surfaceRatio: 0.129,
          tilt: 0.12,
          horizon: 0.69,
        },
        // Portrait: same picture, cropped so the pedestal is centred.
        narrow: {
          ...SIZE,
          focusX: 0.2,
          focusY: 0.6,
          centerPedestal: true,
          contactX: 0.23,
          contactY: 0.705,
          pedestalWidth: 0.344,
          productScale: 0.29,
          surfaceRatio: 0.129,
          tilt: 0.12,
          horizon: 0.69,
        },
      },
    },
    // Zone 3: the product on the pedestal in the centre of the pavilion.
    closing: {
      ...springSet,
      // The words over the garden and the hanging blossom: a soft ivory veil.
      scrim: { wide: 0.28, narrow: 0.2 },
      image: { wide: sceneWide, narrow: sceneWide },
      ...photoOf(sceneWide.src),
      framing: {
        // Measured on scene-wide.webp (3840 × 2160): top of the pedestal from
        // x 29.0 % to 71.1 % (centre 0.500), back rim at y 64.6 %, front rim at
        // 74.5 % (centre 0.697); ellipse 0.133.
        wide: {
          ...SIZE,
          focusX: 0.5,
          focusY: 0.62,
          contactX: 0.5,
          contactY: 0.697,
          pedestalWidth: 0.421,
          productScale: 0.34,
          surfaceRatio: 0.133,
          tilt: 0.12,
          horizon: 0.68,
        },
        narrow: {
          ...SIZE,
          focusX: 0.5,
          focusY: 0.66,
          contactX: 0.5,
          contactY: 0.697,
          pedestalWidth: 0.421,
          productScale: 0.26,
          surfaceRatio: 0.133,
          tilt: 0.12,
          horizon: 0.68,
        },
      },
    },
  },

  poses: {
    // Same choreography as every experience: large under the ingredients,
    // then on the pedestals (position, size and tilt from `scenes`).
    wide: {
      ingredients: {
        x: 0.5,
        y: 0.93,
        size: 0.62,
        depth: 0,
        turn: 0,
        tiltX: 0.05,
        tiltZ: 0,
        glow: 0.55,
      },
      properties: { x: 0.3, y: 0.7, size: 0.4, depth: 0, turn: 0.14, tiltX: 0, tiltZ: 0, glow: 0 },
      closing: { x: 0.5, y: 0.7, size: 0.3, depth: 0, turn: 0, tiltX: 0, tiltZ: 0, glow: 0 },
    },
    narrow: {
      ingredients: {
        x: 0.5,
        y: 0.88,
        size: 0.98,
        depth: 0,
        turn: 0,
        tiltX: 0.05,
        tiltZ: 0,
        glow: 0.55,
      },
      properties: { x: 0.5, y: 0.7, size: 0.4, depth: 0, turn: 0.14, tiltX: 0, tiltZ: 0, glow: 0 },
      closing: { x: 0.5, y: 0.7, size: 0.3, depth: 0, turn: 0, tiltX: 0, tiltZ: 0, glow: 0 },
    },
  },

  sources: [
    'https://www.rituals.com/es-es/collection/sakura',
    'https://www.rituals.com/es-es/the-ritual-of-sakura-body-cream-220ml-1118773.html',
  ],
}
