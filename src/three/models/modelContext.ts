import type { Ritual } from '@/types/ritual'
import type { SharedTextureCache } from '../materials/sharedTextures'
import type { Ktx2Textures } from './ktx2Textures'
import type { TextureLibrary, TextureRequest } from '../materials/textureLibrary'

/** What a model needs from the stage to build itself. */
export interface ModelContext {
  anisotropy: number
  textures: TextureLibrary
  /** Identical GLB textures, shared between products (see SharedTextureCache). */
  sharedTextures?: SharedTextureCache
  /** KTX2 textures of the optimised GLB files (Phase 4.4). */
  ktx2?: Ktx2Textures
}

export interface ExternalTextureRequests {
  label: TextureRequest | null
  lid: TextureRequest | null
  lidBump: TextureRequest | null
}

/**
 * Turns the optional paths of a collection into texture requests. `null` paths
 * stay `null`: files that do not exist yet are never requested.
 */
export function externalTextureRequests(ritual: Ritual): ExternalTextureRequests {
  const { label, lid, lidBump } = ritual.textures
  return {
    label: label ? { url: label, role: 'color' } : null,
    lid: lid ? { url: lid, role: 'color', repeatX: true } : null,
    lidBump: lidBump ? { url: lidBump, role: 'data', repeatX: true } : null,
  }
}
