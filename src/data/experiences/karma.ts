import type { RitualExperience } from '@/types/experience'
import { pedestalScene, sharedPoses, type SceneLook } from './pedestalScene'

/**
 * The Ritual of Karma — lotus flower and white tea: positivity, good karma and
 * kindness; summer by the sea. Travertine, turquoise zellige, olive branches
 * and a sunlit terrace over the water (turquoise, ivory, aquamarine).
 *
 * Every claim was checked on 15 December 2026 against the official pages in
 * `sources`:
 * - collection page: "The Ritual of Karma ha sido diseñada para ayudarte a
 *   derrochar positividad y recordarte las ventajas de vivir con buen karma y
 *   bondad. Con el apreciado aroma del té blanco y la flor de loto";
 * - product page (ingredients): "El té blanco es un té no oxidado … El té
 *   blanco aporta a nuestro perfume una fragancia herbácea, fresca y limpia con
 *   un acorde ligeramente floral"; "La flor de loto es el símbolo de la pureza,
 *   la belleza y la sabiduría y es conocida por sus propiedades calmantes y
 *   nutritivas";
 * - product page: "Disfruta de una piel suave y maravillosamente perfumada
 *   durante hasta 48 horas gracias a esta crema corporal intensa e
 *   hidratante, con flor de loto, té blanco y nuestro potente complejo
 *   Hydra-Boost"; "Complejo Hydra-Boost: Mejora el nivel de hidratación de la
 *   piel con un complejo de ingredientes hidratantes con aloe vera, escualano
 *   y algas. Este complejo único ayuda a calmar la piel seca y deshidratada y
 *   aportarle suavidad y elasticidad"; "Con una textura ligera y batida, esta
 *   crema es fácil de aplicar y se absorbe rápidamente"; "Frasco de vidrio
 *   recargable".
 * - Unlike the other body creams, Karma's is not a Moisture-Lock cream: its
 *   page names the Hydra-Boost complex, and so does this.
 *
 * There are no ingredient photographs yet (`image: null`, see ASSETS.md §6).
 * The photographs are the user's PNG masters (no WebP of them): the page draws
 * their WebP variants from `npm run optimize:images` (generated/…/full.webp on
 * large screens), never the PNG.
 */

const SIZE = { width: 3840, height: 2160 } as const

/**
 * Bright summer sun on pale travertine. The jar is lit just under the scene so
 * the white label keeps its detail; the rims take a soft aquamarine. Texts in
 * deep teal over the ivory walls.
 */
const terrace: SceneLook = {
  lighting: {
    exposure: 0.8,
    key: 1.05,
    keyTint: '#fff3e0',
    rim: 0.95,
    rimTint: '#c6efec',
    accentIntensity: 0.03,
  },
  // Sun high on the left: the shadow falls to the right.
  shadow: { opacity: 0.55, size: 1.25, offsetX: 0.22, offsetZ: 0.5 },
  palette: { text: '#103a3d', muted: '#1b4447', accent: '#155f62' },
  decorTone: { brightness: 1, saturate: 0.95, warmth: 0.04 },
  provisional: {
    wall: '#e9dfcf',
    wallLight: '#f8f2e6',
    table: '#e3d5bf',
    wood: '#dccbb0',
    beam: '#fff8e8',
  },
}

/** The pool terrace: sun behind, on the left; shadow forward and to the right. */
const pool: SceneLook = {
  ...terrace,
  lighting: { ...terrace.lighting, exposure: 0.82 },
  shadow: { opacity: 0.55, size: 1.3, offsetX: 0.24, offsetZ: 0.58 },
}

