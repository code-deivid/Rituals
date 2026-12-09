import { packagingDisplayHeight } from '@/config/experience'
import type { Ritual } from '@/types/ritual'
import { GltfProduct } from './GltfProduct'
import type { ModelContext } from './modelContext'
import { ProceduralProduct } from './ProceduralProduct'
import type { ProductModel } from './ProductModel'

/**
 * Builds the model for a collection: its GLB when one is declared in the data,
 * otherwise the procedural model. A GLB that fails to load falls back to the
 * procedural model, so a missing file never leaves a hole in the carousel.
 *
 * `data`: the GLB already downloaded (or downloading) separately, so the
 * download never has to wait for the decoding of another model.
 */
export async function createProductModel(
  ritual: Ritual,
  context: ModelContext,
  data?: Promise<ArrayBuffer>,
): Promise<ProductModel> {
  if (ritual.model.glbUrl) {
    try {
      return await GltfProduct.load(
        ritual,
        ritual.model.glbUrl,
        packagingDisplayHeight[ritual.model.shape],
        context,
        data,
      )
    } catch (error) {
      console.warn(`[rituals] GLB for ${ritual.id} failed, using the procedural model.`, error)
    }
  }
  return ProceduralProduct.create(ritual, context)
}
