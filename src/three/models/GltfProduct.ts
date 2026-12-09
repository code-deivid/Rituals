import {
  Box3,
  Color,
  Group,
  LoaderUtils,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Texture,
  Vector3,
  type BufferGeometry,
  type Material,
  type Object3D,
} from 'three'
import { GLTFLoader, type GLTFParser } from 'three/addons/loaders/GLTFLoader.js'
import type { Ritual, RitualId } from '@/types/ritual'
import {
  externalTextureRequests,
  type ExternalTextureRequests,
  type ModelContext,
} from './modelContext'
import { measureSince } from '@/utils/perfMarks'
import { needsKtx2 } from './modelSources'
import type { ProductModel } from './ProductModel'
import {
  closeBitmap,
  digestBytes,
  textureKey,
  type SharedTextureCache,
} from '../materials/sharedTextures'

/**
 * True when `name` is `part` or a Blender duplicate of it: `lid`, `lid.001`, and
 * `lid001` (GLTFLoader strips the dots from node names, not from material names).
 */
export function isPartName(name: string, part: 'lid' | 'label'): boolean {
  const lower = name.toLowerCase()
  if (!lower.startsWith(part)) return false
  return /^(?:\.?\d+)?$/.test(lower.slice(part.length))
}

/** Every texture a material references (map, normalMap, roughnessMap…). */
function texturesOf(material: Material): Texture[] {
  return Object.values(material).filter((value): value is Texture => value instanceof Texture)
}

/**
 * Adapter for products modelled in Blender and exported as GLB.
 *
 * Export guide (also in README.md):
 * - the lid: objects (or empties) named `lid`; Blender duplicates such as
 *   `lid.001` are accepted, and sibling lids (`lid` + `lid.001`) lift
 *   together, as are `label.003` materials;
 * - everything else is treated as the body;
 * - any position, scale or yaw: on load the model is pivoted on the axis of the
 *   body, turned so the meshes using a material named `label` face the camera
 *   (+Z), and normalised to 1 unit tall with its base at -0.5. The source file
 *   is never modified;
 * - the materials are used as authored (colours, embedded textures, roughness,
 *   metalness, normal maps, clearcoat, second UV set): nothing is recoloured;
 * - optional: a material named `label` receives `textures.label`, and a
 *   material named `lid` receives `textures.lid` / `textures.lidBump`, so a
 *   GLB can share the artwork files used by the procedural model. Only when
 *   those fields are set in rituals.ts; with `null` the GLB is untouched.
 */
export class GltfProduct implements ProductModel {
  readonly root = new Group()
  readonly heightFactor: number
  radiusRatio = 0.5

  private readonly turn = new Group()
  /** Topmost lid nodes, each with its rest height. */
  private readonly lids: { node: Object3D; restY: number }[] = []
  /** Product heights per unit of the lid's parent space, measured once on load. */
  private lidUnit = 1
  private readonly tintable: {
    material: Material & { color?: Color }
    base: Color
    /** `exposure` for the body and label; the lid keeps its authored finish. */
    gain: number
  }[] = []
  /** Reflective materials, dimmed with presence like the procedural ones. */
  private readonly reflective: { material: MeshStandardMaterial; clearcoat: number }[] = []

  readonly id: RitualId

  /** Gain on the authored colours (`model.exposure`). */
  private readonly exposure: number

  constructor(id: RitualId, heightFactor = 1, exposure = 1) {
    this.id = id
    this.heightFactor = heightFactor
    this.exposure = exposure
    this.root.add(this.turn)
    this.root.name = `product-${id}`
  }

  private context: ModelContext | null = null
  private requests: ExternalTextureRequests | null = null
  /** glTF UVs are not flipped: the shared textures are cloned with flipY off. */
  private readonly clonedTextures: Texture[] = []
  /** Shared textures this product uses, once per use (each is released once). */
  private readonly sharedUses: Texture[] = []

