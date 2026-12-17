import type { RitualExperience } from '@/types/experience'
import { pedestalScene, sharedPoses, type SceneLook } from './pedestalScene'

/**
 * Amsterdam Collection — Dutch tulip and yuzu: a collaboration with the
 * Rijksmuseum, East meets West. Golden-hour light in a canal-house salon and a
 * glasshouse with Delft tiles (porcelain white, Delft blue, small gold).
 *
 * Every claim was checked on 15 December 2026 against the official pages in
 * `sources`:
 * - collection page: "La Amsterdam Collection, con tulipanes holandeses y yuzu,
 *   rinde homenaje a la conexión histórica entre Oriente y Occidente"; "combina
 *   tulipán holandés y yuzu en una perfumada fusión de culturas con un
 *   inolvidable aroma especiado y cítrico. El yuzu, procedente del este de
 *   Asia, es muy popular por sus propiedades nutritivas, mientras que su zumo
 *   también ayuda a relajarse";
 * - product page: "Disfruta de una piel suave y perfumada con esta crema
 *   corporal batida, con nuestro nutritivo complejo que retiene la hidratación
 *   y una mezcla fresca y vibrante de yuzu, tulipán, pimienta negra y sándalo";
 *   "Ofrece 48 horas de hidratación"; "Frasco de vidrio recargable"; "Complejo
 *   Moisture-Lock … aceite de cártamo fermentado, karité y aceite de baobab …
 *   ayuda a retener la hidratación, suavizar la piel y potenciar su
 *   elasticidad"; "esta intensa fórmula se funde sobre la piel de manera rápida
 *   y fácil, ofreciendo un acabado suave y no graso"; "se puede rellenar
 *   fácilmente con una de nuestras recargas cuando se agote".
 * - The page names the ingredient "Yuzu" (and describes it as "la fruta del
 *   yuzu chino (youzi)"): it does not say "japonés", so neither does this.
 *
 * There are no ingredient photographs yet (`image: null`, see ASSETS.md §6).
 */

const SIZE = { width: 3840, height: 2160 } as const

/**
 * Warm late sun through tall windows on white porcelain-like marble. The jar
 * is white too: the key stays a little under the picture's light and the rims
 * take a cool Delft blue, so its silhouette separates from the wall. Texts in
 * deep Delft blue, legible over the bright cream wall.
 */
const salon: SceneLook = {
  lighting: {
    exposure: 0.8,
    key: 1,
    keyTint: '#ffe4c4',
    rim: 0.95,
    rimTint: '#c4d3f2',
    accentIntensity: 0.03,
  },
  // Sun from the windows on the left: the shadow falls to the right.
  shadow: { opacity: 0.6, size: 1.25, offsetX: 0.22, offsetZ: 0.5 },
  palette: { text: '#1c2a4d', muted: '#26365c', accent: '#1f3669' },
  decorTone: { brightness: 0.98, saturate: 0.95, warmth: 0.06 },
  provisional: {
    wall: '#e8dccb',
    wallLight: '#f6ede0',
    table: '#b88a62',
    wood: '#e6dccd',
    beam: '#fff1dc',
  },
}

/** The glasshouse: the low sun behind the windows, on the right. */
const glasshouse: SceneLook = {
  ...salon,
  lighting: { ...salon.lighting, exposure: 0.82, rim: 1.05 },
  // Back-light from the right: the shadow comes forward and to the left.
  shadow: { opacity: 0.55, size: 1.25, offsetX: -0.18, offsetZ: 0.6 },
}

export const amsterdamExperience: RitualExperience = {
  ritualId: 'amsterdam',
  accent: '#2E4F8F',
  lighting: {
    accent: '#9DB6E8',
    accentIntensity: 0.3,
    key: 1,
    rim: 1.1,
    rimTint: '#dbe5ff',
    exposure: 0.9,
  },
  productAspect: 1,

  ingredientsIntro: {
    eyebrow: 'Ingredientes principales',
    title: 'Tulipán holandés y yuzu',
  },
  ingredients: [
    {
      name: 'Tulipán holandés',
      text: 'Se une al yuzu en una perfumada fusión de culturas, con un inolvidable aroma especiado y cítrico.',
      image: {
        src: '/images/ingredients/amsterdam/tulipan-holandes.webp',
        alt: 'Tulipan holandes',
      },
      tone: '#EADBC0',
    },
    {
      name: 'Yuzu',
      text: 'Procedente del este de Asia, es muy popular por sus propiedades nutritivas; su zumo también ayuda a relajarse.',
      image: {
        src: '/images/ingredients/amsterdam/yuzu.webp',
        alt: 'Yuzu',
      },
      tone: '#E6C44E',
    },
  ],

  properties: {
    eyebrow: 'Body Cream',
    title: 'Una piel suave y perfumada',
    text: 'Crema corporal batida con un nutritivo complejo que retiene la hidratación y una mezcla fresca y vibrante de yuzu, tulipán, pimienta negra y sándalo.',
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
    eyebrow: 'Amsterdam Collection',
    quote:
      'Tulipanes holandeses y yuzu rinden homenaje a la conexión histórica entre Oriente y Occidente.',
  },

  scenes: {
    // Zone 2: the marble pedestal at the left of the salon; the properties
    // read on the right, over the sunlit wall.
    properties: pedestalScene({
      src: '/images/scenes/amsterdam/scene-wide-2.webp',
      ...SIZE,
      // Measured on scene-wide-2.webp (3840 × 2160): top of the pedestal from
      // x 9.1 % to 46.7 %, back rim at y 70.9 %, front rim at 79.4 %.
      pedestal: {
        contactX: 0.279,
        contactY: 0.751,
        pedestalWidth: 0.376,
        surfaceRatio: 0.127,
        tilt: 0.115,
      },
      look: salon,
      scrim: { wide: 0, narrow: 0.6 },
      wide: { focusX: 0.5, focusY: 0.66, productScale: 0.42 },
      narrow: { focusX: 0.28, focusY: 0.64, centerPedestal: true, productScale: 0.27 },
    }),
    // Zone 3: the pedestal in the centre of the glasshouse.
    closing: pedestalScene({
      src: '/images/scenes/amsterdam/scene-wide.webp',
      ...SIZE,
      // Measured on scene-wide.webp: top from x 29.7 % to 69.5 %, back rim at
      // y 66.0 %, front rim at 74.3 %.
      pedestal: {
        contactX: 0.496,
        contactY: 0.7015,
        pedestalWidth: 0.398,
        surfaceRatio: 0.117,
        tilt: 0.105,
      },
      look: glasshouse,
      scrim: { wide: 0.55, narrow: 0.6 },
      wide: { focusX: 0.5, focusY: 0.62, productScale: 0.32 },
      narrow: { focusX: 0.5, focusY: 0.66, productScale: 0.27 },
    }),
  },

  poses: sharedPoses(),

  sources: [
    'https://www.rituals.com/es-es/collection/amsterdam',
    'https://www.rituals.com/es-es/amsterdam-collection-body-cream-220ml-1118766.html',
  ],
}
