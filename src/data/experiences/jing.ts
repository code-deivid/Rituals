import type { RitualExperience } from '@/types/experience'
import { pedestalScene, sharedPoses, type SceneLook } from './pedestalScene'

/**
 * The Ritual of Jing — lotus flower and jujube: the Chinese concept of jing,
 * calm, stillness and tranquillity. A pavilion with a moon gate and bamboo, and
 * a terrace over a misty lotus lake (jade, sage, dark wood, stone).
 *
 * Every claim was checked on 15 December 2026 against the official pages in
 * `sources`:
 * - collection page: "inspirándose en el concepto chino del jing, que hace
 *   referencia a la calma, la quietud y la tranquilidad"; "La flor de loto
 *   presente en esta colección ayuda a relajar y cuidar la piel, mientras que
 *   el jinjolero es un ingrediente imprescindible de la medicina tradicional
 *   china para alcanzar la calma";
 * - product page (ingredients): "La flor de loto es el símbolo de la pureza,
 *   la belleza y la sabiduría y es conocida por sus propiedades calmantes y
 *   nutritivas"; "Jínjol: En la medicina tradicional china, los Jínjoles se
 *   emplean para reducir el estrés y producir un estado mental de calma";
 * - product page: "Disfruta de una piel suave y perfumada gracias a esta crema
 *   corporal batida, con nuestro complejo que retiene la hidratación,
 *   relajante jinjolero y el aroma floral de la flor de loto"; "Ofrece 48
 *   horas de hidratación"; "Frasco de vidrio recargable"; "Complejo
 *   Moisture-Lock …"; "se funde sobre la piel de manera rápida y fácil,
 *   ofreciendo un acabado suave y no graso".
 * - Name: the product text says "jinjolero" (the tree) and the ingredient list
 *   "Jínjol" (its fruit). The experience uses «Jinjolero», as the product text
 *   and the user's brief, and explains the fruit in the description.
 *
 * There are no ingredient photographs yet (`image: null`, see ASSETS.md §6).
 */

const SIZE = { width: 3840, height: 2160 } as const

/**
 * Soft, diffuse daylight filtered by bamboo. The jar is a pale sage that would
 * sink into the green walls: a little more exposure than the picture and
 * near-white rims draw its outline. Ivory texts over the shaded sage wall.
 */
const pavilion: SceneLook = {
  lighting: {
    exposure: 0.9,
    key: 1.05,
    keyTint: '#fff0dc',
    rim: 1.1,
    rimTint: '#e6f2dc',
    accentIntensity: 0.03,
  },
  // Light from the moon gate on the left: the shadow falls to the right.
  shadow: { opacity: 0.62, size: 1.25, offsetX: 0.22, offsetZ: 0.5 },
  palette: { text: '#f6f4ea', muted: 'rgb(246 244 234 / 86%)', accent: '#d9c690' },
  decorTone: { brightness: 0.94, saturate: 0.9, warmth: 0.04 },
  provisional: {
    wall: '#69735c',
    wallLight: '#9aa58a',
    table: '#a9a08e',
    wood: '#8e9384',
    beam: '#fff2d8',
  },
}

/**
 * The lake terrace: bright misty sky behind, sun at the back left. The words
 * sit over the sky: deep green ink on an ivory veil.
 */
const lake: SceneLook = {
  ...pavilion,
  lighting: { ...pavilion.lighting, exposure: 0.86, rim: 1.15 },
  shadow: { opacity: 0.58, size: 1.3, offsetX: 0.18, offsetZ: 0.6 },
  palette: { text: '#1e3223', muted: '#2a4230', accent: '#2f5234' },
}

