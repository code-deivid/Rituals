import type { RitualExperience } from '@/types/experience'
import { pedestalScene, sharedPoses, type SceneLook } from './pedestalScene'

/**
 * The Ritual of Hammam — eucalyptus and argan oil: a modern spa at home,
 * inspired by classic cleansing traditions. Marble, turquoise zellige, steam
 * and shafts of light (blue, green, mineral; brass details).
 *
 * Every claim was checked on 15 December 2026 against the official pages in
 * `sources`:
 * - collection page: "se inspira en las tradiciones limpiadoras clásicas, para
 *   ofrecerte una experiencia moderna de spa en casa con más de un 90 % de
 *   ingredientes de origen natural como eucalipto y aceite de argán";
 * - product page (ingredients): "El eucalipto es un árbol aromático. Su aceite
 *   es famoso por su aroma fresco y revitalizante"; "El argán es uno de los
 *   árboles más antiguos del mundo y crece solo en el suroeste de Marruecos …
 *   El aceite de argán es rico en vitamina E";
 * - product page: "Disfruta de una piel suave y perfumada gracias a esta crema
 *   corporal batida, con nuestro complejo que retiene la hidratación,
 *   refrescante eucalipto y nutritivo aceite de argán, como si estuvieras en un
 *   verdadero hamán"; "Ofrece 48 horas de hidratación"; "Frasco de vidrio
 *   recargable"; "Complejo Moisture-Lock …"; "se funde sobre la piel de manera
 *   rápida y fácil, ofreciendo un acabado suave y no graso".
 *
 * There are no ingredient photographs yet (`image: null`, see ASSETS.md §6).
 */

const SIZE = { width: 3840, height: 2160 } as const

/**
 * Cool, steamy daylight with warm sun shafts. The key is warm to balance the
 * blue-green reflections of the marble; the rims take the cool mineral tone.
 * Ivory texts over the grey-teal walls, with a soft dark veil.
 */
const steam: SceneLook = {
  lighting: {
    exposure: 0.88,
    key: 1.05,
    keyTint: '#ffe8d0',
    rim: 1.05,
    rimTint: '#bfe4e0',
    accentIntensity: 0.04,
  },
  // Light shafts from the high window on the right: the shadow falls left.
  shadow: { opacity: 0.62, size: 1.25, offsetX: -0.2, offsetZ: 0.5 },
  palette: { text: '#f8f5ee', muted: 'rgb(248 245 238 / 86%)', accent: '#f4e3bd' },
  decorTone: { brightness: 0.95, saturate: 0.92, warmth: 0.02 },
  provisional: {
    wall: '#5d7b7a',
    wallLight: '#9bb9b4',
    table: '#cbbfae',
    wood: '#e8e0d6',
    beam: '#fff0d8',
  },
}

/** The domed bath: light falls from the oculus, above and behind. */
const dome: SceneLook = {
  ...steam,
  lighting: { ...steam.lighting, exposure: 0.9 },
  shadow: { opacity: 0.6, size: 1.3, offsetX: 0, offsetZ: 0.62 },
}

export const hammamExperience: RitualExperience = {
  ritualId: 'hammam',
  accent: '#7FC4C2',
  lighting: {
    accent: '#4FB3C8',
    accentIntensity: 0.35,
    key: 1,
    rim: 1.15,
    rimTint: '#cdeef0',
    exposure: 0.95,
  },
  productAspect: 1,

  ingredientsIntro: {
    eyebrow: 'Ingredientes principales',
    title: 'Eucalipto y aceite de argán',
  },
  ingredients: [
    {
      name: 'Eucalipto',
      text: 'Un árbol aromático cuyo aceite es famoso por su aroma fresco y revitalizante.',
      image: {
        src: '/images/ingredients/hammam/eucalipto.webp',
        alt: 'Eucalipto',
      },
      tone: '#7FA89A',
    },
    {
      name: 'Aceite de argán',
      text: 'Procede de uno de los árboles más antiguos del mundo, que solo crece en el suroeste de Marruecos. Es rico en vitamina E.',
      image: {
        src: '/images/ingredients/hammam/aceite-de-argan.webp',
        alt: 'Aceite de argan',
      },
      tone: '#C99A4E',
    },
  ],

  properties: {
    eyebrow: 'Body Cream',
    title: 'Una piel suave y perfumada',
    text: 'Crema corporal batida con nuestro complejo que retiene la hidratación, refrescante eucalipto y nutritivo aceite de argán, como si estuvieras en un verdadero hamán.',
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
    eyebrow: 'The Ritual of Hammam',
    quote:
      'Inspirado en las tradiciones limpiadoras clásicas: una experiencia moderna de spa en casa.',
  },

  scenes: {
    // Zone 2: the marble and zellige pedestal at the left, by the fountain;
    // the properties on the right, over the steamy hall.
    properties: pedestalScene({
      src: '/images/scenes/hammam/scene-wide-2.webp',
      ...SIZE,
      // Measured on scene-wide-2.webp (3840 × 2160): top of the pedestal from
      // x 3.4 % to 42.7 %, back rim at y 59.9 %, front rim at 68.8 %.
      pedestal: {
        contactX: 0.2305,
        contactY: 0.6435,
        pedestalWidth: 0.393,
        surfaceRatio: 0.127,
        tilt: 0.115,
      },
      look: steam,
      scrim: { wide: 0.15, narrow: 0.55 },
      wide: { focusX: 0.5, focusY: 0.6, productScale: 0.42 },
      narrow: { focusX: 0.23, focusY: 0.6, centerPedestal: true, productScale: 0.27 },
    }),
    // Zone 3: the pedestal in the centre of the domed bath.
    closing: pedestalScene({
      src: '/images/scenes/hammam/scene-wide.webp',
      ...SIZE,
      // Measured on scene-wide.webp: top from x 30.8 % to 68.9 %, back rim at
      // y 65.0 %, front rim at 73.5 %.
      pedestal: {
        contactX: 0.4985,
        contactY: 0.6925,
        pedestalWidth: 0.381,
        surfaceRatio: 0.126,
        tilt: 0.113,
      },
      look: dome,
      scrim: { wide: 0.35, narrow: 0.5 },
      wide: { focusX: 0.5, focusY: 0.62, productScale: 0.36 },
      narrow: { focusX: 0.5, focusY: 0.66, productScale: 0.28 },
    }),
  },

  poses: sharedPoses(),

  sources: [
    'https://www.rituals.com/es-es/collection/hammam',
    'https://www.rituals.com/es-es/the-ritual-of-hammam-body-cream-220ml-1118768.html',
  ],
}
