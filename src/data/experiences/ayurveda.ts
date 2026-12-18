import { photoFields } from '@/experience/zoneBackground'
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
 * The ingredient photographs are the user's final files (ASSETS.md, section 6).
 */
/**
 * The two scene photographs (ASSETS.md §7): wall, light, table and an empty
 * pedestal only. The decoration is added on top, layer by layer, from
 * src/data/scenes/ayurveda/*.json (editable with the Scene Editor).
 */
const sceneWide = { src: '/images/scenes/ayurveda/scene-wide.webp', width: 1672, height: 941 }
/**
 * scene-wide-2.webp is 1586 × 992 (the file replaced on 8 December 2026); its
 * framing was measured as 1672 × 941, which drew it 11 % wider than it is.
 * Positions are fractions of the picture, so they did not change with the
 * size; only the ellipse ratio, measured in pixels, was converted
 * (0.109 × (1672 / 941) / (1586 / 992) = 0.121). See SCENE-EDITOR-IMPROVEMENTS.md.
 */
const sceneWide2 = { src: '/images/scenes/ayurveda/scene-wide-2.webp', width: 1586, height: 992 }

/**
 * What both Ayurveda scenes share: the same set, a dark warm wall lit low from
 * the upper right.
 */
const warmSet = {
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
  palette: { text: '#f6eee2', muted: 'rgb(246 238 226 / 78%)', accent: '#e7c27f' },
  // Studio cut-outs graded into the warm, low light of the photographs.
  decorTone: { brightness: 0.8, saturate: 0.9, warmth: 0.14 },
  provisional: {
    wall: '#170a08',
    wallLight: '#4a1c17',
    table: '#3b1d13',
    wood: '#6e4127',
    beam: '#d48a52',
  },
} as const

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

  ingredientsIntro: {
    eyebrow: 'Ingredientes principales',
    title: 'Rosa de la India y almendra dulce',
  },
  ingredients: [
    {
      name: 'Rosa de la India',
      text: 'Conocida por sus propiedades relajantes y equilibrantes. Su delicado aroma fomenta el equilibrio y la positividad.',
      image: {
        src: '/images/ingredients/ayurveda/rosa-de-la-india.webp',
        alt: 'Capullos secos de rosa de la India',
      },
      tone: '#B93A4A',
    },
    {
      name: 'Aceite de almendra dulce',
      text: 'Hidratante y nutritivo, deja la piel suave, flexible y maravillosamente perfumada.',
      image: {
        src: '/images/ingredients/ayurveda/aceite-de-almendra-dulce.webp',
        alt: 'Almendras dulces',
      },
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

  scenes: {
    // Zone 2: the product stands on the pedestal on the left; the properties
    // read on the right, over the wall.
    properties: {
      ...warmSet,
      image: { wide: sceneWide2, narrow: sceneWide2 },
      ...photoFields(sceneWide2.src),
      framing: {
        // Measured on scene-wide-2.webp, drawn then as 1672 × 941: top of the
        // pedestal from 6.8 % to 44.2 % of the width (37.4 %, centre 0.255),
        // centre at 78 % of the height; seen from slightly above (≈ 6°). Its
        // ellipse is 0.121 times as tall as it is wide on the real file
        // (1586 × 992; 0.109 on the stretched one).
        wide: {
          width: 1586,
          height: 992,
          focusX: 0.5,
          focusY: 0.62,
          contactX: 0.2554,
          contactY: 0.78,
          pedestalWidth: 0.3738,
          productScale: 0.58,
          surfaceRatio: 0.121,
          tilt: 0.1,
          horizon: 0.8,
        },
        // Portrait: same picture, cropped so the pedestal is centred.
        narrow: {
          width: 1586,
          height: 992,
          focusX: 0.2,
          focusY: 0.6,
          centerPedestal: true,
          contactX: 0.2554,
          contactY: 0.78,
          pedestalWidth: 0.3738,
          productScale: 0.4,
          surfaceRatio: 0.121,
          tilt: 0.1,
          horizon: 0.8,
        },
      },
    },
    // Zone 3: the product stands on the pedestal in the centre.
    closing: {
      ...warmSet,
      image: { wide: sceneWide, narrow: sceneWide },
      ...photoFields(sceneWide.src),
      framing: {
        // Measured on scene-wide.webp (1672 × 941): top of the pedestal from
        // x 510 to 1160 px (38.9 %, centre 0.499), back rim at y 709.5, front
        // rim at 779 (centre 0.791); ellipse 0.107.
        wide: {
          width: 1672,
          height: 941,
          focusX: 0.5,
          focusY: 0.62,
          contactX: 0.4994,
          contactY: 0.791,
          pedestalWidth: 0.3888,
          productScale: 0.44,
          surfaceRatio: 0.107,
          tilt: 0.1,
          horizon: 0.8,
        },
        // Same picture on portrait screens, cropped around the pedestal.
        narrow: {
          width: 1672,
          height: 941,
          focusX: 0.5,
          focusY: 0.7,
          contactX: 0.4994,
          contactY: 0.791,
          pedestalWidth: 0.3888,
          productScale: 0.4,
          surfaceRatio: 0.107,
          tilt: 0.1,
          horizon: 0.8,
        },
      },
    },
  },

  poses: {
    // Landscape: straight from the carousel, large and cropped under the
    // ingredients; then on the pedestals of the two scenes.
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
      // Properties and closing stand on their scene's pedestal: position, size
      // and tilt come from `scenes`; only the turn is used here.
      properties: { x: 0.3, y: 0.7, size: 0.4, depth: 0, turn: 0.14, tiltX: 0, tiltZ: 0, glow: 0 },
      closing: { x: 0.5, y: 0.7, size: 0.3, depth: 0, turn: 0, tiltX: 0, tiltZ: 0, glow: 0 },
    },
    // Portrait: always centred; the text sits above the product.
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
    'https://www.rituals.com/es-es/collection/ayurveda',
    'https://www.rituals.com/es-es/the-ritual-of-ayurveda-body-cream-220ml-1118767.html',
  ],
}
