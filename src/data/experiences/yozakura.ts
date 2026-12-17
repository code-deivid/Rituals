import { scenePhoto } from '@/experience/zoneBackground'
import type { ExperienceScene, RitualExperience } from '@/types/experience'

/**
 * The Ritual of Yozakura — Yoshino cherry and black rice: the cherry blossoms
 * contemplated at night. Mystery and elegance in a moonlit pavilion with
 * lanterns (plum, violet, burgundy and gold) — its own night, not Sakura in
 * the dark: a stone pedestal, lantern light, lacquer, silk and smoke.
 *
 * Every claim was checked on 9 December 2026 against the official pages in
 * `sources`:
 * - collection page: "Arroz negro y cereza yoshino"; the black rice "conocido
 *   por sus propiedades antioxidantes"; "la fragancia ambarina, floral, intensa
 *   y adictiva de The Ritual of Yozakura"; "Yozakura, the ancient Japanese
 *   Hanami practice of viewing the cherry blossoms at night" (gift sets on the
 *   same page);
 * - product page: "Disfruta de una piel suave y perfumada gracias a esta crema
 *   corporal batida, con nuestro complejo que retiene la hidratación y el aroma
 *   etéreo de la cereza Yoshino y el arroz negro"; "Elegante textura batida";
 *   "Frasco de vidrio recargable"; "Ofrece 48 horas de hidratación"; "Complejo
 *   Moisture-Lock … aceite de cártamo fermentado, karité y aceite de baobab …";
 *   the glass jar "no es compatible con el anterior sistema de recarga".
 *
 * There are no ingredient photographs yet (`image: null`, see ASSETS.md §6).
 */

const SIZE = { width: 3840, height: 2160 }
const sceneWide = { src: '/images/scenes/yozakura/scene-wide.webp', ...SIZE }
const sceneWide2 = { src: '/images/scenes/yozakura/scene-wide-2.webp', ...SIZE }

/**
 * What both scenes share: warm lantern light as the key, cool violet
 * moonlight on the rims. Exposure a little above the picture's, so the jar's
 * label and lid keep their detail in the night; ivory texts with a gold accent.
 */
const nightSet = {
  lighting: {
    exposure: 1,
    key: 1.2,
    keyTint: '#ffc993',
    rim: 1.05,
    rimTint: '#c4a2ff',
    accentIntensity: 0.07,
  },
  shadow: { opacity: 0.82, size: 1.2, offsetX: -0.16, offsetZ: 0.55 },
  palette: { text: '#f7edf3', muted: 'rgb(247 237 243 / 80%)', accent: '#dcb672' },
  // Studio cut-outs lowered into the night and tinted by the lanterns.
  decorTone: { brightness: 0.72, saturate: 0.92, warmth: 0.1 },
  provisional: {
    wall: '#1a0c1a',
    wallLight: '#3d1838',
    table: '#2a1020',
    wood: '#4a2632',
    beam: '#e0a060',
  },
} as const

function photoOf(src: string): Pick<ExperienceScene, 'photo'> {
  const photo = scenePhoto(src)
  return photo ? { photo } : {}
}