  /**
   * Builds the product from its GLB. `data` is the file already downloaded
   * (ModelDownloads); without it the file is downloaded here.
   */
  static async load(
    ritual: Ritual,
    url: string,
    heightFactor: number,
    context: ModelContext,
    data?: Promise<ArrayBuffer>,
  ): Promise<GltfProduct> {
    const product = new GltfProduct(ritual.id, heightFactor, ritual.model.exposure)
    const loader = new GLTFLoader()
    // KTX2 textures (optimised files): the world's single KTX2 loader, its
    // transcoder ready first (if it cannot be downloaded, this file fails and
    // the original is loaded instead).
    const ktx2 = needsKtx2(url)
    if (ktx2) {
      if (!context.ktx2?.usable) throw new Error('No compressed texture format for KTX2.')
      const ktx2Loader = await context.ktx2.loader()
      await ktx2Loader.init()
      loader.setKTX2Loader(ktx2Loader)
    }
    const bytes = data ? await data : null
    const parsing = performance.now()
    const gltf = bytes
      ? await loader.parseAsync(bytes, LoaderUtils.extractUrlBase(url))
      : await loader.loadAsync(url)
    // Decoding the GLB and its textures (KTX2: transcoding included).
    measureSince(`parse:${ritual.id}`, parsing)
    // GLTFLoader leaves a texture it could not decode out (only a console
    // error): a KTX2 file missing any is rejected, so the original is loaded.
    if (ktx2 && (await gltf.parser.getDependencies('texture')).some((texture) => !texture))
      throw new Error('KTX2 textures could not be transcoded.')
    product.adopt(gltf.scene, context.anisotropy)
    if (context.sharedTextures) await product.shareTextures(gltf.parser, context.sharedTextures)

    const requests = externalTextureRequests(ritual)
    product.context = context
    product.requests = requests
    const [label, lid, lidBump] = await Promise.all([
      context.textures.acquire(requests.label),
      context.textures.acquire(requests.lid),
      context.textures.acquire(requests.lidBump),
    ])
    product.applyExternalTextures({ label, lid, lidBump })
    return product
  }

  /**
   * Replaces each embedded texture by the identical one another product
   * already uses, if any (same image bytes and same parameters). Textures that
   * cannot be identified with certainty (no embedded image, extensions other than
   * KHR_texture_basisu, a UV channel clone) are left as they are: they stay this
   * product's own. KTX2 images are identified by their KTX2 bytes.
   */
  private async shareTextures(parser: GLTFParser, cache: SharedTextureCache): Promise<void> {
    const json = parser.json as GltfJson
    const materials = this.materials()
    const candidates = new Set<Texture>()
    for (const material of materials) for (const map of texturesOf(material)) candidates.add(map)

    const replaced = new Map<Texture, Texture>()
    for (const texture of candidates) {
      const reference = parser.associations.get(texture)
      const definition =
        reference?.textures === undefined ? undefined : json.textures?.[reference.textures]
      // Plain images, or KTX2 images (KHR_texture_basisu) and nothing else.
      const extensions = Object.keys(definition?.extensions ?? {})
      const source =
        extensions.length === 0
          ? definition?.source
          : extensions.length === 1
            ? definition?.extensions?.KHR_texture_basisu?.source
            : undefined
      if (!definition || source === undefined) continue
      const image = json.images?.[source]
      if (image?.bufferView === undefined || !image.mimeType) continue
      const bytes = await imageBytes(parser, json, image.bufferView)
      // Bytes unavailable: this texture cannot be identified, it stays its own.
      if (!bytes) continue
      const digest = await digestBytes(bytes)
      // No Web Crypto (insecure origin): nothing more can be identified.
      if (!digest) break
      const shared = cache.share(textureKey(texture, digest, image.mimeType), texture)
      this.sharedUses.push(shared)
      if (shared !== texture) replaced.set(texture, shared)
    }
    if (replaced.size === 0) return

    for (const material of materials) {
      const slots = material as unknown as Record<string, unknown>
      for (const [slot, value] of Object.entries(slots)) {
        const replacement = value instanceof Texture ? replaced.get(value) : undefined
        if (replacement) slots[slot] = replacement
      }
    }
    // The replaced copies are never uploaded; free their decoded pixels unless
    // a texture still in use shares the same image.
    const inUse = new Set(
      materials.flatMap((material) => texturesOf(material).map((t) => t.source)),
    )
    for (const texture of replaced.keys()) {
      if (!inUse.has(texture.source)) closeBitmap(texture.image)
    }
  }

