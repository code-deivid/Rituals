// npm run optimize:images [-- --force]
//
// Optimised variants of the photographs the page draws. The sources stay
// untouched; for each one this writes a landscape and a portrait variant and a
// manifest the page reads (sizes and crops). A file missing from a manifest is
// never requested: the page keeps the black stage, or uses the source when only
// a variant is missing.
//
// 1. Home carousel: public/images/carousel/<id>.(webp|jpg|jpeg|png|avif)
//      → public/images/carousel/generated/<id>/{desktop,mobile}.webp
//      → src/data/carouselImages.json
//    The portrait crop is centred on the pedestal (src/data/carouselCalibration.json;
//    a collection without calibration gets a centred crop and a warning).
//
// 2. Backgrounds of the experience zones without a pedestal (zone ingredients):
//      public/images/scenes/<collection>/ingredients[-<name>].(webp|jpg|jpeg|png|avif)
//      → public/images/scenes/<collection>/generated/<file>/{desktop,mobile}.webp
//      → src/data/sceneImages.json
//    `ingredients.webp` is used by the zone automatically; other names
//    (`ingredients-night.webp`) can be chosen in the Scene Editor. Portrait
//    crop: centred.
//
// 3. Photographs of the experience scenes with a pedestal (zones properties
//    and closing), when they are larger than the desktop variant:
//      public/images/scenes/<collection>/scene-wide[-2].(webp|…)
//      → public/images/scenes/<collection>/generated/<file>/{desktop,mobile}.webp
//      → src/data/sceneImages.json (same manifest)
//    The experience data uses them through `scenePhoto()`; a photograph at
//    or below 1920 px (Ayurveda's) is drawn as it is and gets no variants.
//
//   desktop.webp  ≈ 1920 × 1080, the whole picture
//   mobile.webp   ≈ 1080 × 1620, a 2:3 crop
//   full.webp     only for scene photographs whose source is not a web format
//                 (a PNG master without its WebP, e.g. Karma's): the whole
//                 picture at its native size, drawn on large or dense screens
//                 instead of the multi-megabyte master. The master stays untouched.
//
// - A variant is regenerated when its source or its crop changed (or with
//   --force); otherwise it is kept as is.
// - Never upscaled: a smaller source gives smaller variants.
// - Only these folders and these manifests are written. Nothing is deleted.
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import sharp from 'sharp'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const PUBLIC = path.join(ROOT, 'public')
const CAROUSEL_DIR = path.join(PUBLIC, 'images/carousel')
const SCENES_DIR = path.join(PUBLIC, 'images/scenes')
const CALIBRATION = path.join(ROOT, 'src/data/carouselCalibration.json')
const CAROUSEL_MANIFEST = path.join(ROOT, 'src/data/carouselImages.json')
const SCENES_MANIFEST = path.join(ROOT, 'src/data/sceneImages.json')
const EXTENSIONS = new Set(['.webp', '.jpg', '.jpeg', '.png', '.avif'])
/** Zones whose background is a photograph without pedestal, and the source names they take. */
const BACKGROUND_ZONES = ['ingredients']
const BACKGROUND_NAME = new RegExp(`^(?:${BACKGROUND_ZONES.join('|')})(?:-[a-z0-9-]+)?$`)
/** Photographs of the scenes with a pedestal (exact names: no copies or old versions). */
const PEDESTAL_NAME = /^scene-wide(?:-2)?$/
const SLUG = /^[a-z0-9][a-z0-9-]{0,31}$/

const VARIANTS = {
  desktop: { width: 1920, height: 1080, quality: 80 },
  mobile: { width: 1080, height: 1620, quality: 78 },
}

/** Formats a browser can draw at full size without a heavy download. */
const WEB_FORMATS = new Set(['.webp', '.avif', '.jpg', '.jpeg'])
const FULL_QUALITY = 82

