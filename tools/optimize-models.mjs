// npm run optimize:models -- <id...> [--evaluate] [--png] [--out=<dir>]  |  -- --check
//
// KTX2 / Basis Universal versions of the product GLB files (Phase 4.4).
//
//   public/models/<source>.glb            (original, exported from Blender; never written)
//     → public/models/optimized/<source>.glb   (same scene, textures in KTX2)
//     → src/data/optimizedModels.json          (what the page may load instead)
//     → tools/perf/ktx2/<id>.json              (per texture: preset, sizes, colour space)
//
// Everything but the images is copied untouched: nodes, meshes, materials,
// samplers, UV sets, texture transforms. Each image is encoded with the preset
// chosen for it in tools/ktx2-textures.json (by texture name; otherwise by its
// role: colour, normal map or other data), at its original size, with a full
// mipmap chain and its colour space (sRGB for colour, linear otherwise); the
// preset 'png' keeps a texture as it is (hybrid models). Identical images are
// stored once and shared by the materials using them.
//
// --evaluate  encodes every texture with each preset and prints the size and
//             the error against the original (PSNR, 99.9th percentile and max
//             error per channel, level 0), to choose presets. Writes nothing
//             in the project.
// --png       keeps every texture PNG: the file only merges identical images.
// --out=<dir> writes the GLB there (experiments), not the manifest or reports.
// --check     fails when an optimised file is older than its original (its
//             recorded SHA-256 differs): regenerate it after a Blender export.
//
// Needs KTX-Software 4.3 or later: `ktx` on PATH, or its path in KTX.
// After re-exporting a GLB from Blender: run this for its id, check it with
// ?texturas=ktx2 in development, then commit the three outputs.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS, KHRTextureBasisu } from '@gltf-transform/extensions'
import sharp from 'sharp'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const MODELS = path.join(ROOT, 'public/models')
const OUTPUT = path.join(MODELS, 'optimized')
const CONFIG = path.join(ROOT, 'tools/ktx2-textures.json')
const MANIFEST = path.join(ROOT, 'src/data/optimizedModels.json')
const REPORTS = path.join(ROOT, 'tools/perf/ktx2')
const KTX = process.env.KTX || 'ktx'

const args = process.argv.slice(2)
const ids = args.filter((arg) => !arg.startsWith('--'))
const evaluate = args.includes('--evaluate')
const check = args.includes('--check')
// --png: every texture stays PNG (only identical images are merged), to
// measure that apart from the compression. --out=<dir>: write there instead
// of public/models/optimized, without touching the manifest or the reports.
const allPng = args.includes('--png')
const outDir = args.find((arg) => arg.startsWith('--out='))?.slice(6)

const config = JSON.parse(readFileSync(CONFIG, 'utf8'))
const manifest = existsSync(MANIFEST) ? JSON.parse(readFileSync(MANIFEST, 'utf8')) : {}

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex')

if (check) {
  let stale = 0
  for (const [id, entry] of Object.entries(manifest)) {
    const source = path.join(ROOT, 'public', entry.source)
    const current = sha256(readFileSync(source))
    if (current !== entry.sourceSha256) {
      stale++
      console.error(
        `${id}: ${entry.source} changed since it was optimised. Run: npm run optimize:models -- ${id}`,
      )
    } else console.log(`${id}: up to date`)
  }
  process.exit(stale ? 1 : 0)
}

if (ids.length === 0) {
  console.error('Usage: npm run optimize:models -- <id...> [--evaluate]  |  -- --check')
  console.error(`Configured: ${Object.keys(config.models).join(', ')}`)
  process.exit(1)
}

const version = execFileSync(KTX, ['--version'], { encoding: 'utf8' }).trim()
console.log(`Using ${version}`)

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)