export const yozakuraExperience: RitualExperience = {
  ritualId: 'yozakura',
  accent: '#DCB672',
  lighting: {
    accent: '#B44CD0',
    accentIntensity: 0.45,
    key: 0.95,
    rim: 1.3,
    rimTint: '#dcc0ff',
    exposure: 0.95,
  },
  productAspect: 1,

  ingredientsIntro: {
    eyebrow: 'Ingredientes principales',
    title: 'Cereza Yoshino y arroz negro',
  },
  ingredients: [
    {
      name: 'Cereza Yoshino',
      text: 'La flor del hanami nocturno: aporta el aroma etéreo, floral y ambarino de la colección.',
      image: {
        src: '/images/ingredients/yozakura/cereza-yoshino.webp',
        alt: 'Cereza Yoshino',
      },
      tone: '#D98BB4',
    },
    {
      name: 'Arroz negro',
      text: 'Conocido por sus propiedades antioxidantes, acompaña a la cereza Yoshino.',
      image: {
        src: '/images/ingredients/yozakura/arroz-negro.webp',
        alt: 'Arroz negro',
      },
      tone: '#4A2A3E',
    },
  ],

  properties: {
    eyebrow: 'Body Cream',
    title: 'Una piel suave y perfumada',
    text: 'Crema corporal batida con un complejo que retiene la hidratación y el aroma etéreo de la cereza Yoshino y el arroz negro.',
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
        title: 'Elegante textura batida',
        text: 'Se aplica a diario, después de la ducha, con un suave masaje por todo el cuerpo.',
      },
      {
        title: 'Frasco de vidrio recargable',
        text: 'El nuevo frasco de vidrio no es compatible con el anterior sistema de recarga.',
      },
    ],
  },

  closing: {
    eyebrow: 'The Ritual of Yozakura',
    quote:
      'Una fragancia ambarina, floral, intensa y adictiva, como los cerezos en flor bajo la luna.',
  },

  scenes: {
    // Zone 2: the stone pedestal on the left, by the open shoji and the moon;
    // the properties read on the right, over the dark plum wall.
    properties: {
      ...nightSet,
      // Portrait: the words sit over the blossom of the window.
      scrim: { wide: 0, narrow: 0.5 },
      image: { wide: sceneWide2, narrow: sceneWide2 },
      ...photoOf(sceneWide2.src),
      framing: {
        // Measured on scene-wide-2.webp (3840 × 2160): top of the stone from
        // x 4.5 % to 47.8 % (centre 0.262), back rim at y 63.5 %, front rim at
        // 74.8 % (centre 0.692); ellipse 0.147 (seen from ≈ 8.5° above).
        wide: {
          ...SIZE,
          focusX: 0.5,
          focusY: 0.62,
          contactX: 0.262,
          contactY: 0.692,
          pedestalWidth: 0.433,
          productScale: 0.4,
          surfaceRatio: 0.147,
          tilt: 0.135,
          horizon: 0.57,
        },
        narrow: {
          ...SIZE,
          focusX: 0.2,
          focusY: 0.6,
          centerPedestal: true,
          contactX: 0.262,
          contactY: 0.692,
          pedestalWidth: 0.433,
          productScale: 0.25,
          surfaceRatio: 0.147,
          tilt: 0.135,
          horizon: 0.57,
        },
      },
    },
    // Zone 3: the stone in the centre of the pavilion, the garden and the moon behind.
    closing: {
      ...nightSet,
      // Two lanterns flank the stone: the shadow falls almost straight forward.
      shadow: { opacity: 0.82, size: 1.2, offsetX: -0.05, offsetZ: 0.55 },
      // The words sit over the blossom of the garden: a soft night veil above.
      scrim: { wide: 0.42, narrow: 0.5 },
      image: { wide: sceneWide, narrow: sceneWide },
      ...photoOf(sceneWide.src),
      framing: {
        // Measured on scene-wide.webp (3840 × 2160): top of the stone from
        // x 27.7 % to 72.0 % (centre 0.4985), back rim at y 57.9 %, front rim
        // at 71.4 % (centre 0.646); ellipse 0.171 (≈ 9.8° above).
        wide: {
          ...SIZE,
          focusX: 0.5,
          focusY: 0.6,
          contactX: 0.4985,
          contactY: 0.646,
          pedestalWidth: 0.443,
          productScale: 0.33,
          surfaceRatio: 0.171,
          tilt: 0.155,
          horizon: 0.56,
        },
        narrow: {
          ...SIZE,
          focusX: 0.5,
          focusY: 0.64,
          contactX: 0.4985,
          contactY: 0.646,
          pedestalWidth: 0.443,
          productScale: 0.26,
          surfaceRatio: 0.171,
          tilt: 0.155,
          horizon: 0.56,
        },
      },
    },
  },

  poses: {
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
    'https://www.rituals.com/es-es/collection/yozakura',
    'https://www.rituals.com/es-es/the-ritual-of-yozakura-body-cream-220ml-1118771.html',
  ],
}
