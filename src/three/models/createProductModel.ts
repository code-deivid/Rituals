import { packagingDisplayHeight } from '@/config/experience'
import type { Ritual } from '@/types/ritual'
import { GltfProduct } from './GltfProduct'
import type { ModelContext } from './modelContext'
import { modelSources, textureVariant } from './modelSources'
import { ProceduralProduct } from './ProceduralProduct'
import type { ProductModel } from './ProductModel'

/**
 * The GLB files to try for a collection, in order (modelSources.ts): its
 * optimised KTX2 version first when the page uses them and the device can,
 * then its original. Empty without a GLB.
 */
export function productSources(ritual: Ritual, context: ModelContext): string[] {
  const url = ritual.model.glbUrl
  return url ? modelSources(url, textureVariant, context.ktx2?.usable ?? false) : []
}

/**
 * Builds the model for a collection: its GLB when one is declared in the data,
 * otherwise the procedural model. A file that fails to load falls back to the
 * next one (an optimised GLB to its original), and the last to the procedural
 * model, so a missing file never leaves a hole in the carousel.
 *
 * `fetchModel`: where the bytes of a file come from (ModelDownloads), so the
 * download never has to wait for the decoding of another model. Without it,
 * the file is downloaded here.
 */
export async function createProductModel(
  ritual: Ritual,
  context: ModelContext,
  fetchModel?: (url: string) => Promise<ArrayBuffer>,
): Promise<ProductModel> {
  for (const url of productSources(ritual, context)) {
    try {
      return await GltfProduct.load(
        ritual,
        url,
        packagingDisplayHeight[ritual.model.shape],
        context,
        fetchModel?.(url),
      )
    } catch (error) {
      console.warn(`[rituals] ${url} failed for ${ritual.id}, trying the next source.`, error)
    }
  }
  return ProceduralProduct.create(ritual, context)
}
