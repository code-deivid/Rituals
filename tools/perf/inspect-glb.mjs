// DIAGNOSTIC TOOL (not part of the app bundle): reads each GLB without
// modifying it and reports geometry, materials, textures and GPU memory.
// Usage: node tools/perf/inspect-glb.mjs public/models/*.glb > report.json
import { readFileSync, statSync } from 'node:fs'
import { createHash } from 'node:crypto'
import path from 'node:path'

const COMPONENT = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 }
const SIZE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }

function imageSize(buf, mime) {
  if (mime === 'image/png') return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) }
  if (mime === 'image/jpeg') {
    let i = 2
    while (i < buf.length) {
      if (buf[i] !== 0xff) {
        i++
        continue
      }
      const m = buf[i + 1]
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc)
        return { w: buf.readUInt16BE(i + 7), h: buf.readUInt16BE(i + 5) }
      i += 2 + buf.readUInt16BE(i + 2)
    }
  }
  if (mime === 'image/webp') {
    const chunk = buf.toString('ascii', 12, 16)
    if (chunk === 'VP8X') return { w: 1 + buf.readUIntLE(24, 3), h: 1 + buf.readUIntLE(27, 3) }
    if (chunk === 'VP8L') {
      const b = buf.readUInt32LE(21)
      return { w: (b & 0x3fff) + 1, h: ((b >> 14) & 0x3fff) + 1 }
    }
    if (chunk === 'VP8 ')
      return { w: buf.readUInt16LE(26) & 0x3fff, h: buf.readUInt16LE(28) & 0x3fff }
  }
  return { w: 0, h: 0 }
}

const report = []
for (const file of process.argv.slice(2)) {
  const data = readFileSync(file)
  const jsonLen = data.readUInt32LE(12)
  const gltf = JSON.parse(data.toString('utf8', 20, 20 + jsonLen))
  const binStart = 20 + jsonLen + 8
  const view = (i) => {
    const v = gltf.bufferViews[i]
    return data.subarray(
      binStart + (v.byteOffset ?? 0),
      binStart + (v.byteOffset ?? 0) + v.byteLength,
    )
  }
  let vertices = 0,
    triangles = 0,
    geometryBytes = 0,
    primitives = 0
  const usedMaterials = new Set()
  for (const mesh of gltf.meshes ?? []) {
    for (const p of mesh.primitives) {
      primitives++
      if (p.material !== undefined) usedMaterials.add(p.material)
      const pos = gltf.accessors[p.attributes.POSITION]
      vertices += pos.count
      for (const a of Object.values(p.attributes)) {
        const acc = gltf.accessors[a]
        geometryBytes += acc.count * COMPONENT[acc.componentType] * SIZE[acc.type]
      }
      if (p.indices !== undefined) {
        const idx = gltf.accessors[p.indices]
        triangles += idx.count / 3
        geometryBytes += idx.count * COMPONENT[idx.componentType]
      } else triangles += pos.count / 3
    }
  }
  const hashes = new Map()
  const images = (gltf.images ?? []).map((img, i) => {
    const buf = view(img.bufferView)
    const { w, h } = imageSize(buf, img.mimeType)
    const hash = createHash('sha1').update(buf).digest('hex').slice(0, 10)
    const dup = hashes.get(hash)
    hashes.set(hash, dup ?? i)
    const uses = []
    ;(gltf.materials ?? []).forEach((m, mi) => {
      const slots = {
        baseColor: m.pbrMetallicRoughness?.baseColorTexture,
        metallicRoughness: m.pbrMetallicRoughness?.metallicRoughnessTexture,
        normal: m.normalTexture,
        occlusion: m.occlusionTexture,
        emissive: m.emissiveTexture,
      }
      for (const [slot, ref] of Object.entries(slots))
        if (ref && gltf.textures[ref.index].source === i) uses.push(`${m.name ?? mi}.${slot}`)
    })
    return {
      index: i,
      name: img.name,
      mime: img.mimeType,
      bytes: buf.length,
      width: w,
      height: h,
      // RGBA8 + full mip chain (×4/3)
      gpuBytes: Math.round((w * h * 4 * 4) / 3),
      duplicateOf: dup ?? null,
      uses,
    }
  })
  report.push({
    file: path.basename(file),
    bytes: statSync(file).size,
    generator: gltf.asset?.generator,
    extensionsUsed: gltf.extensionsUsed ?? [],
    nodes: gltf.nodes?.length ?? 0,
    meshes: gltf.meshes?.length ?? 0,
    primitives,
    materials: (gltf.materials ?? []).map((m, i) => ({
      name: m.name,
      used: usedMaterials.has(i),
      alphaMode: m.alphaMode ?? 'OPAQUE',
      doubleSided: !!m.doubleSided,
      extensions: Object.keys(m.extensions ?? {}),
    })),
    vertices,
    triangles,
    geometryBytes,
    textures: gltf.textures?.length ?? 0,
    images,
    imageBytes: images.reduce((s, i) => s + i.bytes, 0),
    gpuTextureBytes: images
      .filter((i) => i.duplicateOf === null)
      .reduce((s, i) => s + i.gpuBytes, 0),
    samplers: gltf.samplers ?? [],
    animations: gltf.animations?.length ?? 0,
  })
}
console.log(JSON.stringify(report, null, 2))