const publicPath = (file) => '/' + path.relative(PUBLIC, file).replaceAll('\\', '/')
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
  const cropHeight = Math.min(height, Math.round(cropWidth / aspect))
  cropWidth = Math.min(cropWidth, Math.round(cropHeight * aspect))
  const clamp = (value, max) => Math.min(Math.max(value, 0), max)
  return {
    left: clamp(Math.round(centre.x * width - cropWidth / 2), width - cropWidth),
    top: clamp(Math.round(centre.y * height - cropHeight / 2), height - cropHeight),
    width: cropWidth,
    height: cropHeight,
  }
}

/** Image files directly inside a folder, sorted. */
function imagesIn(folder) {
  if (!existsSync(folder)) return []
  return readdirSync(folder, { withFileTypes: true })
    .filter((entry) => entry.isFile() && EXTENSIONS.has(path.extname(entry.name).toLowerCase()))
    .map((entry) => entry.name)
    .sort()
}

/**
 * Both variants of one source, into `outDir`. Returns the manifest entry, or
 * null when the source cannot be read.
 */
async function processSource({ file, outDir, centre, previous, force, log, full = false }) {
  const bytes = readFileSync(file)
  const hash = createHash('sha1').update(bytes).digest('hex').slice(0, 12)
  const { width, height } = await sharp(bytes).metadata()
  if (!width || !height) {
    log(`  ! ${publicPath(file)}: no se pudo leer, se ignora.`)
    return null
  }
  const entry = { source: { src: publicPath(file), width, height, hash } }
  const crops = {
    desktop: { left: 0, top: 0, width, height },
    mobile: cropAround(width, height, VARIANTS.mobile.width / VARIANTS.mobile.height, centre),
  }
  for (const [kind, spec] of Object.entries(VARIANTS)) {
    const crop = crops[kind]
    const out = path.join(outDir, `${kind}.webp`)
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
    const before = previous?.[kind]
    const unchanged =
      !force &&
      existsSync(out) &&
      previous?.source?.hash === hash &&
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
    log(
      `  ${unchanged ? '=' : '✓'} ${publicPath(out)}  ${outWidth} × ${outHeight}  ${(size / 1024).toFixed(0)} KB`,
    )
    entry[kind] = { src: publicPath(out), width: outWidth, height: outHeight, crop: fraction }
  }
  if (full && !WEB_FORMATS.has(path.extname(file).toLowerCase())) {
    const out = path.join(outDir, 'full.webp')
    const unchanged = !force && existsSync(out) && previous?.source?.hash === hash && previous?.full
    if (!unchanged) {
      mkdirSync(path.dirname(out), { recursive: true })
      await sharp(bytes)
        .webp({ quality: FULL_QUALITY, effort: 6, smartSubsample: true })
        .toFile(out)
    }
    const size = statSync(out).size
    log(
      `  ${unchanged ? '=' : '✓'} ${publicPath(out)}  ${width} × ${height}  ${(size / 1024).toFixed(0)} KB`,
    )
    entry.full = { src: publicPath(out), width, height }
  }
  return entry
}

function writeManifest(file, comment, key, value) {
  const text = JSON.stringify({ $comment: comment, [key]: value }, null, 2) + '\n'
  // Unchanged manifests are not rewritten (no needless reload of the page).
  if (existsSync(file) && readFileSync(file, 'utf8') === text) return
  writeFileSync(file, text)
}

