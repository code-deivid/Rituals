// npm run optimize:images [-- --force]
//
// Optimised variants of the home carousel photographs. The sources stay
// untouched in public/images/carousel/<id>.(webp|jpg|jpeg|png|avif); for each
// one this writes
//
//   public/images/carousel/generated/<id>/desktop.webp  ≈ 1920 × 1080, whole picture
//   public/images/carousel/generated/<id>/mobile.webp   ≈ 1080 × 1620, portrait crop
//                                                        centred on the pedestal
//
// and src/data/carouselImages.json, the manifest the page reads (sizes and
// crops; a variant that is missing there is never requested: the page uses
// the source instead).
//
// - Collections are detected from the files present.
// - A variant is regenerated when its source or its crop changed (or with
//   --force); otherwise it is kept as is.
// - Never upscaled: a smaller source gives smaller variants.
// - The pedestal comes from src/data/carouselCalibration.json; a collection
//   without calibration gets a centred crop (and a warning).
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const SOURCE_DIR = path.join(ROOT, 'public/images/carousel')
const OUT_DIR = path.join(SOURCE_DIR, 'generated')
const CALIBRATION = path.join(ROOT, 'src/data/carouselCalibration.json')
const MANIFEST = path.join(ROOT, 'src/data/carouselImages.json')
const EXTENSIONS = new Set(['.webp', '.jpg', '.jpeg', '.png', '.avif'])

const VARIANTS = {
  desktop: { width: 1920, height: 1080, quality: 80 },
  mobile: { width: 1080, height: 1620, quality: 78 },
}

const force = process.argv.includes('--force')
const publicPath = (file) =>
  '/' + path.relative(path.join(ROOT, 'public'), file).replaceAll('\\', '/')
const round = (value) => Math.round(value * 10000) / 10000

function readJson(file, fallback) {
  try {
    return JSON.parse(readFileSync(file, 'utf8'))
  } catch {
    return fallback
  }
}

/** Largest crop of `aspect` (w ÷ h) inside the picture, centred on the point, in px. */
function cropAround(width, height, aspect, centre) {
  let cropWidth = Math.min(width, Math.round(height * aspect))
  let cropHeight = Math.min(height, Math.round(cropWidth / aspect))
  cropWidth = Math.min(cropWidth, Math.round(cropHeight * aspect))
  const clamp = (value, max) => Math.min(Math.max(value, 0), max)
  return {
    left: clamp(Math.round(centre.x * width - cropWidth / 2), width - cropWidth),
    top: clamp(Math.round(centre.y * height - cropHeight / 2), height - cropHeight),
    width: cropWidth,
    height: cropHeight,
  }
}

async function main() {
  const calibration = readJson(CALIBRATION, {})
  const previous = readJson(MANIFEST, { collections: {} }).collections ?? {}
  const sources = readdirSync(SOURCE_DIR, { withFileTypes: true })
    .filter((entry) => entry.isFile() && EXTENSIONS.has(path.extname(entry.name).toLowerCase()))
    .map((entry) => entry.name)
    .sort()
  const ids = new Map()
  for (const name of sources) {
    const id = path.basename(name, path.extname(name)).toLowerCase()
    if (!/^[a-z0-9-]+$/.test(id)) {
      console.warn(`  ! ${name}: nombre no válido (solo a-z, 0-9 y -), se ignora.`)
      continue
    }
    if (ids.has(id)) {
      console.warn(`  ! ${name}: ya hay una fuente para «${id}» (${ids.get(id)}), se ignora.`)
      continue
    }
    ids.set(id, name)
  }
  if (!ids.size) {
    console.log('No hay fotografías en public/images/carousel/.')
    return
  }

  const collections = {}
  for (const [id, name] of ids) {
    const file = path.join(SOURCE_DIR, name)
    const bytes = readFileSync(file)
    const hash = createHash('sha1').update(bytes).digest('hex').slice(0, 12)
    const { width, height } = await sharp(bytes).metadata()
    if (!width || !height) {
      console.warn(`  ! ${name}: no se pudo leer, se ignora.`)
      continue
    }
    const pedestal = calibration[id]?.pedestal
    if (!pedestal) console.warn(`  ! ${id}: sin calibración, recorte vertical centrado.`)
    const centre = { x: pedestal?.x ?? 0.5, y: pedestal?.y ?? 0.5 }
    const entry = {
      source: { src: publicPath(file), width, height, hash },
    }
    const crops = {
      desktop: { left: 0, top: 0, width, height },
      mobile: cropAround(width, height, VARIANTS.mobile.width / VARIANTS.mobile.height, centre),
    }
    for (const [kind, spec] of Object.entries(VARIANTS)) {
      const crop = crops[kind]
      const out = path.join(OUT_DIR, id, `${kind}.webp`)
      // Never upscaled: the crop's own size caps the output.
      const scale = Math.min(1, spec.width / crop.width, spec.height / crop.height)
      const outWidth = Math.round(crop.width * scale)
      const outHeight = Math.round(crop.height * scale)
      const fraction = {
        left: round(crop.left / width),
        top: round(crop.top / height),
        width: round(crop.width / width),
        height: round(crop.height / height),
      }
      const before = previous[id]?.[kind]
      const unchanged =
        !force &&
        existsSync(out) &&
        previous[id]?.source?.hash === hash &&
        before &&
        JSON.stringify(before.crop) === JSON.stringify(fraction) &&
        before.width === outWidth &&
        before.height === outHeight
      if (!unchanged) {
        mkdirSync(path.dirname(out), { recursive: true })
        await sharp(bytes)
          .extract(crop)
          .resize(outWidth, outHeight, { kernel: 'lanczos3' })
          .webp({ quality: spec.quality, effort: 6, smartSubsample: true })
          .toFile(out)
      }
      const size = statSync(out).size
      console.log(
        `  ${unchanged ? '=' : '✓'} ${id}/${kind}.webp  ${outWidth} × ${outHeight}  ${(size / 1024).toFixed(0)} KB`,
      )
      entry[kind] = { src: publicPath(out), width: outWidth, height: outHeight, crop: fraction }
    }
    collections[id] = entry
  }

  const manifest = {
    $comment:
      'Generated by `npm run optimize:images` (tools/optimize-images.mjs). Do not edit: replace the source in public/images/carousel/ and run the command again.',
    collections,
  }
  writeFileSync(MANIFEST, JSON.stringify(manifest, null, 2) + '\n')
  console.log(`\n${Object.keys(collections).length} colecciones → src/data/carouselImages.json`)
}

await main()
