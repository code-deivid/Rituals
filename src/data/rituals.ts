import { carouselScenes } from './carouselScenes'
import type { Ritual, RitualId } from '@/types/ritual'

/**
 * Single source of truth for the eight collections.
 *
 * Every collection is represented by one concrete product (`product`). Its key
 * ingredients and notes come from that product's official page on
 * rituals.com/es-es (checked on 5 December 2026, Amsterdam on 8 December 2026;
 * every URL answered 200).
 * `collectionIngredients` lists what the wider collection is built around when
 * it differs from the product. Do not add claims, percentages or ingredients
 * without an official source.
 *
 * Colours were measured on the art-direction reference (Ayurveda, Yozakura,
 * Mehr, Sakura, Hammam) and corrected for the lighting of the shot. Karma and
 * Jing do not appear in the reference: their colours are approximations until
 * official packshots are supplied (see ASSETS.md). Amsterdam's GLB carries its
 * own materials; its colours only drive the light and the procedural fallback.
 *
 * Textures: set a path (relative to /public) once the file exists. While a field
 * is `null` no request is made and the procedural fallback is drawn.
 */
export const rituals: readonly Ritual[] = [
  {
    id: 'sakura',
    carouselScene: carouselScenes.sakura ?? null,
    name: 'The Ritual of Sakura',
    shortName: 'Sakura',
    summary: 'Leche de arroz relajante y el dulce aroma de la flor de cerezo.',
    description:
      'Las flores del cerezo son símbolo de renovación y pureza en la cultura japonesa. La colección las une a la leche de arroz.',
    product: {
      name: 'The Ritual of Sakura Body Cream',
      type: 'Crema corporal batida',
      volume: '220 ml',
      url: 'https://www.rituals.com/es-es/the-ritual-of-sakura-body-cream-220ml-1118773.html',
    },
    ingredients: [
      {
        name: 'Flor de cerezo',
        note: 'Símbolo de renovación y pureza en Japón, preciada por su aroma suave y floral.',
      },
      {
        name: 'Leche de arroz',
        note: 'En Asia, el arroz es símbolo de abundancia, felicidad y fertilidad.',
      },
    ],
    collectionIngredients: ['Flor de cerezo', 'Leche de arroz'],
    colors: { primary: '#D8C4C1', secondary: '#F2F0EC', light: '#F4C3CF', label: '#9C6F78' },
    labelGlyph: '桜',
    // Final model modelled in Blender; the procedural jar is only the fallback.
    model: { shape: 'cream-jar', lidFinish: 'wood', glbUrl: '/models/sakura-final.glb' },
    textures: { label: null, lid: null, lidBump: null },
    fallbackImage: null,
    officialUrl: 'https://www.rituals.com/es-es/collection/sakura',
    sources: [
      'https://www.rituals.com/es-es/collection/sakura',
      'https://www.rituals.com/es-es/the-ritual-of-sakura-body-cream-220ml-1118773.html',
    ],
  },
  {
    id: 'yozakura',
    carouselScene: carouselScenes.yozakura ?? null,
    name: 'The Ritual of Yozakura',
    shortName: 'Yozakura',
    summary: 'El aroma etéreo de la cereza Yoshino y el arroz negro.',
    description:
      'Yozakura es la contemplación nocturna de los cerezos en flor. La colección reúne el arroz negro y la cereza Yoshino.',
    product: {
      name: 'The Ritual of Yozakura Body Cream',
      type: 'Crema corporal batida',
      volume: '220 ml',
      url: 'https://www.rituals.com/es-es/the-ritual-of-yozakura-body-cream-220ml-1118771.html',
    },
    ingredients: [
      { name: 'Arroz negro', note: 'Conocido por su poder antioxidante.' },
      { name: 'Cereza Yoshino', note: 'Extraída de las flores del cerezo Yoshino.' },
    ],
    collectionIngredients: ['Arroz negro', 'Cereza Yoshino'],
    colors: { primary: '#93307E', secondary: '#6A2C45', light: '#C150D8', label: '#F2E6EE' },
    labelGlyph: '夜桜',
    // Final model modelled in Blender (the file name is spelled "yozkura").
    model: { shape: 'cream-jar', lidFinish: 'wood', glbUrl: '/models/yozkura-final.glb' },
    textures: { label: null, lid: null, lidBump: null },
    fallbackImage: null,
    officialUrl: 'https://www.rituals.com/es-es/collection/yozakura',
    sources: [
      'https://www.rituals.com/es-es/collection/yozakura',
      'https://www.rituals.com/es-es/the-ritual-of-yozakura-body-cream-220ml-1118771.html',
    ],
  },
  {
    id: 'ayurveda',
    carouselScene: carouselScenes.ayurveda ?? null,
    name: 'The Ritual of Ayurveda',
    shortName: 'Ayurveda',
    summary: 'Aceite de almendra dulce y el delicado aroma de la rosa de la India.',
    description:
      'Inspirada en la antigua filosofía india del Ayurveda, la colección une la rosa de la India y el aceite de almendra dulce.',
    product: {
      name: 'The Ritual of Ayurveda Body Cream',
      type: 'Crema corporal batida',
      volume: '220 ml',
      url: 'https://www.rituals.com/es-es/the-ritual-of-ayurveda-body-cream-220ml-1118767.html',
    },
    ingredients: [
      {
        name: 'Rosa de la India',
        note: 'Símbolo universal de pureza y amor, conocida por su aroma dulce y delicado.',
      },
      {
        name: 'Aceite de almendra dulce',
        note: 'Aceite aromático rico en omegas y vitaminas, suave y nutritivo.',
      },
    ],
    collectionIngredients: ['Rosa de la India', 'Aceite de almendra dulce'],
    colors: { primary: '#B3383A', secondary: '#D21C20', light: '#FF3B2F', label: '#E7C27F' },
    labelGlyph: null,
    // Final model modelled in Blender; the procedural jar is only the fallback.
    model: { shape: 'cream-jar', lidFinish: 'wood', glbUrl: '/models/ayurveda-final.glb' },
    textures: { label: null, lid: null, lidBump: null },
    fallbackImage: null,
    officialUrl: 'https://www.rituals.com/es-es/collection/ayurveda',
    sources: [
      'https://www.rituals.com/es-es/collection/ayurveda',
      'https://www.rituals.com/es-es/the-ritual-of-ayurveda-body-cream-220ml-1118767.html',
    ],
  },
  {
    id: 'mehr',
    carouselScene: carouselScenes.mehr ?? null,
    name: 'The Ritual of Mehr',
    shortName: 'Mehr',
    summary: 'Revitalizante naranja dulce y relajante madera de cedro.',
    description:
      'Una colección construida alrededor del aroma vivo de la naranja dulce, equilibrado por la calidez de la madera de cedro.',
    product: {
      name: 'The Ritual of Mehr Body Cream',
      type: 'Crema corporal batida',
      volume: '220 ml',
      url: 'https://www.rituals.com/es-es/the-ritual-of-mehr-body-cream-220ml-1121191.html',
    },
    ingredients: [
      { name: 'Madera de cedro', note: 'Su aceite es conocido por calmar el cuerpo y la mente.' },
      {
        name: 'Naranja dulce',
        note: 'Su olor dulce, fresco y chispeante estimula la energía y el buen humor.',
      },
    ],
    collectionIngredients: ['Naranja dulce', 'Madera de cedro'],
    colors: { primary: '#DC7230', secondary: '#D8B56E', light: '#FF8B1E', label: '#FFF3E2' },
    labelGlyph: null,
    // Final model modelled in Blender; the procedural jar is only the fallback.
    model: { shape: 'cream-jar', lidFinish: 'metal', glbUrl: '/models/mehr-final.glb' },
    textures: { label: null, lid: null, lidBump: null },
    fallbackImage: null,
    officialUrl: 'https://www.rituals.com/es-es/collection/mehr',
    sources: [
      'https://www.rituals.com/es-es/collection/mehr',
      'https://www.rituals.com/es-es/the-ritual-of-mehr-body-cream-220ml-1121191.html',
    ],
  },
  {
    id: 'karma',
    carouselScene: carouselScenes.karma ?? null,
    name: 'The Ritual of Karma',
    shortName: 'Karma',
    summary: 'Flor de loto y té blanco, con una fragancia fresca y ligeramente floral.',
    description:
      'Inspirada en la antigua creencia hindú del karma, la colección invita a irradiar positividad y amabilidad.',
    product: {
      name: 'The Ritual of Karma Body Cream',
      type: 'Crema corporal intensa',
      volume: '220 ml',
      url: 'https://www.rituals.com/es-es/the-ritual-of-karma-body-cream-220ml-1118770.html',
    },
    ingredients: [
      {
        name: 'Té blanco',
        note: 'Té no oxidado que aporta una fragancia herbácea, fresca y limpia.',
      },
      {
        name: 'Flor de loto',
        note: 'Símbolo de la pureza, la belleza y la sabiduría.',
      },
    ],
    collectionIngredients: ['Flor de loto', 'Té blanco'],
    colors: { primary: '#5DB2B6', secondary: '#D9C3A1', light: '#46D6DE', label: '#F4FBFB' },
    labelGlyph: null,
    // Final model modelled in Blender; the procedural jar is only the fallback.
    model: { shape: 'cream-jar', lidFinish: 'wood', glbUrl: '/models/karma-final.glb' },
    textures: { label: null, lid: null, lidBump: null },
    fallbackImage: null,
    officialUrl: 'https://www.rituals.com/es-es/collection/karma',
    sources: [
      'https://www.rituals.com/es-es/collection/karma',
      'https://www.rituals.com/es-es/the-ritual-of-karma-body-cream-220ml-1118770.html',
    ],
  },
  {
    id: 'jing',
    carouselScene: carouselScenes.jing ?? null,
    name: 'The Ritual of Jing',
    shortName: 'Jing',
    summary: 'Relajante jínjol y el aroma floral de la flor de loto.',
    description:
      'Jing representa la calma y la serenidad en la antigua tradición china. La colección une la flor de loto y el jínjol.',
    product: {
      name: 'The Ritual of Jing Body Cream',
      type: 'Crema corporal batida',
      volume: '220 ml',
      url: 'https://www.rituals.com/es-es/the-ritual-of-jing-body-cream-220ml-1118769.html',
    },
    ingredients: [
      { name: 'Flor de loto', note: 'Símbolo de la pureza, la belleza y la sabiduría.' },
      {
        name: 'Jínjol',
        note: 'En la medicina tradicional china se emplea para favorecer un estado de calma.',
      },
    ],
    collectionIngredients: ['Flor de loto', 'Jínjol'],
    colors: { primary: '#9FB89A', secondary: '#D6C29E', light: '#9EE0A6', label: '#F5F8F1' },
    labelGlyph: null,
    // Final model modelled in Blender; the procedural jar is only the fallback.
    model: { shape: 'cream-jar', lidFinish: 'wood', glbUrl: '/models/jing-final.glb' },
    textures: { label: null, lid: null, lidBump: null },
    fallbackImage: null,
    officialUrl: 'https://www.rituals.com/es-es/collection/jing',
    sources: [
      'https://www.rituals.com/es-es/collection/jing',
      'https://www.rituals.com/es-es/the-ritual-of-jing-body-cream-220ml-1118769.html',
    ],
  },
  {
    id: 'hammam',
    carouselScene: carouselScenes.hammam ?? null,
    name: 'The Ritual of Hammam',
    shortName: 'Hammam',
    summary: 'Refrescante eucalipto y nutritivo aceite de argán, como en un verdadero hamán.',
    description:
      'Una colección que parte de las tradiciones de limpieza más antiguas, con aceite de argán, eucalipto y romero.',
    product: {
      name: 'The Ritual of Hammam Body Cream',
      type: 'Crema corporal batida',
      volume: '220 ml',
      url: 'https://www.rituals.com/es-es/the-ritual-of-hammam-body-cream-220ml-1118768.html',
    },
    ingredients: [
      {
        name: 'Aceite de argán',
        note: 'Procede de uno de los árboles más antiguos del mundo, que solo crece en el suroeste de Marruecos.',
      },
      { name: 'Eucalipto', note: 'Árbol aromático cuyo aceite es famoso por su aroma fresco.' },
    ],
    // The collection page adds rosemary; the body cream itself lists argan and eucalyptus.
    collectionIngredients: ['Aceite de argán', 'Eucalipto', 'Romero'],
    colors: { primary: '#1D5884', secondary: '#9A7562', light: '#2D8DFF', label: '#EAF2FA' },
    labelGlyph: null,
    // Final model modelled in Blender; the procedural jar is only the fallback.
    model: { shape: 'cream-jar', lidFinish: 'wood', glbUrl: '/models/hammam-final.glb' },
    textures: { label: null, lid: null, lidBump: null },
    fallbackImage: null,
    officialUrl: 'https://www.rituals.com/es-es/collection/hammam',
    sources: [
      'https://www.rituals.com/es-es/collection/hammam',
      'https://www.rituals.com/es-es/the-ritual-of-hammam-body-cream-220ml-1118768.html',
    ],
  },
  {
    id: 'amsterdam',
    carouselScene: carouselScenes.amsterdam ?? null,
    name: 'Amsterdam Collection',
    // Shown in full in the carousel, as Rituals names it.
    shortName: 'Amsterdam Collection',
    summary: 'Tulipán holandés y yuzu en una perfumada fusión de culturas.',
    description:
      'Una colección exclusiva creada con el Rijksmuseum de Ámsterdam: tulipanes holandeses y yuzu rinden homenaje a la conexión histórica entre Oriente y Occidente.',
    product: {
      // The page title reads "Amsterdam Collection Body Cream"; its description
      // calls it a whipped body cream ("crema corporal batida").
      name: 'Amsterdam Collection Body Cream',
      type: 'Crema corporal batida',
      volume: '220 ml',
      url: 'https://www.rituals.com/es-es/amsterdam-collection-body-cream-220ml-1118766.html',
    },
    ingredients: [
      {
        name: 'Tulipán holandés',
        note: 'Se une al yuzu en una perfumada fusión de culturas entre Oriente y Occidente.',
      },
      {
        name: 'Yuzu',
        note: 'Procedente del este de Asia, es muy popular por sus propiedades nutritivas.',
      },
    ],
    collectionIngredients: ['Tulipán holandés', 'Yuzu'],
    // White jar, blue print, gold lid; neutral white light so the blue stays true.
    colors: { primary: '#F2F1EE', secondary: '#C8A66A', light: '#FFFFFF', label: '#2E4F8F' },
    labelGlyph: null,
    // Final model modelled in Blender; the procedural jar is only the fallback.
    // The white jar takes far more light than the coloured ones: a lower gain
    // keeps the white from blowing out and the blue print from turning lilac.
    model: {
      shape: 'cream-jar',
      lidFinish: 'metal',
      glbUrl: '/models/amsterdam-final.glb',
      exposure: 0.78,
    },
    textures: { label: null, lid: null, lidBump: null },
    fallbackImage: null,
    officialUrl: 'https://www.rituals.com/es-es/collection/amsterdam',
    sources: [
      'https://www.rituals.com/es-es/collection/amsterdam',
      'https://www.rituals.com/es-es/amsterdam-collection-body-cream-220ml-1118766.html',
    ],
  },
]

/** The carousel opens on Ayurveda to match the art-direction reference. */
export const INITIAL_RITUAL_ID: RitualId = 'ayurveda'

export function getRitualIndex(id: RitualId): number {
  return rituals.findIndex((ritual) => ritual.id === id)
}

export function getRitualAt(index: number): Ritual {
  const count = rituals.length
  const ritual = rituals[((index % count) + count) % count]
  if (!ritual) throw new Error(`No ritual at index ${index}`)
  return ritual
}
