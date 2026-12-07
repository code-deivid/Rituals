import type { RitualExperience } from '@/types/experience'

/**
 * The Ritual of Ayurveda — first individual experience (proof of concept).
 *
 * Every claim was checked on 7 December 2026 against the official pages in
 * `sources`:
 * - product page: "crema corporal densa, 220 ml"; "Disfruta de una piel suave y
 *   perfumada con esta crema corporal batida, con nuestro nutritivo complejo que
 *   retiene la hidratación, el hidratante aceite de almendra dulce y el delicado
 *   aroma de la rosa de la India"; "Elegante textura batida"; "Frasco de vidrio
 *   recargable"; "Ofrece 48 horas de hidratación"; "Complejo Moisture-Lock que
 *   retiene la hidratación … aceite de cártamo fermentado, karité y aceite de
 *   baobab … ayuda a retener la hidratación, suavizar la piel y potenciar su
 *   elasticidad"; the glass jar "no es compatible con el anterior sistema de
 *   recarga"; "Aplícala diariamente después de la ducha …";
 * - collection page: "Encuentra el equilibrio"; "Rosa de la India y almendra
 *   dulce"; the rose "conocida por sus propiedades relajantes y equilibrantes",
 *   whose "delicado aroma … fomenta el equilibrio y la positividad"; the almond
 *   oil "aporta un extra de nutrición para que la piel esté suave, flexible y
 *   maravillosamente perfumada"; "Una cálida combinación floral que calma la
 *   piel y los sentidos al mismo tiempo."
 *
 * The ingredient photographs do not exist yet (`image: null`): the interface
 * shows a marked placeholder and requests nothing. See ASSETS.md, section 6.
 */
export const ayurvedaExperience: RitualExperience = {
  ritualId: 'ayurveda',
  accent: '#E7C27F',
  lighting: {
    accent: '#FF3B2F',
    accentIntensity: 0.4,
    key: 1,
    rim: 1.2,
    rimTint: '#ffd9cf',
    exposure: 0.95,
  },
  productAspect: 1,

  presentation: {
    eyebrow: 'Body Cream · 220 ml',
    title: 'The Ritual of Ayurveda',
    text: 'Encuentra el equilibrio',
  },

  ingredientsIntro: {
    eyebrow: 'Ingredientes principales',
    title: 'Rosa de la India y almendra dulce',
  },
  ingredients: [
    {
      name: 'Rosa de la India',
      text: 'Conocida por sus propiedades relajantes y equilibrantes. Su delicado aroma fomenta el equilibrio y la positividad.',
      image: null,
      tone: '#B93A4A',
    },
    {
      name: 'Aceite de almendra dulce',
      text: 'Hidratante y nutritivo, deja la piel suave, flexible y maravillosamente perfumada.',
      image: null,
      tone: '#C9A06A',
    },
  ],

  properties: {
    eyebrow: 'Body Cream',
    title: 'Una piel suave y perfumada',
    text: 'Crema corporal batida con un nutritivo complejo que retiene la hidratación, aceite de almendra dulce y el delicado aroma de la rosa de la India.',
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
    eyebrow: 'The Ritual of Ayurveda',
    quote: 'Una cálida combinación floral que calma la piel y los sentidos al mismo tiempo.',
  },

  scene: {
    // PROVISIONAL scene, used with the user's authorisation to validate the
    // integration: an empty wooden pedestal (HIVEN reference plate). It will be
    // replaced by a custom Ayurveda photograph (ASSETS.md §7). The same
    // horizontal picture is used on phones until a vertical one exists.
    image: {
      wide: { src: '/images/scenes/ayurveda/scene-wide.webp', width: 2048, height: 1376 },
      narrow: { src: '/images/scenes/ayurveda/scene-wide.webp', width: 2048, height: 1376 },
    },
    framing: {
      // Measured on the picture: top of the pedestal centred at x 0.500,
      // between y 0.719 (back rim) and 0.765 (front rim), 33 % of the width;
      // its ellipse is 0.092 times as tall as it is wide.
      // The contact point is the front of the jar's footprint, slightly in
      // front of the centre of the top surface.
      wide: {
        width: 2048,
        height: 1376,
        focusX: 0.5,
        focusY: 0.62,
        contactX: 0.5,
        contactY: 0.754,
        pedestalWidth: 0.3306,
        productScale: 0.5,
        surfaceRatio: 0.092,
        horizon: 0.705,
      },
      // Same picture on portrait screens, cropped around the pedestal.
      narrow: {
        width: 2048,
        height: 1376,
        focusX: 0.5,
        focusY: 0.7,
        contactX: 0.5,
        contactY: 0.754,
        pedestalWidth: 0.3306,
        productScale: 0.42,
        surfaceRatio: 0.092,
        horizon: 0.705,
      },
    },
    // Matches the photograph: low, warm light from the upper right.
    lighting: {
      exposure: 0.9,
      key: 1.15,
      keyTint: '#ffc287',
      rim: 0.6,
      rimTint: '#ff9a5c',
      accentIntensity: 0.05,
    },
    // The light comes from the back right: the shadow falls forward and left.
    shadow: { opacity: 0.78, size: 1.25, offsetX: -0.22, offsetZ: 0.62 },
    palette: { text: '#f6eee2', muted: 'rgb(246 238 226 / 72%)', accent: '#e7c27f' },
    provisional: {
      wall: '#170a08',
      wallLight: '#4a1c17',
      table: '#3b1d13',
      wood: '#6e4127',
      beam: '#d48a52',
    },
  },

  poses: {
    // Landscape: forward and low; large and cropped under the ingredients; to the
    // left of the properties (turned towards them); centred for the closing.
    wide: {
      presentation: {
        x: 0.5,
        y: 0.62,
        size: 0.47,
        depth: 0,
        turn: 0,
        tiltX: 0.03,
        tiltZ: 0,
        glow: 1,
      },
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
      properties: {
        x: 0.3,
        y: 0.55,
        size: 0.5,
        depth: 0,
        turn: 0.3,
        tiltX: 0.03,
        tiltZ: 0,
        glow: 1,
      },
      // Position and size come from the pedestal of the final scene (scene.framing).
      closing: { x: 0.5, y: 0.7, size: 0.3, depth: 0, turn: 0, tiltX: 0.08, tiltZ: 0, glow: 0 },
    },
    // Portrait: always centred; the text sits above or below the product.
    narrow: {
      presentation: {
        x: 0.5,
        y: 0.6,
        size: 0.78,
        depth: 0,
        turn: 0,
        tiltX: 0.03,
        tiltZ: 0,
        glow: 1,
      },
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
      properties: {
        x: 0.5,
        y: 0.2,
        size: 0.44,
        depth: 0,
        turn: 0.25,
        tiltX: 0.03,
        tiltZ: 0,
        glow: 1,
      },
      closing: { x: 0.5, y: 0.7, size: 0.3, depth: 0, turn: 0, tiltX: 0.08, tiltZ: 0, glow: 0 },
    },
  },

  sources: [
    'https://www.rituals.com/es-es/collection/ayurveda',
    'https://www.rituals.com/es-es/the-ritual-of-ayurveda-body-cream-220ml-1118767.html',
  ],
}
