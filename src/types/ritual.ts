export type RitualId =
  'sakura' | 'yozakura' | 'ayurveda' | 'mehr' | 'karma' | 'jing' | 'hammam' | 'homme'

/** Packaging silhouettes the procedural modeller knows how to build. */
export type PackagingShape = 'jar' | 'flacon'

/** Surface treatment of the lid or cap. */
export type LidFinish = 'wood' | 'metal' | 'matte'

export interface Ingredient {
  name: string
  /** Short, sourced note. Never a cosmetic claim we cannot attribute. */
  note: string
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

export interface RitualModel {
  shape: PackagingShape
  lidFinish: LidFinish
  /** Path to a GLB in /public/models. `null` means the procedural model is used. */
  glbUrl: string | null
}

export interface RitualTextures {
  /** Pre-rendered label texture. `null` means the label is drawn at runtime (provisional). */
  label: string | null
  /** Colour map for the lid. `null` means a procedural grain is generated (provisional). */
  lid: string | null
  /** Height map for the lid relief. `null` means it is derived from the procedural grain. */
  lidBump: string | null
}

export interface Ritual {
  id: RitualId
  name: string
  shortName: string
  /** One sentence shown under the active product in the carousel. */
  summary: string
  /** Longer editorial description for detail views. */
  description: string
  ingredients: Ingredient[]
  colors: RitualColors
  /** Optional characters printed on the label (for example 桜). */
  labelGlyph: string | null
  model: RitualModel
  textures: RitualTextures
  /** Still image used when WebGL is not available. */
  fallbackImage: string
  officialUrl: string
  /** Where the ingredient information was checked. */
  sources: string[]
}
