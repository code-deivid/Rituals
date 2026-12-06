import { Group, Mesh, type Texture } from 'three'
import { packagingDisplayHeight } from '@/config/experience'
import type { Ritual } from '@/types/ritual'
import { getProductGeometry, type ProductGeometry } from '../geometry/productGeometry'
import { labelTextureSize } from '../geometry/profiles'
import { createLabelTexture } from '../materials/labelTexture'
import { createProductMaterials, type ProductMaterials } from '../materials/productMaterials'
import {
  externalTextureRequests,
  type ExternalTextureRequests,
  type ModelContext,
} from './modelContext'
import type { ProductModel } from './ProductModel'

/**
 * Lathe-built model of a real Rituals packaging.
 *
 * Hierarchy: root (pose) → turn (Y spin) → body, label band, lid group (lift).
 *
 * External textures declared in the collection data are loaded first; any that
 * is missing or fails falls back to its procedural counterpart.
 */
export class ProceduralProduct implements ProductModel {
  readonly id
  readonly root = new Group()
  readonly heightFactor: number
  readonly radiusRatio: number

  private readonly turn = new Group()
  private readonly lidGroup = new Group()
  private readonly materials: ProductMaterials
  private readonly context: ModelContext
  private readonly requests: ExternalTextureRequests

  private constructor(
    ritual: Ritual,
    geometry: ProductGeometry,
    context: ModelContext,
    requests: ExternalTextureRequests,
    external: { label: Texture | null; lid: Texture | null; lidBump: Texture | null },
  ) {
    this.id = ritual.id
    this.context = context
    this.requests = requests
    this.heightFactor = packagingDisplayHeight[ritual.model.shape]
    this.radiusRatio = geometry.profiles.maxRadius

    this.materials = createProductMaterials(ritual, context.anisotropy, external)
    if (external.label) {
      warnOnAspectMismatch(ritual, geometry, external.label)
      this.materials.setLabelMap(external.label, false)
    } else {
      this.materials.setLabelMap(
        createLabelTexture(ritual, geometry.profiles, context.anisotropy),
        true,
      )
    }

    const body = new Mesh(geometry.body, this.materials.body)
    const label = new Mesh(geometry.label, this.materials.label)
    label.renderOrder = 1
    const lid = new Mesh(geometry.lid, this.materials.lid)

    this.lidGroup.add(lid)
    this.turn.add(body, label, this.lidGroup)
    this.root.add(this.turn)
    this.root.name = `product-${ritual.id}`
  }

  static async create(ritual: Ritual, context: ModelContext): Promise<ProceduralProduct> {
    const geometry = getProductGeometry(ritual.model)
    const requests = externalTextureRequests(ritual)
    const [label, lid, lidBump] = await Promise.all([
      context.textures.acquire(requests.label),
      context.textures.acquire(requests.lid),
      context.textures.acquire(requests.lidBump),
    ])
    return new ProceduralProduct(ritual, geometry, context, requests, { label, lid, lidBump })
  }

  setTurn(radians: number): void {
    this.turn.rotation.y = radians
  }

  setLidLift(amount: number): void {
    this.lidGroup.position.y = amount
  }

  setLidTilt(radians: number): void {
    this.lidGroup.rotation.x = radians
  }

  setPresence(value: number): void {
    this.materials.setPresence(value)
  }

  setBaseGlow(value: number): void {
    this.materials.setBaseGlow(value)
  }

  dispose(): void {
    this.root.removeFromParent()
    // Geometry and procedural lid textures are shared and released by the stage;
    // external files go back to the library, which frees them when unused.
    this.materials.dispose()
    this.context.textures.release(this.requests.label)
    this.context.textures.release(this.requests.lid)
    this.context.textures.release(this.requests.lidBump)
  }
}

function warnOnAspectMismatch(ritual: Ritual, geometry: ProductGeometry, texture: Texture): void {
  if (!import.meta.env.DEV) return
  const image = texture.image as { width?: number; height?: number } | undefined
  if (!image?.width || !image.height) return
  const expected = labelTextureSize(geometry.profiles, image.width)
  if (Math.abs(expected.height - image.height) / expected.height > 0.03) {
    console.warn(
      `[rituals] Label for ${ritual.id} is ${image.width}×${image.height}px; ` +
        `the label band expects ${expected.width}×${expected.height}px. It will be stretched.`,
    )
  }
}
