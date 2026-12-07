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
      closing: { x: 0.5, y: 0.42, size: 0.42, depth: 0, turn: 0, tiltX: 0.03, tiltZ: 0, glow: 1 },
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
      closing: { x: 0.5, y: 0.36, size: 0.62, depth: 0, turn: 0, tiltX: 0.03, tiltZ: 0, glow: 1 },
    },
  },

  sources: [
    'https://www.rituals.com/es-es/collection/ayurveda',
    'https://www.rituals.com/es-es/the-ritual-of-ayurveda-body-cream-220ml-1118767.html',
  ],
}