export const jingExperience: RitualExperience = {
  ritualId: 'jing',
  accent: '#9FC29A',
  lighting: {
    accent: '#9EE0A6',
    accentIntensity: 0.3,
    key: 1,
    rim: 1.15,
    rimTint: '#e3f5dc',
    exposure: 0.95,
  },
  productAspect: 1,

  ingredientsIntro: {
    eyebrow: 'Ingredientes principales',
    title: 'Flor de loto y jinjolero',
  },
  ingredients: [
    {
      name: 'Flor de loto',
      text: 'Símbolo de la pureza, la belleza y la sabiduría, conocida por sus propiedades calmantes y nutritivas.',
      image: {
        src: '/images/ingredients/jing/flor-de-loto-rosa.webp',
        alt: 'Flor de loto',
      },
      tone: '#E8BFC8',
    },
    {
      name: 'Jinjolero',
      text: 'Su fruto, el jínjol, se emplea en la medicina tradicional china para reducir el estrés y producir un estado mental de calma.',
      image: {
        src: '/images/ingredients/jing/jinjolero.webp',
        alt: 'Jinjolero',
      },
      tone: '#9C3B2E',
    },
  ],

  properties: {
    eyebrow: 'Body Cream',
    title: 'Una piel suave y perfumada',
    text: 'Crema corporal batida con nuestro complejo que retiene la hidratación, relajante jinjolero y el aroma floral de la flor de loto.',
    side: 'right',
    items: [
      {
        title: '48 horas de hidratación',
        text: 'Mantiene la piel suave, hidratada y perfumada durante todo el día.',
      },
      {
        title: 'Complejo Moisture-Lock',
        text: 'Aceite de cártamo fermentado, karité y aceite de baobab: ayuda a retener la hidratación, suavizar la piel y potenciar su elasticidad.',
      },
      {
        title: 'Textura batida',
        text: 'Se funde sobre la piel de manera rápida y fácil, con un acabado suave y no graso.',
      },
      {
        title: 'Frasco de vidrio recargable',
        text: 'Se rellena fácilmente con una de nuestras recargas cuando se agota.',
      },
    ],
  },

  closing: {
    eyebrow: 'The Ritual of Jing',
    quote: 'Inspirado en el concepto chino del jing: la calma, la quietud y la tranquilidad.',
  },

  scenes: {
    // Zone 2: the stone pedestal at the left, under the moon gate; the
    // properties on the right, over the sage wall.
    properties: pedestalScene({
      src: '/images/scenes/jing/scene-wide-2.webp',
      ...SIZE,
      // Measured on scene-wide-2.webp (3840 × 2160): top of the pedestal from
      // x 5.3 % to 44.7 %, back rim at y 72.1 %, front rim at 79.1 %.
      pedestal: {
        contactX: 0.25,
        contactY: 0.756,
        pedestalWidth: 0.394,
        surfaceRatio: 0.1,
        tilt: 0.09,
      },
      look: pavilion,
      scrim: { wide: 0.12, narrow: 0.25 },
      wide: { focusX: 0.5, focusY: 0.68, productScale: 0.42 },
      narrow: { focusX: 0.25, focusY: 0.66, centerPedestal: true, productScale: 0.27 },
    }),
    // Zone 3: the pedestal in the centre of the terrace, over the lake.
    closing: pedestalScene({
      src: '/images/scenes/jing/scene-wide.webp',
      ...SIZE,
      // Measured on scene-wide.webp: top from x 32.6 % to 68.2 %, back rim at
      // y 69.5 %, front rim at 74.7 % (a lower camera: flatter ellipse).
      pedestal: {
        contactX: 0.504,
        contactY: 0.721,
        pedestalWidth: 0.356,
        surfaceRatio: 0.082,
        tilt: 0.075,
      },
      look: lake,
      scrim: { wide: 0.3, narrow: 0.15 },
      wide: { focusX: 0.5, focusY: 0.64, productScale: 0.38 },
      narrow: { focusX: 0.5, focusY: 0.68, productScale: 0.3 },
    }),
  },

  poses: sharedPoses(),

  sources: [
    'https://www.rituals.com/es-es/collection/jing',
    'https://www.rituals.com/es-es/the-ritual-of-jing-body-cream-220ml-1118769.html',
  ],
}
