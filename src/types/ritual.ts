import type { CarouselScene } from './carousel'
import type { PackagingModel } from './packaging'

export type { PackagingShape } from './packaging'

export type RitualId =
  'sakura' | 'yozakura' | 'ayurveda' | 'mehr' | 'karma' | 'jing' | 'hammam' | 'amsterdam'

/** Surface treatment of the lid or cap. */
export type LidFinish = 'wood' | 'metal'

export interface Ingredient {
  /** Name exactly as Rituals publishes it for the product. */
  name: string
  /** Short note drawn from the official ingredient description. */
  note: string
}

/** The concrete product each collection is represented by. */
export interface ReferenceProduct {
  /** Official product name. */
  name: string
  /** Product type in Spanish, as on rituals.com/es-es. */
  type: string
  volume: string
  url: string
}

export interface RitualColors {
  /** Body colour of the packaging. */
  primary: string
  /** Lid / cap base colour. */
  secondary: string
  /** Colour of the light pool and accent light under the product. */
  light: string
  /** Colour of the print on the label. */
  label: string
}

export type RitualModel = PackagingModel & {
  lidFinish: LidFinish
  /** Path to a GLB in /public/models. `null` means the procedural model is used. */
  glbUrl: string | null
  /**
   * Optional gain on the GLB's body and label colours (default 1; the lid is
   * left as authored). Keeps a white
   * packaging from blowing out under the studio light, so its print keeps its
   * hue; the file itself is never changed.
   */
  exposure?: number
}

/**
 * Optional image files in /public/textures. `null` means the file does not exist
 * yet: no request is made and the procedural fallback is used directly.
 */
export interface RitualTextures {
  /** Transparent print artwork for the label band (sRGB). */
  label: string | null
  /** Colour map of the lid or cap (sRGB). */
  lid: string | null
  /** Height map of the lid relief (linear, greyscale). */
  lidBump: string | null
}

export interface Ritual {
  id: RitualId
  /**
   * Photographic setting on the home carousel (photograph with its pedestal).
   * `null`: the night-black studio with the coloured light pool.
   */
  carouselScene: CarouselScene | null
  name: string
  shortName: string
  /** One sentence shown under the active product in the carousel. */
  summary: string
  /** Longer editorial description for detail views. */
  description: string
  product: ReferenceProduct
  /** Key ingredients of the reference product. */
  ingredients: Ingredient[]
  /**
   * Ingredients the collection as a whole is built around, when they differ from
   * the reference product (for example rosemary in Hammam).
   */
  collectionIngredients: string[]
  colors: RitualColors
  /** Optional characters printed on the label (for example 桜). */
  labelGlyph: string | null
  model: RitualModel
  textures: RitualTextures
  /** Still image used when WebGL is not available. `null` until supplied. */
  fallbackImage: string | null
  officialUrl: string
  /** Where the information was checked. */
  sources: string[]
}
