import type { RitualExperience } from '@/types/experience'
import { pedestalScene, sharedPoses, type SceneLook } from './pedestalScene'

/**
 * The Ritual of Mehr — sweet orange and cedarwood: Mehr, the sun god; joy and
 * the light of the sun. Golden sun through carved lattices onto a wooden
 * pedestal, and a Persian courtyard with a fountain (amber, gold, terracotta).
 *
 * Every claim was checked on 15 December 2026 against the official pages in
 * `sources`:
 * - collection page: "Inspirándose en Mehr, el dios del sol, esta colección
 *   para el cuerpo y el hogar mejora el estado de ánimo y revitaliza el alma.
 *   The Ritual of Mehr celebra la alegría y la luz que procede del sol";
 * - product page (ingredients): "El olor dulce, fresco, aromático y chispeante
 *   de la naranja dulce estimula la energía y el buen humor"; "El aceite del
 *   majestuoso cedro es conocido por calmar el cuerpo y la mente. El puro y
 *   aromático aceite esencial de cedro tiene una estimulante fragancia
 *   amaderada, que ayuda a iluminar y revitalizar el alma";
 * - product page: "Disfruta de una piel suave y perfumada gracias a esta crema
 *   corporal batida, con nuestro complejo que retiene la hidratación,
 *   revitalizante naranja dulce y relajante madera de cedro"; "Ofrece 48 horas
 *   de hidratación"; "Frasco de vidrio recargable"; "Complejo Moisture-Lock …";
 *   "se funde sobre la piel de manera rápida y fácil, ofreciendo un acabado
 *   suave y no graso"; "aporta una maravillosa fragancia cálida y cítrica".
 *
 * There are no ingredient photographs yet (`image: null`, see ASSETS.md §6).
 */

const SIZE = { width: 3840, height: 2160 } as const

/**
 * Strong low sun, but the jar is lit with a paler gold than the picture so its
 * orange does not saturate; the rims stay almost neutral to keep the gold lid
 * and the label's detail. Texts in deep brown: the wall is a light terracotta.
 */
const sunlit: SceneLook = {
  lighting: {
    exposure: 0.8,
    key: 1.05,
    keyTint: '#ffe2bf',
    rim: 0.85,
    rimTint: '#ffe6c8',
    accentIntensity: 0.03,
  },
  // Sun through the lattice on the left: the shadow falls to the right.
  shadow: { opacity: 0.62, size: 1.25, offsetX: 0.24, offsetZ: 0.5 },
  palette: { text: '#2e170a', muted: '#3a1c0b', accent: '#4a2008' },
  decorTone: { brightness: 0.98, saturate: 0.92, warmth: 0.1 },
  provisional: {
    wall: '#c9774a',
    wallLight: '#e8a874',
    table: '#d9c2a2',
    wood: '#a55a2c',
    beam: '#ffd49a',
  },
}

/** The courtyard: the sun behind the trees, on the right. */
const courtyard: SceneLook = {
  ...sunlit,
  lighting: { ...sunlit.lighting, exposure: 0.82, rim: 0.95 },
  // Back-light from the right: the shadow comes forward and to the left.
  shadow: { opacity: 0.6, size: 1.3, offsetX: -0.2, offsetZ: 0.6 },
}

export const mehrExperience: RitualExperience = {
  ritualId: 'mehr',
  accent: '#E59A3C',
  lighting: {
    accent: '#FF9F45',
    accentIntensity: 0.3,
    key: 1,
    rim: 1.05,
    rimTint: '#ffe0bd',
    exposure: 0.9,
  },
  productAspect: 1,

  ingredientsIntro: {
    eyebrow: 'Ingredientes principales',
    title: 'Naranja dulce y madera de cedro',
  },
  ingredients: [
    {
      name: 'Naranja dulce',
      text: 'Su olor dulce, fresco, aromático y chispeante estimula la energía y el buen humor.',
      image: {
        src: '/images/ingredients/mehr/naranja-dulce.webp',
        alt: 'Naranja dulce',
      },
      tone: '#E8873A',
    },
    {
      name: 'Madera de cedro',
      text: 'El aceite del majestuoso cedro es conocido por calmar el cuerpo y la mente; su fragancia amaderada ayuda a iluminar y revitalizar el alma.',
      image: {
        src: '/images/ingredients/mehr/madera-de-cedro.webp',
        alt: 'Madera de cedro',
      },
      tone: '#9A6A44',
    },
  ],

  properties: {
    eyebrow: 'Body Cream',
    title: 'Una piel suave y perfumada',
    text: 'Crema corporal batida con nuestro complejo que retiene la hidratación, revitalizante naranja dulce y relajante madera de cedro.',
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
    eyebrow: 'The Ritual of Mehr',
    quote: 'Inspirado en Mehr, el dios del sol, celebra la alegría y la luz que procede del sol.',
  },

  scenes: {
    // Zone 2: the wooden pedestal at the left; the properties on the right,
    // over the terracotta wall.
    properties: pedestalScene({
      src: '/images/scenes/mehr/scene-wide-2.webp',
      ...SIZE,
      // Measured on scene-wide-2.webp (3840 × 2160): top of the pedestal from
      // x 5.9 % to 43.5 %, back rim at y 72.6 %, front rim at 82.8 %.
      pedestal: {
        contactX: 0.247,
        contactY: 0.777,
        pedestalWidth: 0.376,
        surfaceRatio: 0.153,
        tilt: 0.135,
      },
      look: sunlit,
      scrim: { wide: 0.2, narrow: 0.6 },
      wide: { focusX: 0.5, focusY: 0.7, productScale: 0.42 },
      narrow: { focusX: 0.25, focusY: 0.68, centerPedestal: true, productScale: 0.27 },
    }),
    // Zone 3: the pedestal in the centre of the courtyard.
    closing: pedestalScene({
      src: '/images/scenes/mehr/scene-wide.webp',
      ...SIZE,
      // Measured on scene-wide.webp: top from x 28.3 % to 71.6 %, back rim at
      // y 68.6 %, front rim at 78.5 %.
      pedestal: {
        contactX: 0.4995,
        contactY: 0.7355,
        pedestalWidth: 0.433,
        surfaceRatio: 0.128,
        tilt: 0.115,
      },
      look: courtyard,
      scrim: { wide: 0.55, narrow: 0.6 },
      wide: { focusX: 0.5, focusY: 0.66, productScale: 0.33 },
      narrow: { focusX: 0.5, focusY: 0.7, productScale: 0.26 },
    }),
  },

  poses: sharedPoses(),

  sources: [
    'https://www.rituals.com/es-es/collection/mehr',
    'https://www.rituals.com/es-es/the-ritual-of-mehr-body-cream-220ml-1121191.html',
  ],
}