export const karmaExperience: RitualExperience = {
  ritualId: 'karma',
  accent: '#46B8BC',
  lighting: {
    accent: '#46D6DE',
    accentIntensity: 0.32,
    key: 1,
    rim: 1.1,
    rimTint: '#d4f6f4',
    exposure: 0.92,
  },
  productAspect: 1,

  ingredientsIntro: {
    eyebrow: 'Ingredientes principales',
    title: 'Flor de loto y té blanco',
  },
  ingredients: [
    {
      name: 'Flor de loto',
      text: 'Símbolo de la pureza, la belleza y la sabiduría, conocida por sus propiedades calmantes y nutritivas.',
      image: {
        src: '/images/ingredients/karma/flor-de-loto-blanca.webp',
        alt: 'Flor de loto',
      },
      tone: '#F0E2DC',
    },
    {
      name: 'Té blanco',
      text: 'Un té no oxidado que aporta una fragancia herbácea, fresca y limpia, con un acorde ligeramente floral.',
      image: {
        src: '/images/ingredients/karma/te-blanco.webp',
        alt: 'Te blanco',
      },
      tone: '#D9D3B8',
    },
  ],

  properties: {
    eyebrow: 'Body Cream',
    title: 'Una piel maravillosamente perfumada',
    text: 'Crema corporal intensa e hidratante, con flor de loto, té blanco y nuestro potente complejo Hydra-Boost.',
    side: 'right',
    items: [
      {
        title: '48 horas de hidratación',
        text: 'Una piel suave y maravillosamente perfumada durante hasta 48 horas.',
      },
      {
        title: 'Complejo Hydra-Boost',
        text: 'Aloe vera, escualano y algas: ayuda a calmar la piel seca y deshidratada y a aportarle suavidad y elasticidad.',
      },
      {
        title: 'Textura ligera y batida',
        text: 'Es fácil de aplicar y se absorbe rápidamente.',
      },
      {
        title: 'Frasco de vidrio recargable',
        text: 'Se rellena fácilmente con una de nuestras recargas cuando se agota.',
      },
    ],
  },

  closing: {
    eyebrow: 'The Ritual of Karma',
    quote: 'Para derrochar positividad y recordar las ventajas de vivir con buen karma y bondad.',
  },

  scenes: {
    // Zone 2: the travertine pedestal at the left, under the arches; the
    // properties on the right, over the ivory wall.
    properties: pedestalScene({
      src: '/images/scenes/karma/scene-wide-2.png',
      ...SIZE,
      // Measured on scene-wide-2.png (3840 × 2160): top of the pedestal from
      // x 5.2 % to 43.0 %, back rim at y 63.5 %, front rim at 74.1 %.
      pedestal: {
        contactX: 0.241,
        contactY: 0.688,
        pedestalWidth: 0.378,
        surfaceRatio: 0.158,
        tilt: 0.14,
      },
      look: terrace,
      scrim: { wide: 0, narrow: 0.6 },
      wide: { focusX: 0.5, focusY: 0.62, productScale: 0.42 },
      narrow: { focusX: 0.24, focusY: 0.62, centerPedestal: true, productScale: 0.27 },
    }),
    // Zone 3: the pedestal in the centre of the pool terrace.
    closing: pedestalScene({
      src: '/images/scenes/karma/scene-wide.png',
      ...SIZE,
      // Measured on scene-wide.png: top from x 27.2 % to 72.5 %, back rim at
      // y 65.2 %, front rim at 74.1 %.
      pedestal: {
        contactX: 0.4985,
        contactY: 0.6965,
        pedestalWidth: 0.453,
        surfaceRatio: 0.11,
        tilt: 0.1,
      },
      look: pool,
      scrim: { wide: 0.42, narrow: 0.55 },
      wide: { focusX: 0.5, focusY: 0.62, productScale: 0.31 },
      narrow: { focusX: 0.5, focusY: 0.66, productScale: 0.25 },
    }),
  },

  poses: sharedPoses(),

  sources: [
    'https://www.rituals.com/es-es/collection/karma',
    'https://www.rituals.com/es-es/the-ritual-of-karma-body-cream-220ml-1118770.html',
  ],
}
