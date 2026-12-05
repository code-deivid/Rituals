import { Group, Mesh } from 'three'
import type { Ritual } from '@/types/ritual'
import { getProductGeometry } from '../geometry/productGeometry'
import { createLabelTexture } from '../materials/labelTexture'
import { createProductMaterials, type ProductMaterials } from '../materials/productMaterials'
import type { ProductModel } from './ProductModel'

/**
 * Lathe-built stand-in for a real packshot model.
 *
 * Hierarchy: root (pose) → turn (Y spin) → body, label band, lid group (lift).
 */
export class ProceduralProduct implements ProductModel {
  readonly id
  readonly root = new Group()
  readonly heightFactor: number
  readonly radiusRatio: number

  private readonly turn = new Group()
  private readonly lidGroup = new Group()
  private readonly materials: ProductMaterials

  constructor(ritual: Ritual, anisotropy: number) {
    this.id = ritual.id
    const geometry = getProductGeometry(ritual.model.shape)
    this.heightFactor = ritual.model.shape === 'flacon' ? 1.32 : 1
    this.radiusRatio = geometry.profiles.maxRadius

    this.materials = createProductMaterials(ritual, anisotropy)
    this.materials.setLabelMap(createLabelTexture(ritual, geometry.profiles, anisotropy))

    const body = new Mesh(geometry.body, this.materials.body)
    const label = new Mesh(geometry.label, this.materials.label)
    label.renderOrder = 1
    const lid = new Mesh(geometry.lid, this.materials.lid)

    this.lidGroup.add(lid)
    this.turn.add(body, label, this.lidGroup)
    this.root.add(this.turn)
    this.root.name = `product-${ritual.id}`
  }

  setTurn(radians: number): void {
    this.turn.rotation.y = radians
  }

  setLidLift(amount: number): void {
    this.lidGroup.position.y = amount
  }

  setPresence(value: number): void {
    this.materials.setPresence(value)
  }

  setBaseGlow(value: number): void {
    this.materials.setBaseGlow(value)
  }

  dispose(): void {
    this.root.removeFromParent()
    // Geometry and lid textures are shared and released by the carousel.
    this.materials.dispose()
  }
}
