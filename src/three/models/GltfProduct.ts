import { Box3, Color, Group, Mesh, Vector3, type Material, type Object3D } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import type { RitualId } from '@/types/ritual'
import type { ProductModel } from './ProductModel'

/**
 * Adapter for products modelled in Blender and exported as GLB.
 *
 * Export guide (also in README.md):
 * - one object (or empty) named `lid` holding every lid mesh;
 * - everything else is treated as the body;
 * - label facing +Z, any scale: the model is normalised to 1 unit tall on load.
 */
export class GltfProduct implements ProductModel {
  readonly root = new Group()
  readonly heightFactor: number
  radiusRatio = 0.5

  private readonly turn = new Group()
  private lid: Object3D | null = null
  private lidRestY = 0
  /** Product heights per unit of the lid's parent space, measured once on load. */
  private lidUnit = 1
  private readonly tintable: { material: Material & { color?: Color }; base: Color }[] = []

  readonly id: RitualId

  constructor(id: RitualId, heightFactor = 1) {
    this.id = id
    this.heightFactor = heightFactor
    this.root.add(this.turn)
    this.root.name = `product-${id}`
  }

  static async load(id: RitualId, url: string, heightFactor = 1): Promise<GltfProduct> {
    const product = new GltfProduct(id, heightFactor)
    const gltf = await new GLTFLoader().loadAsync(url)
    product.adopt(gltf.scene)
    return product
  }

  private adopt(scene: Group): void {
    const box = new Box3().setFromObject(scene)
    const size = box.getSize(new Vector3())
    const center = box.getCenter(new Vector3())
    const scale = 1 / size.y
    scene.position.set(-center.x * scale, -center.y * scale, -center.z * scale)
    scene.scale.setScalar(scale)
    this.radiusRatio = (Math.max(size.x, size.z) / 2) * scale

    scene.traverse((node) => {
      if (node.name.toLowerCase() === 'lid' && !this.lid) this.lid = node
      if (node instanceof Mesh) {
        // Clone materials so dimming one product never dims another.
        const materials = (Array.isArray(node.material) ? node.material : [node.material]).map(
          (material: Material) => material.clone(),
        )
        node.material = Array.isArray(node.material) ? materials : materials[0]
        for (const material of materials as (Material & { color?: Color })[]) {
          if (material.color) this.tintable.push({ material, base: material.color.clone() })
        }
      }
    })
    this.lidRestY = this.lid?.position.y ?? 0
    // Measured before the scene joins the posed hierarchy, so only the
    // normalisation scale (and any authored scales) are included.
    scene.updateMatrixWorld(true)
    this.lidUnit = this.lid?.parent?.getWorldScale(new Vector3()).y ?? 1
    this.turn.add(scene)
  }

  setTurn(radians: number): void {
    this.turn.rotation.y = radians
  }

  setLidLift(amount: number): void {
    if (!this.lid) return
    this.lid.position.y = this.lidRestY + amount / (this.lidUnit || 1)
  }

  setPresence(value: number): void {
    for (const { material, base } of this.tintable) material.color?.copy(base).multiplyScalar(value)
  }

  setBaseGlow(): void {
    // GLB materials keep their authored emissive; the glow pool still lights them.
  }

  dispose(): void {
    this.root.removeFromParent()
    this.root.traverse((node) => {
      if (node instanceof Mesh) {
        node.geometry.dispose()
        const materials = Array.isArray(node.material) ? node.material : [node.material]
        for (const material of materials as Material[]) material.dispose()
      }
    })
  }
}
