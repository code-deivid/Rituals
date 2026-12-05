/**
 * DEVELOPMENT TOOL — not part of the experience and not included in the build.
 *
 * Exports the procedural model of one collection, exactly as the carousel
 * builds it, to GLB so it can be inspected in Blender. Opened through
 * tools/export-glb.html.
 *
 * What is exported:
 * - the existing body, lid and label geometries (no rebuild), as three meshes
 *   named `body`, `lid` and `label`, with identity transforms (no carousel
 *   tilt, turn, scale or lid lift);
 * - their materials (named like the meshes) with UVs, normals, vertex colours
 *   and textures.
 *
 * What is left out: cameras, lights, the light pool, the inner base glow (a
 * carousel effect) and any interface element.
 */
import '@fontsource/cormorant-garamond/500.css'
import '@fontsource/cormorant-garamond/600.css'
import '@fontsource-variable/geist'
import {
  Color,
  Group,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Vector3,
  type BufferGeometry,
  type Material,
} from 'three'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
import { rituals } from '@/data/rituals'
import { getProductGeometry } from '@/three/geometry/productGeometry'
import { loadLabelFonts } from '@/three/materials/labelTexture'
import { TextureLibrary } from '@/three/materials/textureLibrary'
import { ProceduralProduct } from '@/three/models/ProceduralProduct'
import type { RitualId } from '@/types/ritual'

export interface MeshReport {
  name: string
  vertices: number
  triangles: number
  /** Triangles with (near) zero area. */
  degenerateTriangles: number
  /** Vertices sharing a position with another vertex (UV seams, poles). */
  coincidentVertices: number
  /** Triangles that can never be seen in the assembled product. */
  hiddenTriangles: number
  hiddenNote: string
}

export interface ExportReport {
  ritual: RitualId
  bytes: number
  objects: number
  materials: number
  vertices: number
  triangles: number
  meshes: MeshReport[]
  textures: { name: string; width: number; height: number }[]
  size: { width: number; height: number; depth: number }
  notExported: string[]
}

function triangleCount(geometry: BufferGeometry): number {
  return geometry.index ? geometry.index.count / 3 : geometry.getAttribute('position').count / 3
}

function analyse(
  name: string,
  geometry: BufferGeometry,
  isHidden: (a: Vector3, b: Vector3, c: Vector3) => boolean,
  hiddenNote: string,
): MeshReport {
  const position = geometry.getAttribute('position')
  const index = geometry.index
  const a = new Vector3()
  const b = new Vector3()
  const c = new Vector3()
  const ab = new Vector3()
  const ac = new Vector3()
  let degenerate = 0
  let hidden = 0
  const triangles = triangleCount(geometry)
  for (let t = 0; t < triangles; t++) {
    const i0 = index ? index.getX(t * 3) : t * 3
    const i1 = index ? index.getX(t * 3 + 1) : t * 3 + 1
    const i2 = index ? index.getX(t * 3 + 2) : t * 3 + 2
    a.fromBufferAttribute(position, i0)
    b.fromBufferAttribute(position, i1)
    c.fromBufferAttribute(position, i2)
    const area = ab.subVectors(b, a).cross(ac.subVectors(c, a)).length() / 2
    if (area < 1e-9) degenerate++
    else if (isHidden(a, b, c)) hidden++
  }

  const seen = new Map<string, number>()
  for (let i = 0; i < position.count; i++) {
    const key = `${position.getX(i).toFixed(6)},${position.getY(i).toFixed(6)},${position.getZ(i).toFixed(6)}`
    seen.set(key, (seen.get(key) ?? 0) + 1)
  }
  let coincident = 0
  for (const count of seen.values()) if (count > 1) coincident += count

  return {
    name,
    vertices: position.count,
    triangles,
    degenerateTriangles: degenerate,
    coincidentVertices: coincident,
    hiddenTriangles: hidden,
    hiddenNote,
  }
}