/** 'color' (sRGB), 'normal' or 'data' (linear), from the slots that use the texture. */
function roleOf(document, texture) {
  const roles = new Set()
  for (const material of document.getRoot().listMaterials()) {
    if (material.getBaseColorTexture() === texture || material.getEmissiveTexture() === texture)
      roles.add('color')
    if (material.getNormalTexture() === texture) roles.add('normal')
    if (
      material.getOcclusionTexture() === texture ||
      material.getMetallicRoughnessTexture() === texture
    )
      roles.add('data')
    const clearcoat = material.getExtension('KHR_materials_clearcoat')
    if (clearcoat) {
      if (clearcoat.getClearcoatNormalTexture() === texture) roles.add('normal')
      if (
        clearcoat.getClearcoatTexture() === texture ||
        clearcoat.getClearcoatRoughnessTexture() === texture
      )
        roles.add('data')
    }
  }
  if (roles.size === 0) roles.add('data')
  if (roles.size > 1) throw new Error(`${texture.getName()}: used as ${[...roles].join(' and ')}`)
  return [...roles][0]
}

/** 'png' keeps the original image (no compression); others are `ktx create` presets. */
function presetFor(model, texture, role) {
  if (allPng) return { preset: 'png' }
  const chosen = model.textures?.[texture.getName()] ?? config.defaults[role]
  const entry = typeof chosen === 'string' ? { preset: chosen } : chosen
  if (entry.preset !== 'png' && !config.presets[entry.preset])
    throw new Error(`Unknown preset ${entry.preset}`)
  if (entry.preset === 'png' && entry.resize) throw new Error('png textures are never resized')
  return entry
}

/** The PNG to encode: the original image, resampled only when `resize` is 'pot'. */
async function prepareInput(image, resize, file) {
  const meta = await sharp(image).metadata()
  let pipeline = sharp(image)
  let { width, height } = meta
  if (resize === 'pot') {
    const pot = (n) => 2 ** Math.ceil(Math.log2(n))
    width = pot(width)
    height = pot(height)
    pipeline = pipeline.resize(width, height, { kernel: 'lanczos3', fit: 'fill' })
  }
  await pipeline.png().toFile(file)
  const alpha = meta.hasAlpha && (await sharp(image).stats()).channels[3].min < 255
  return { width, height, alpha }
}

function encode(input, output, preset, role, alpha) {
  const srgb = role === 'color'
  const format = `${alpha ? 'R8G8B8A8' : 'R8G8B8'}_${srgb ? 'SRGB' : 'UNORM'}`
  execFileSync(
    KTX,
    [
      'create',
      '--format',
      format,
      '--assign-tf',
      srgb ? 'srgb' : 'linear',
      ...config.presets[preset],
      '--generate-mipmap',
      input,
      output,
    ],
    { stdio: 'pipe' },
  )
  execFileSync(KTX, ['validate', output], { stdio: 'pipe' })
  return readFileSync(output)
}

async function errorOf(original, ktx2File, decoded) {
  execFileSync(KTX, ['extract', '--transcode', 'rgba8', '--level', '0', ktx2File, decoded], {
    stdio: 'pipe',
  })
  const a = await sharp(original).removeAlpha().raw().toBuffer()
  const b = await sharp(decoded).removeAlpha().raw().toBuffer()
  const counts = new Uint32Array(256)
  let squared = 0
  for (let i = 0; i < a.length; i++) {
    const d = Math.abs(a[i] - b[i])
    squared += d * d
    counts[d]++
  }
  let seen = 0
  let p999 = 0
  for (let d = 0; d < 256; d++) {
    seen += counts[d]
    if (seen >= a.length * 0.999) {
      p999 = d
      break
    }
  }
  let max = 0
  for (let d = 255; d > 0; d--)
    if (counts[d]) {
      max = d
      break
    }
  const mse = squared / a.length
  return { psnr: mse ? 10 * Math.log10((255 * 255) / mse) : Infinity, p999, max }
}

