import optimizedModels from '@/data/optimizedModels.json'

/**
 * Which GLB files the products load (Phase 4.4).
 *
 * - `original`: the files exported from Blender (`public/models`), with PNG
 *   textures.
 * - `ktx2`: the optimised copies (`public/models/optimized`, written by
 *   `npm run optimize:models`), same scene with KTX2 / Basis Universal
 *   textures, for the collections that have one; the others keep their
 *   original. If an optimised file cannot be used (no compressed texture
 *   format on the device, download or transcoding error) the original is
 *   loaded instead.
 *
 * Production uses `DEFAULT_TEXTURE_VARIANT` (a build can override it with
 * `VITE_TEXTURES`, for A/B measurements). In development only, `?texturas=original`
 * or `?texturas=ktx2` picks one; the parameter is not read, nor present, in a
 * production bundle.
 *
 * With `ktx2`, every collection in the manifest uses its optimised file. A
 * subset can be compared (hybrid strategy): `?ktx2=amsterdam` in development
 * (comma-separated ids), `VITE_KTX2_MODELS=amsterdam` in a build.
 */
export type TextureVariant = 'original' | 'ktx2'

export const DEFAULT_TEXTURE_VARIANT: TextureVariant = 'original'

export interface OptimizedModel {
  /** The optimised file. */
  url: string
  /** The original it was made from. */
  source: string
  /** SHA-256 of the original when it was optimised (stale check: tests, --check). */
  sourceSha256: string
  /** Whether it has KTX2 textures (false: PNG textures, identical images merged). */
  ktx2: boolean
}

type Models = Readonly<Record<string, OptimizedModel>>

/** Every optimised file (src/data/optimizedModels.json, npm run optimize:models). */
export const OPTIMIZED_MODELS: Models = optimizedModels

/** The collections asked in the address (development comparison). */
export function askedKtx2Models(search: string): string | null {
  return new URLSearchParams(search).get('ktx2')
}

/** `models` restricted to the ids listed in `list` (comma-separated); all without a list. */
export function restrictModels(models: Models, list: unknown): Models {
  if (typeof list !== 'string' || list.trim() === '') return models
  const ids = new Set(list.split(',').map((id) => id.trim()))
  return Object.fromEntries(Object.entries(models).filter(([id]) => ids.has(id)))
}

/** The optimised files this page load may use. */
const ACTIVE_MODELS: Models = restrictModels(
  OPTIMIZED_MODELS,
  (import.meta.env.DEV && typeof location !== 'undefined'
    ? askedKtx2Models(location.search)
    : null) ?? import.meta.env.VITE_KTX2_MODELS,
)

function parse(value: unknown): TextureVariant | null {
  return value === 'original' || value === 'ktx2' ? value : null
}

/** The variant asked in the address (development comparison). */
export function askedTextureVariant(search: string): unknown {
  return new URLSearchParams(search).get('texturas')
}

export function resolveTextureVariant(asked: unknown, buildDefault?: unknown): TextureVariant {
  return parse(asked) ?? parse(buildDefault) ?? DEFAULT_TEXTURE_VARIANT
}

/** The variant of this page load. */
export const textureVariant: TextureVariant = resolveTextureVariant(
  import.meta.env.DEV && typeof location !== 'undefined'
    ? askedTextureVariant(location.search)
    : null,
  import.meta.env.VITE_TEXTURES,
)

/** The optimised version of `glbUrl`, if there is one. */
export function optimizedVersionOf(
  glbUrl: string,
  models: Models = ACTIVE_MODELS,
): OptimizedModel | null {
  return Object.values(models).find((model) => model.source === glbUrl) ?? null
}

/**
 * The files to try for a product, in order: the optimised one first when the
 * variant asks for it and the device can use it (KTX2 textures need a
 * compressed texture format), then the original.
 */
export function modelSources(
  glbUrl: string,
  variant: TextureVariant,
  ktx2Usable: boolean,
  models: Models = ACTIVE_MODELS,
): string[] {
  const optimized = variant === 'ktx2' ? optimizedVersionOf(glbUrl, models) : null
  return optimized && (ktx2Usable || !optimized.ktx2) ? [optimized.url, glbUrl] : [glbUrl]
}

/** True for a file with KTX2 textures (it needs the KTX2 loader). */
export function needsKtx2(url: string, models: Models = ACTIVE_MODELS): boolean {
  return Object.values(models).some((model) => model.url === url && model.ktx2)
}