/** Export copy of a material: same values, carousel-only effects removed. */
function exportMaterial(source: Material, name: string): Material {
  const material = source.clone()
  material.name = name
  if (name === 'body' && material instanceof MeshPhysicalMaterial) {
    // Inner base glow: a carousel effect driven per frame, off at rest.
    material.emissive = new Color(0x000000)
    material.emissiveMap = null
    material.emissiveIntensity = 1
  }
  return material
}

export async function exportProductGlb(
  id: RitualId,
): Promise<{ buffer: ArrayBuffer; report: ExportReport; group: Group }> {
  const ritual = rituals.find((entry) => entry.id === id)
  if (!ritual) throw new Error(`Unknown collection ${id}`)
  await loadLabelFonts()

  const textures = new TextureLibrary(8)
  const product = await ProceduralProduct.create(ritual, { anisotropy: 8, textures })
  // Rest state, as when the product is active in the carousel.
  product.setPresence(1)
  product.setBaseGlow(0)
  product.setTurn(0)
  product.setLidLift(0)

  // Identify the meshes by their shared geometry: nothing is rebuilt.
  const geometry = getProductGeometry(ritual.model)
  const byGeometry = new Map<BufferGeometry, Mesh>()
  product.root.traverse((node) => {
    if (node instanceof Mesh) byGeometry.set(node.geometry as BufferGeometry, node)
  })

  const group = new Group()
  group.name = ritual.id
  const parts = [
    ['body', geometry.body],
    ['lid', geometry.lid],
    ['label', geometry.label],
  ] as const
  for (const [name, partGeometry] of parts) {
    const source = byGeometry.get(partGeometry)
    if (!source) throw new Error(`Mesh ${name} not found in the procedural model`)
    const mesh = new Mesh(partGeometry, exportMaterial(source.material as Material, name))
    mesh.name = name
    mesh.renderOrder = source.renderOrder
    group.add(mesh)
  }

  const buffer = (await new GLTFExporter().parseAsync(group, {
    binary: true,
    onlyVisible: true,
  })) as ArrayBuffer

  const { profiles } = geometry
  const lidBottom = Math.min(...profiles.lid.map((p) => p.y))
  const eps = 1e-5
  const meshes = [
    analyse(
      'body',
      geometry.body,
      (a, b, c) => Math.min(a.y, b.y, c.y) > profiles.bodyTop + eps,
      'Cuello roscado y su disco superior, encerrados bajo la tapa.',
    ),
    analyse(
      'lid',
      geometry.lid,
      (a, b, c) => Math.max(a.y, b.y, c.y) < lidBottom + eps,
      'Disco inferior de la tapa, apoyado sobre el cuello (solo visible por la holgura).',
    ),
    analyse('label', geometry.label, () => false, ''),
  ]

  const textureList: ExportReport['textures'] = []
  const materials: MeshStandardMaterial[] = []
  group.traverse((node) => {
    if (node instanceof Mesh && node.material instanceof MeshStandardMaterial)
      materials.push(node.material)
  })
  for (const material of materials) {
    for (const [slot, map] of [
      ['map', material.map],
      ['emissiveMap', material.emissiveMap],
      ['bumpMap', material.bumpMap],
    ] as const) {
      const image = map?.image as { width?: number; height?: number } | undefined
      if (image?.width && image.height)
        textureList.push({
          name: `${material.name}.${slot}`,
          width: image.width,
          height: image.height,
        })
    }
  }

  const box = { width: profiles.maxRadius * 2, height: 1, depth: profiles.maxRadius * 2 }

  const report: ExportReport = {
    ritual: ritual.id,
    bytes: buffer.byteLength,
    objects: group.children.length,
    materials: new Set(materials).size,
    vertices: meshes.reduce((sum, mesh) => sum + mesh.vertices, 0),
    triangles: meshes.reduce((sum, mesh) => sum + mesh.triangles, 0),
    meshes,
    textures: textureList,
    size: box,
    notExported: [],
  }

  return { buffer, report, group }
}