/** Home carousel photographs (one source per collection). */
export async function optimizeCarousel({ force = false, log = console.log } = {}) {
  const calibration = readJson(CALIBRATION, {})
  const previous = readJson(CAROUSEL_MANIFEST, { collections: {} }).collections ?? {}
  const ids = new Map()
  for (const name of imagesIn(CAROUSEL_DIR)) {
    const id = path.basename(name, path.extname(name)).toLowerCase()
    if (!SLUG.test(id)) {
      log(`  ! ${name}: nombre no válido (solo a-z, 0-9 y -), se ignora.`)
      continue
    }
    if (ids.has(id)) {
      log(`  ! ${name}: ya hay una fuente para «${id}» (${ids.get(id)}), se ignora.`)
      continue
    }
    ids.set(id, name)
  }
  const collections = {}
  for (const [id, name] of ids) {
    const pedestal = calibration[id]?.pedestal
    if (!pedestal) log(`  ! ${id}: sin calibración, recorte vertical centrado.`)
    const entry = await processSource({
      file: path.join(CAROUSEL_DIR, name),
      outDir: path.join(CAROUSEL_DIR, 'generated', id),
      centre: { x: pedestal?.x ?? 0.5, y: pedestal?.y ?? 0.5 },
      previous: previous[id],
      force,
      log,
    })
    if (entry) collections[id] = entry
  }
  writeManifest(
    CAROUSEL_MANIFEST,
    'Generated by `npm run optimize:images` (tools/optimize-images.mjs). Do not edit: replace the source in public/images/carousel/ and run the command again.',
    'collections',
    collections,
  )
  log(`${Object.keys(collections).length} fotos del carrusel → src/data/carouselImages.json`)
  return collections
}

/**
 * When one photograph exists in several formats (a PNG master and its WebP),
 * the lightest web format is the source: the page may draw it on large screens.
 */
const FORMAT_ORDER = ['.webp', '.avif', '.jpg', '.jpeg', '.png']
function byFormat(names) {
  const rank = (name) => FORMAT_ORDER.indexOf(path.extname(name).toLowerCase())
  return [...names].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b))
}

/** Whether a pedestal photograph is worth a variant (wider than the desktop one). */
async function largerThanDesktop(file) {
  const { width = 0 } = await sharp(file).metadata()
  return width > VARIANTS.desktop.width
}

/**
 * Backgrounds of the zones without pedestal, for every collection (or one:
 * `collection`, as the Scene Editor asks). Entries of other collections are
 * kept as they were.
 */
export async function optimizeScenes({ force = false, collection = null, log = console.log } = {}) {
  if (collection !== null && !SLUG.test(collection)) throw new Error('Colección no válida.')
  const previous = readJson(SCENES_MANIFEST, { photos: {} }).photos ?? {}
  const photos = {}
  const folders = existsSync(SCENES_DIR)
    ? readdirSync(SCENES_DIR, { withFileTypes: true })
        .filter((entry) => entry.isDirectory() && SLUG.test(entry.name))
        .map((entry) => entry.name)
        .sort()
    : []
  for (const id of folders) {
    if (collection !== null && id !== collection) {
      for (const [src, entry] of Object.entries(previous)) {
        if (src.startsWith(`/images/scenes/${id}/`)) photos[src] = entry
      }
      continue
    }
    const folder = path.join(SCENES_DIR, id)
    const names = new Set()
    for (const name of byFormat(imagesIn(folder))) {
      const base = path.basename(name, path.extname(name))
      const pedestal = PEDESTAL_NAME.test(base)
      if (!pedestal && !BACKGROUND_NAME.test(base)) continue
      if (names.has(base)) {
        log(`  ! ${id}/${name}: ya hay una fuente «${base}», se ignora.`)
        continue
      }
      names.add(base)
      const file = path.join(folder, name)
      if (pedestal && !(await largerThanDesktop(file))) continue
      const entry = await processSource({
        file,
        outDir: path.join(folder, 'generated', base),
        centre: { x: 0.5, y: 0.5 },
        previous: previous[publicPath(file)],
        force,
        log,
        full: true,
      })
      if (entry) photos[entry.source.src] = entry
    }
  }
  writeManifest(
    SCENES_MANIFEST,
    'Generated by `npm run optimize:images` (tools/optimize-images.mjs) or the Scene Editor. Do not edit: put the photograph in public/images/scenes/<collection>/ (ingredients.webp, ingredients-<name>.webp, scene-wide.webp or scene-wide-2.webp) and run the command again.',
    'photos',
    photos,
  )
  log(`${Object.keys(photos).length} fotografías de escena → src/data/sceneImages.json`)
  return photos
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href
if (isMain) {
  const force = process.argv.includes('--force')
  await optimizeCarousel({ force })
  console.log('')
  await optimizeScenes({ force })
}