  /** Every material of the product, once. */
  private materials(): Material[] {
    const found = new Set<Material>()
    this.root.traverse((node) => {
      if (!(node instanceof Mesh)) return
      const list = (Array.isArray(node.material) ? node.material : [node.material]) as Material[]
      for (const material of list) found.add(material)
    })
    return [...found]
  }

  private applyExternalTextures(textures: {
    label: Texture | null
    lid: Texture | null
    lidBump: Texture | null
  }): void {
    const forGltf = (texture: Texture | null) => {
      if (!texture) return null
      const clone = texture.clone()
      clone.flipY = false
      clone.needsUpdate = true
      this.clonedTextures.push(clone)
      return clone
    }
    const label = forGltf(textures.label)
    const lid = forGltf(textures.lid)
    const lidBump = forGltf(textures.lidBump)

    this.root.traverse((node) => {
      if (!(node instanceof Mesh)) return
      const materials = (
        Array.isArray(node.material) ? node.material : [node.material]
      ) as Material[]
      for (const material of materials) {
        if (!(material instanceof MeshStandardMaterial)) continue
        const isLabel = isPartName(material.name, 'label')
        const isLid = isPartName(material.name, 'lid')
        if (isLabel && label) material.map = label
        if (isLid && lid) material.map = lid
        if (isLid && lidBump) material.bumpMap = lidBump
        if ((isLabel && label) || (isLid && (lid || lidBump))) material.needsUpdate = true
      }
    })
  }

  private adopt(scene: Group, anisotropy: number): void {
    scene.updateMatrixWorld(true)
    const isLidPart = (node: Object3D): boolean => {
      for (let current: Object3D | null = node; current; current = current.parent) {
        if (this.lids.some((lid) => lid.node === current)) return true
      }
      return false
    }
    // Topmost nodes named like the lid (pre-order traversal meets parents first).
    scene.traverse((node) => {
      if (isPartName(node.name, 'lid') && !isLidPart(node)) {
        this.lids.push({ node, restY: node.position.y })
      }
    })

    // The body's axis is the pivot: the product must spin on itself, whatever
    // offset it was authored with.
    const full = new Box3().setFromObject(scene)
    const body = new Box3()
    scene.traverse((node) => {
      if (node instanceof Mesh && !isLidPart(node)) body.expandByObject(node)
    })
    const axisSource = body.isEmpty() ? full : body
    const axis = axisSource.getCenter(new Vector3())
    const size = full.getSize(new Vector3())

    // Front-on at rest: turn the label towards the camera.
    const labelCentre = new Vector3()
    const vertex = new Vector3()
    let labelVertices = 0
    scene.traverse((node) => {
      if (!(node instanceof Mesh)) return
      const material = node.material as Material | Material[]
      const materials = Array.isArray(material) ? material : [material]
      if (!materials.some((entry) => isPartName(entry.name, 'label'))) return
      // GLTFLoader gives every primitive its own mesh, so all of it is label.
      const position = (node.geometry as BufferGeometry).getAttribute('position')
      for (let i = 0; i < position.count; i++) {
        labelCentre.add(vertex.fromBufferAttribute(position, i).applyMatrix4(node.matrixWorld))
      }
      labelVertices += position.count
    })
    const yaw =
      labelVertices > 0
        ? Math.atan2(labelCentre.x / labelVertices - axis.x, labelCentre.z / labelVertices - axis.z)
        : 0

    const scale = 1 / size.y
    scene.position.set(-axis.x, -(full.min.y + size.y / 2), -axis.z)
    const align = new Group()
    align.name = 'gltf-align'
    align.rotation.y = -yaw
    align.add(scene)
    const normalise = new Group()
    normalise.name = 'gltf-normalise'
    normalise.scale.setScalar(scale)
    normalise.add(align)

    // Widest extent from the axis (exact for a body of revolution).
    const radius = Math.max(
      axis.x - full.min.x,
      full.max.x - axis.x,
      axis.z - full.min.z,
      full.max.z - axis.z,
    )
    this.radiusRatio = radius * scale

    scene.traverse((node) => {
      if (!(node instanceof Mesh)) return
      // Clone materials so dimming one product never dims another.
      const materials = (Array.isArray(node.material) ? node.material : [node.material]).map(
        (material: Material) => material.clone(),
      )
      node.material = Array.isArray(node.material) ? materials : materials[0]
      for (const material of materials as (Material & { color?: Color })[]) {
        if (material.color) {
          const gain = isLidPart(node) ? 1 : this.exposure
          this.tintable.push({ material, base: material.color.clone(), gain })
        }
        if (material instanceof MeshStandardMaterial) {
          this.reflective.push({
            material,
            clearcoat: material instanceof MeshPhysicalMaterial ? material.clearcoat : 0,
          })
          for (const map of texturesOf(material)) map.anisotropy = anisotropy
        }
      }
    })

    normalise.updateMatrixWorld(true)
    // Product heights per unit of the lid's parent space, so a lift of 0.1 always
    // means a tenth of the product's height.
    this.lidUnit = this.lids[0]?.node.parent?.getWorldScale(new Vector3()).y ?? 1
    this.turn.add(normalise)
  }

