import type { Ritual, RitualId } from '@/types/ritual'

/**
 * Single source of truth for the eight collections.
 *
 * Ingredients and notes were checked against rituals.com product and collection
 * pages (and, where Rituals publishes no page, against authorised retailers). The
 * `sources` array of each entry lists where. Do not add cosmetic claims,
 * percentages or ingredients without a source.
 *
 * Colours are approximations taken from product photography and the art-direction
 * reference. They are provisional until checked against official packshots.
 */
export const rituals: readonly Ritual[] = [
  {
    id: 'sakura',
    name: 'The Ritual of Sakura',
    shortName: 'Sakura',
    summary: 'Leche de arroz y el aroma dulce y delicado de la flor de cerezo.',
    description:
      'Una colección inspirada en la flor de cerezo japonesa, que combina su aroma delicado con la leche de arroz.',
    ingredients: [
      { name: 'Flor de cerezo', note: 'Aroma dulce y delicado, con notas verdes y lácteas.' },
      { name: 'Leche de arroz', note: 'Ingrediente nutritivo que acompaña a la flor de cerezo.' },
    ],
    colors: { primary: '#E8D5D7', secondary: '#EEE8E1', light: '#F4C3CF', label: '#A0727E' },
    labelGlyph: '桜',
    model: { shape: 'jar', lidFinish: 'wood', glbUrl: null },
    textures: { label: null, lid: null, lidBump: null },
    fallbackImage: '/images/products/sakura.webp',
    officialUrl: 'https://www.rituals.com/en-us/collection/sakura',
    sources: ['https://www.rituals.com/en-us/collection/sakura'],
  },
  {
    id: 'yozakura',
    name: 'The Ritual of Yozakura',
    shortName: 'Yozakura',
    summary: 'Arroz negro y cerezo Yoshino, inspirados en los cerezos en flor bajo la noche.',
    description:
      'Yozakura es la contemplación nocturna de los cerezos en flor. La colección reúne el arroz negro y la flor del cerezo Yoshino.',
    ingredients: [
      { name: 'Arroz negro', note: 'Uno de los dos ingredientes que dan nombre a la colección.' },
      {
        name: 'Cerezo Yoshino',
        note: 'Extracto de la flor del cerezo Yoshino (Prunus yedoensis).',
      },
    ],
    colors: { primary: '#8B3A8C', secondary: '#4E2340', light: '#C150D8', label: '#F2E6EE' },
    labelGlyph: '夜桜',
    model: { shape: 'jar', lidFinish: 'wood', glbUrl: null },
    textures: { label: null, lid: null, lidBump: null },
    fallbackImage: '/images/products/yozakura.webp',
    officialUrl: 'https://www.rituals.com/en-gb/collection/yozakura',
    sources: [
      'https://www.rituals.com/en-gb/collection/yozakura',
      'https://www.rituals.com/en-us/mag/home-and-lifestyle/yozakura-explained-1IA1dK7tgkfB2b1jjOFllm',
    ],
  },
  {
    id: 'ayurveda',
    name: 'The Ritual of Ayurveda',
    shortName: 'Ayurveda',
    summary: 'Aceite de almendra dulce y el delicado aroma de la rosa de la India.',
    description:
      'Inspirada en la antigua filosofía india del Ayurveda, la colección une la rosa de la India y el aceite de almendra dulce.',
    ingredients: [
      { name: 'Rosa de la India', note: 'La nota floral que define la colección.' },
      { name: 'Aceite de almendra dulce', note: 'Aceite vegetal presente en toda la gama.' },
    ],
    colors: { primary: '#A81C1C', secondary: '#9A1A19', light: '#FF3B2F', label: '#E4C27E' },
    labelGlyph: null,
    model: { shape: 'jar', lidFinish: 'wood', glbUrl: null },
    textures: { label: null, lid: null, lidBump: null },
    fallbackImage: '/images/products/ayurveda.webp',
    officialUrl: 'https://www.rituals.com/en-gb/collection/ayurveda',
    sources: [
      'https://www.rituals.com/en-gb/collection/ayurveda',
      'https://www.rituals.com/collection-story-ayurveda.html',
    ],
  },
  {
    id: 'mehr',
    name: 'The Ritual of Mehr',
    shortName: 'Mehr',
    summary: 'Naranja dulce y madera de cedro, un aroma cítrico y cálido.',
    description:
      'Una colección construida alrededor del aroma vivo de la naranja dulce, equilibrado por la calidez de la madera de cedro.',
    ingredients: [
      { name: 'Naranja dulce', note: 'Procede de la piel de la naranja dulce.' },
      { name: 'Madera de cedro', note: 'Aporta la base amaderada de la fragancia.' },
    ],
    colors: { primary: '#DD7317', secondary: '#C9A253', light: '#FF8B1E', label: '#FFF3E2' },
    labelGlyph: null,
    model: { shape: 'jar', lidFinish: 'metal', glbUrl: null },
    textures: { label: null, lid: null, lidBump: null },
    fallbackImage: '/images/products/mehr.webp',
    officialUrl: 'https://www.rituals.com/en-gb/collection/mehr',
    sources: ['https://www.rituals.com/en-gb/collection/mehr'],
  },
  {
    id: 'karma',
    name: 'The Ritual of Karma',
    shortName: 'Karma',
    summary: 'Flor de loto y té blanco, con una fragancia fresca y floral.',
    description:
      'Inspirada en la antigua creencia hindú del karma, la colección invita a irradiar positividad y amabilidad.',
    ingredients: [
      { name: 'Flor de loto', note: 'Símbolo de pureza en la tradición hindú.' },
      { name: 'Té blanco', note: 'Aporta una fragancia fresca y floral.' },
    ],
    colors: { primary: '#5DB2B6', secondary: '#D9C3A1', light: '#46D6DE', label: '#F4FBFB' },
    labelGlyph: null,
    model: { shape: 'jar', lidFinish: 'wood', glbUrl: null },
    textures: { label: null, lid: null, lidBump: null },
    fallbackImage: '/images/products/karma.webp',
    officialUrl: 'https://www.rituals.com/en-gb/collection/karma/body-care',
    sources: ['https://www.rituals.com/en-gb/collection/karma/body-care'],
  },
  {
    id: 'jing',
    name: 'The Ritual of Jing',
    shortName: 'Jing',
    summary: 'Flor de loto y azufaifo, inspirados en el concepto chino de la calma.',
    description:
      'Jing representa la calma y la serenidad en la antigua tradición china. La colección une la flor de loto y el azufaifo.',
    ingredients: [
      { name: 'Flor de loto', note: 'El loto blanco es también un símbolo de paz.' },
      { name: 'Azufaifo', note: 'Sus semillas se emplean en la medicina tradicional china.' },
    ],
    colors: { primary: '#9FB89A', secondary: '#D6C29E', light: '#9EE0A6', label: '#F5F8F1' },
    labelGlyph: null,
    model: { shape: 'jar', lidFinish: 'wood', glbUrl: null },
    textures: { label: null, lid: null, lidBump: null },
    fallbackImage: '/images/products/jing.webp',
    officialUrl: 'https://www.rituals.com/en-us/collection/jing',
    sources: ['https://www.rituals.com/en-us/collection/jing'],
  },
  {
    id: 'hammam',
    name: 'The Ritual of Hammam',
    shortName: 'Hammam',
    summary: 'Eucalipto y aceite de argán, inspirados en las antiguas tradiciones del hammam.',
    description:
      'Una colección que parte de los antiguos rituales de limpieza del hammam, con eucalipto y aceite de argán.',
    ingredients: [
      { name: 'Eucalipto', note: 'La nota aromática principal de la colección.' },
      { name: 'Aceite de argán', note: 'Uno de los ingredientes de origen natural de la gama.' },
    ],
    colors: { primary: '#1B5C8C', secondary: '#5A3A25', light: '#2D8DFF', label: '#EAF2FA' },
    labelGlyph: null,
    model: { shape: 'jar', lidFinish: 'wood', glbUrl: null },
    textures: { label: null, lid: null, lidBump: null },
    fallbackImage: '/images/products/hammam.webp',
    officialUrl: 'https://www.rituals.com/en-gb/collection/hammam',
    sources: [
      'https://www.rituals.com/en-gb/collection/hammam',
      'https://www.rituals.com/en-us/collection-story-hammam.html',
    ],
  },
  {
    id: 'homme',
    name: 'Homme',
    shortName: 'Homme',
    summary: 'Madera de cedro y vitamina E, inspirados en los legendarios guerreros de Japón.',
    description:
      'Una línea de cuidado masculino inspirada en los guerreros de Japón, para quienes el aseo meticuloso era una forma de fortaleza.',
    ingredients: [
      { name: 'Madera de cedro', note: 'La nota amaderada que define la línea.' },
      { name: 'Vitamina E', note: 'Forma parte del complejo de la gama de ducha y cuerpo.' },
    ],
    colors: { primary: '#2A2B2E', secondary: '#141416', light: '#C9A46A', label: '#D8D2C6' },
    labelGlyph: null,
    model: { shape: 'flacon', lidFinish: 'matte', glbUrl: null },
    textures: { label: null, lid: null, lidBump: null },
    fallbackImage: '/images/products/homme.webp',
    officialUrl: 'https://www.rituals.com/en-gb/beauty/for-him/mens-face-care',
    sources: [
      'https://www.rituals.com/en-us/beauty/for-him/mens-face-care',
      'https://www.lookfantastic.com/brands/rituals/the-ritual-of-samurai.list',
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