for (const id of ids) {
  const model = config.models[id]
  if (!model) throw new Error(`${id} is not in tools/ktx2-textures.json`)
  const sourcePath = path.join(MODELS, model.source)
  const sourceBytes = readFileSync(sourcePath)
  const document = await io.readBinary(new Uint8Array(sourceBytes))
  const work = mkdtempSync(path.join(os.tmpdir(), `ktx2-${id}-`))
  const textures = document.getRoot().listTextures()
  const rows = []
  const encoded = new Map()

  try {
    for (const [index, texture] of textures.entries()) {
      const name = texture.getName() || `texture ${index}`
      if (texture.getMimeType() === 'image/ktx2') throw new Error(`${name} is KTX2 already`)
      const role = roleOf(document, texture)
      const image = texture.getImage()
      const input = path.join(work, `${index}.png`)

      if (evaluate) {
        const { width, height, alpha } = await prepareInput(image, null, input)
        for (const preset of Object.keys(config.presets)) {
          const out = path.join(work, `${index}-${preset}.ktx2`)
          const t0 = performance.now()
          const bytes = encode(input, out, preset, role, alpha)
          const ms = performance.now() - t0
          const e = await errorOf(input, out, path.join(work, `${index}-${preset}.png`))
          rows.push({
            texture: name,
            role,
            size: `${width}×${height}`,
            preset,
            pngKB: Math.round(image.byteLength / 1024),
            ktx2KB: Math.round(bytes.byteLength / 1024),
            psnr: e.psnr.toFixed(2),
            p999: e.p999,
            max: e.max,
            encodeS: (ms / 1000).toFixed(1),
          })
        }
        continue
      }

      const { preset, resize } = presetFor(model, texture, role)
      const key = `${sha256(image)}|${preset}|${resize ?? ''}|${role}`
      const reused = encoded.get(key)
      if (reused) {
        // Identical image and settings: the materials share the first texture.
        for (const parent of texture.listParents()) {
          if (parent.propertyType !== 'Root') parent.swap(texture, reused.texture)
        }
        texture.dispose()
        rows.push({ ...reused.row, texture: name, sharedWith: reused.row.texture })
        continue
      }
      if (preset === 'png') {
        const meta = await sharp(image).metadata()
        const row = {
          texture: name,
          role,
          preset,
          width: meta.width,
          height: meta.height,
          pngBytes: image.byteLength,
          bytes: image.byteLength,
        }
        encoded.set(key, { texture, row })
        rows.push(row)
        console.log(`${id}: ${name} → PNG kept (${Math.round(image.byteLength / 1024)} KB)`)
        continue
      }
      const { width, height, alpha } = await prepareInput(image, resize, input)
      const ktx2 = encode(input, path.join(work, `${index}.ktx2`), preset, role, alpha)
      texture.setImage(new Uint8Array(ktx2)).setMimeType('image/ktx2')
      const row = {
        texture: name,
        role,
        colorSpace: role === 'color' ? 'sRGB' : 'linear',
        preset,
        width,
        height,
        resized: resize === 'pot',
        alpha,
        pngBytes: image.byteLength,
        bytes: ktx2.byteLength,
      }
      encoded.set(key, { texture, row })
      rows.push(row)
      console.log(`${id}: ${name} → ${preset} (${Math.round(ktx2.byteLength / 1024)} KB)`)
    }
  } finally {
    rmSync(work, { recursive: true, force: true })
  }

  if (evaluate) {
    console.table(rows)
    continue
  }

  const ktx2 = rows.some((row) => row.preset !== 'png')
  if (ktx2) document.createExtension(KHRTextureBasisu).setRequired(true)
  const output = await io.writeBinary(document)
  if (outDir) {
    mkdirSync(outDir, { recursive: true })
    writeFileSync(path.join(outDir, model.source), output)
    console.log(
      `${id}: ${Math.round(sourceBytes.byteLength / 1024)} KB → ${Math.round(output.byteLength / 1024)} KB  (${path.join(outDir, model.source)}, manifest untouched)`,
    )
    continue
  }
  mkdirSync(OUTPUT, { recursive: true })
  writeFileSync(path.join(OUTPUT, model.source), output)
  manifest[id] = {
    url: `/models/optimized/${model.source}`,
    source: `/models/${model.source}`,
    sourceSha256: sha256(sourceBytes),
    // Whether it needs the KTX2 loader (false: only identical images merged).
    ktx2,
  }
  writeFileSync(MANIFEST, `${JSON.stringify(manifest, null, 2)}\n`)
  mkdirSync(REPORTS, { recursive: true })
  writeFileSync(
    path.join(REPORTS, `${id}.json`),
    `${JSON.stringify(
      {
        id,
        ktx: version,
        sourceBytes: sourceBytes.byteLength,
        bytes: output.byteLength,
        textures: rows,
      },
      null,
      2,
    )}\n`,
  )
  console.log(
    `${id}: ${Math.round(sourceBytes.byteLength / 1024)} KB → ${Math.round(output.byteLength / 1024)} KB  (${path.relative(ROOT, path.join(OUTPUT, model.source))})`,
  )
}