  setTurn(radians: number): void {
    this.turn.rotation.y = radians
  }

  setLidLift(amount: number): void {
    for (const lid of this.lids) lid.node.position.y = lid.restY + amount / (this.lidUnit || 1)
  }

  setPresence(value: number): void {
    for (const { material, base, gain } of this.tintable) {
      material.color?.copy(base).multiplyScalar(value * gain)
    }
    // Same falloff as ProceduralProduct, so secondaries match whatever their model.
    const reflections = 0.25 + value * 0.75
    for (const { material, clearcoat } of this.reflective) {
      material.envMapIntensity = reflections
      if (material instanceof MeshPhysicalMaterial) material.clearcoat = clearcoat * reflections
    }
  }

  setBaseGlow(): void {
    // GLB materials keep their authored emissive; the glow pool still lights them.
  }

  dispose(): void {
    this.root.removeFromParent()
    for (const texture of this.clonedTextures) texture.dispose()
    if (this.context && this.requests) {
      this.context.textures.release(this.requests.label)
      this.context.textures.release(this.requests.lid)
      this.context.textures.release(this.requests.lidBump)
    }
    const shared = this.context?.sharedTextures
    const textures = new Set<Texture>()
    for (const material of this.materials()) {
      for (const texture of texturesOf(material)) textures.add(texture)
      material.dispose()
    }
    // Embedded textures not shared belong to this product only; shared ones
    // are released (one per use) and disposed by their last user.
    for (const texture of textures) {
      if (!shared?.has(texture)) texture.dispose()
    }
    if (shared) for (const texture of this.sharedUses) shared.release(texture)
    this.sharedUses.length = 0
    this.root.traverse((node) => {
      if (node instanceof Mesh) node.geometry.dispose()
    })
  }
}

/**
 * The bytes of an embedded image, read from its buffer (the GLB's binary
 * chunk) rather than from the `bufferView` dependency: KTX2Loader receives
 * that very ArrayBuffer and transfers it to its worker, which leaves it
 * empty (detached) once the texture is loaded. `null` when they cannot be read.
 */
export async function imageBytes(
  parser: GLTFParser,
  json: GltfJson,
  bufferViewIndex: number,
): Promise<ArrayBuffer | null> {
  const view = json.bufferViews?.[bufferViewIndex]
  if (!view) return null
  const buffer = (await parser.getDependency('buffer', view.buffer)) as ArrayBuffer
  const start = view.byteOffset ?? 0
  if (buffer.byteLength < start + view.byteLength || view.byteLength === 0) return null
  return buffer.slice(start, start + view.byteLength)
}

/** The parts of the glTF JSON read to identify embedded images. */
export interface GltfJson {
  bufferViews?: { buffer: number; byteOffset?: number; byteLength: number }[]
  textures?: {
    source?: number
    extensions?: { KHR_texture_basisu?: { source?: number } } & Record<string, unknown>
  }[]
  images?: { bufferView?: number; mimeType?: string }[]
}
