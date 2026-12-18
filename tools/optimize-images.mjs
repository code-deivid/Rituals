// npm run optimize:images [-- --force | --collection=ayurveda]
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
//    and closing), regardless of the resolution of the original:
//      public/images/scenes/<collection>/scene-wide[-2].(webp|…)
//      → public/images/scenes/<collection>/generated/<file>/{desktop,mobile}.webp
//      → src/data/sceneImages.json (same manifest)
//    The experience data uses them through `scenePhoto()`. Smaller originals
//    are never upscaled. Existing desktop/mobile pairs can also be registered
//    without an original, including Ayurveda.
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
//
// Custom backgrounds (your own mobile.webp, a vertical composition made for
// phones) are NEVER overwritten, cropped or regenerated, not even with --force:
// - tools/protected-backgrounds.json lists every protected file (and the hash
//   of every file this script wrote, under `generated`).
// - Before writing anything the script checks every existing output: a file
//   listed as protected, a file whose content differs from what the script
//   wrote, or (files from before the registry) a file whose size is not the
//   one the script would make, is yours. It is kept, protected from now on
//   and marked `custom` in the manifest (drawn as a picture of its own on
//   phones, see src/experience/devicePicture.ts).
// - A folder with other `mobile*` files (mobile.png, mobile-old.webp…) is
//   being prepared by hand: no mobile.webp is generated there.
// - A source you deleted after its variants exist keeps its manifest entry
//   (`source.missing`): the page never requests it. Scene pairs not yet in the
//   manifest are discovered in generated/<file>/ too.
// - --collection=<id>: refresh only that collection’s interior scene pictures.
// - --dry-run: checks and reports everything, writes nothing.
// - --unprotect=<public path>: removes one file from the protected list (delete
//   or rename the file too if you want the script to generate it again).
// See SCENE-EDITOR-IMPROVEMENTS.md («Fondos móviles personalizados»).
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
const REGISTRY = path.join(ROOT, 'tools/protected-backgrounds.json')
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

const fileHash = (bytes) => createHash('sha1').update(bytes).digest('hex').slice(0, 12)
const today = () => new Date().toISOString().slice(0, 10)

/**
 * The registry of protected (custom) backgrounds and of the files this script
 * wrote. Read once per run; written at the end of a run (never in --dry-run).
 */
export function readRegistry() {
  const data = readJson(REGISTRY, {})
  return {
    protected: { ...(data.protected ?? {}) },
    generated: { ...(data.generated ?? {}) },
    // Since the registry exists, every output this script writes is in
    // `generated`: an output that is not was put there by the user.
    complete: existsSync(REGISTRY),
    changed: false,
  }
}

export function writeRegistry(registry, { dryRun = false } = {}) {
  if (dryRun || !registry.changed) return
  const sorted = (object) =>
    Object.fromEntries(Object.entries(object).sort(([a], [b]) => a.localeCompare(b)))
  const text =
    JSON.stringify(
      {
        $comment:
          'Custom backgrounds that `npm run optimize:images` must never overwrite, crop or regenerate (protected), and the hash of every file it wrote (generated). See SCENE-EDITOR-IMPROVEMENTS.md.',
        protected: sorted(registry.protected),
        generated: sorted(registry.generated),
      },
      null,
      2,
    ) + '\n'
  if (existsSync(REGISTRY) && readFileSync(REGISTRY, 'utf8') === text) return
  writeFileSync(REGISTRY, text)
}

/**
 * Who made an existing output file: `null` (it does not exist), 'generated'
 * (this script, unchanged since) or 'custom' (the user: listed as protected,
 * changed since the script wrote it, a mobile.webp the registry does not know
 * (or any untracked output) — whatever its size — or, files from before the registry, not the size the
 * script would make). A custom file is protected from now on.
 */
export async function classifyOutput(registry, out, expected, log) {
  if (!existsSync(out)) return null
  const key = publicPath(out)
  const bytes = readFileSync(out)
  const hash = fileHash(bytes)
  const { width, height } = await sharp(bytes).metadata()
  const known = registry.protected[key]
  if (known) {
    if (known.hash !== hash || known.width !== width || known.height !== height) {
      registry.protected[key] = { ...known, hash, width, height, updated: today() }
      registry.changed = true
      log(`  🔒 ${key}: fondo personalizado sustituido por ti, sigue protegido.`)
    }
    return { kind: 'custom', width, height }
  }
  const written = registry.generated[key]
  let custom = false
  let reason = ''
  if (written) {
    custom = written !== hash
    reason = 'su contenido no es el que generó el script'
  } else if (registry.complete) {
    custom = true
    reason = 'el script no lo generó (añadido a mano)'
  } else {
    custom = width !== expected.width || height !== expected.height
    reason = `mide ${width} × ${height} (el script genera ${expected.width} × ${expected.height})`
  }
  if (custom) {
    registry.protected[key] = { hash, width, height, since: today(), reason }
    Reflect.deleteProperty(registry.generated, key)
    registry.changed = true
    log(`  🔒 ${key}: fondo personalizado (${reason}). Protegido desde ahora.`)
    return { kind: 'custom', width, height }
  }
  if (!written) {
    registry.generated[key] = hash
    registry.changed = true
  }
  return { kind: 'generated', width, height }
}

/** Other `mobile*` files in a folder: the user is preparing a mobile background there. */
function handMadeMobile(outDir) {
  if (!existsSync(outDir)) return []
  return readdirSync(outDir).filter(
    (name) => /^mobile/i.test(name) && name.toLowerCase() !== 'mobile.webp',
  )
}

/**
 * Both variants of one source, into `outDir`. Returns the manifest entry, or
 * null when the source cannot be read.
 */
async function processSource({
  file,
  outDir,
  centre,
  previous,
  force,
  log,
  full = false,
  registry,
  dryRun = false,
}) {
  const bytes = readFileSync(file)
  const hash = fileHash(bytes)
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
    // Checked before anything is written: a custom file is never touched.
    const existing = await classifyOutput(
      registry,
      out,
      { width: outWidth, height: outHeight },
      log,
    )
    if (existing?.kind === 'custom') {
      entry[kind] = {
        src: publicPath(out),
        width: existing.width,
        height: existing.height,
        // The part of the source it stands in for: the crop it replaced.
        crop: before?.crop ?? fraction,
        ...(kind === 'mobile' ? { custom: true } : {}),
      }
      continue
    }
    if (!existing && kind === 'mobile' && handMadeMobile(outDir).length) {
      log(
        `  ! ${publicPath(outDir)}: hay ${handMadeMobile(outDir).join(', ')} y ningún mobile.webp. No se genera: exporta tu fondo como mobile.webp.`,
      )
      continue
    }
    const unchanged =
      !force &&
      existing?.kind === 'generated' &&
      previous?.source?.hash === hash &&
      before &&
      JSON.stringify(before.crop) === JSON.stringify(fraction) &&
      before.width === outWidth &&
      before.height === outHeight
    if (!unchanged) {
      if (dryRun) {
        log(`  ~ ${publicPath(out)}: se generaría (${outWidth} × ${outHeight}).`)
        entry[kind] = { src: publicPath(out), width: outWidth, height: outHeight, crop: fraction }
        continue
      }
      mkdirSync(path.dirname(out), { recursive: true })
      await sharp(bytes)
        .extract(crop)
        .resize(outWidth, outHeight, { kernel: 'lanczos3' })
        .webp({ quality: spec.quality, effort: 6, smartSubsample: true })
        .toFile(out)
      registry.generated[publicPath(out)] = fileHash(readFileSync(out))
      Reflect.deleteProperty(registry.protected, publicPath(out))
      registry.changed = true
    }
    const size = statSync(out).size
    log(
      `  ${unchanged ? '=' : '✓'} ${publicPath(out)}  ${outWidth} × ${outHeight}  ${(size / 1024).toFixed(0)} KB`,
    )
    entry[kind] = { src: publicPath(out), width: outWidth, height: outHeight, crop: fraction }
  }
  if (full && !WEB_FORMATS.has(path.extname(file).toLowerCase())) {
    const out = path.join(outDir, 'full.webp')
    const existing = await classifyOutput(registry, out, { width, height }, log)
    const unchanged =
      existing?.kind === 'custom' ||
      (!force &&
        existing?.kind === 'generated' &&
        previous?.source?.hash === hash &&
        previous?.full)
    if (!unchanged && !dryRun) {
      mkdirSync(path.dirname(out), { recursive: true })
      await sharp(bytes)
        .webp({ quality: FULL_QUALITY, effort: 6, smartSubsample: true })
        .toFile(out)
      registry.generated[publicPath(out)] = fileHash(readFileSync(out))
      registry.changed = true
    }
    if (existsSync(out)) {
      const size = statSync(out).size
      log(
        `  ${unchanged ? '=' : '✓'} ${publicPath(out)}  ${width} × ${height}  ${(size / 1024).toFixed(0)} KB`,
      )
    }
    entry.full = { src: publicPath(out), width, height }
  }
  return entry
}

/**
 * The entry of a source the user deleted after its variants were made: kept
 * (the page never requests the source: `missing`), with the files that still
 * exist. A custom mobile picture keeps its protection.
 */
async function orphanEntry(previous, registry, log) {
  if (!previous?.desktop || !existsSync(path.join(PUBLIC, previous.desktop.src))) return null
  const entry = { source: { ...previous.source, missing: true }, desktop: previous.desktop }
  const mobile = previous.mobile
  if (mobile) {
    const out = path.join(PUBLIC, mobile.src)
    const existing = await classifyOutput(registry, out, mobile, log)
    if (existing) {
      entry.mobile = {
        ...mobile,
        width: existing.width,
        height: existing.height,
        ...(existing.kind === 'custom' ? { custom: true } : {}),
      }
    }
  }
  if (previous.full && existsSync(path.join(PUBLIC, previous.full.src))) entry.full = previous.full
  log(`  ! ${previous.source.src}: la fuente ya no existe; se conservan sus variantes.`)
  return entry
}

/**
 * Register a scene whose source is no longer on disk. A desktop.webp is the
 * whole picture, so it can also establish the source rectangle the first time.
 * If a source was previously registered, keep its original coordinate system.
 * Never regenerate or replace a photograph here: both files may be handmade.
 */
async function existingSceneEntry(src, outDir, before, registry, log) {
  const desktopPath = path.join(outDir, 'desktop.webp')
  if (!existsSync(desktopPath)) return null
  const desktopBytes = readFileSync(desktopPath)
  const { width, height } = await sharp(desktopBytes).metadata()
  if (!width || !height) return null
  const source = before?.source ?? { src, width, height, hash: fileHash(desktopBytes) }
  const whole = { left: 0, top: 0, width: 1, height: 1 }
  const entry = {
    source: { ...source, missing: true },
    desktop: { src: publicPath(desktopPath), width, height, crop: whole },
  }
  await classifyOutput(registry, desktopPath, { width, height }, log)

  const mobilePath = path.join(outDir, 'mobile.webp')
  if (existsSync(mobilePath)) {
    const crop = cropAround(
      source.width,
      source.height,
      VARIANTS.mobile.width / VARIANTS.mobile.height,
      { x: 0.5, y: 0.5 },
    )
    const fraction = {
      left: round(crop.left / source.width),
      top: round(crop.top / source.height),
      width: round(crop.width / source.width),
      height: round(crop.height / source.height),
    }
    const scale = Math.min(
      1,
      VARIANTS.mobile.width / crop.width,
      VARIANTS.mobile.height / crop.height,
    )
    const existing = await classifyOutput(
      registry,
      mobilePath,
      {
        width: Math.round(crop.width * scale),
        height: Math.round(crop.height * scale),
      },
      log,
    )
    if (existing?.width && existing?.height) {
      entry.mobile = {
        src: publicPath(mobilePath),
        width: existing.width,
        height: existing.height,
        crop: before?.mobile?.crop ?? fraction,
        ...(existing.kind === 'custom' ? { custom: true } : {}),
      }
    }
  }
  if (before?.full && existsSync(path.join(PUBLIC, before.full.src))) entry.full = before.full
  log(`  ✓ ${src}: fuente ausente; se usan los fondos existentes de generated/.`)
  return entry
}

function writeManifest(file, comment, key, value, dryRun = false) {
  if (dryRun) return
  const text = JSON.stringify({ $comment: comment, [key]: value }, null, 2) + '\n'
  // Unchanged manifests are not rewritten (no needless reload of the page).
  if (existsSync(file) && readFileSync(file, 'utf8') === text) return
  writeFileSync(file, text)
}

/** Home carousel photographs (one source per collection). */
export async function optimizeCarousel({
  force = false,
  dryRun = false,
  log = console.log,
  registry: shared = null,
} = {}) {
  const registry = shared ?? readRegistry()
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
      registry,
      dryRun,
    })
    if (entry) collections[id] = entry
  }
  // Collections whose source the user removed keep their variants.
  for (const [id, before] of Object.entries(previous)) {
    if (collections[id]) continue
    const entry = await orphanEntry(before, registry, log)
    if (entry) collections[id] = entry
  }
  writeManifest(
    CAROUSEL_MANIFEST,
    'Generated by `npm run optimize:images` (tools/optimize-images.mjs). Do not edit: replace the source in public/images/carousel/ and run the command again.',
    'collections',
    collections,
    dryRun,
  )
  if (!shared) writeRegistry(registry, { dryRun })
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

/**
 * Backgrounds of all interior zones, for every collection (or one:
 * `collection`, as the Scene Editor asks). Entries of other collections are
 * kept as they were.
 */
export async function optimizeScenes({
  force = false,
  dryRun = false,
  collection = null,
  log = console.log,
  registry: shared = null,
} = {}) {
  const registry = shared ?? readRegistry()
  if (collection !== null && !SLUG.test(collection)) throw new Error('Colección no válida.')
  const previous = readJson(SCENES_MANIFEST, { photos: {} }).photos ?? {}
  const photos =
    collection === null
      ? {}
      : Object.fromEntries(
          Object.entries(previous).filter(
            ([src]) => !src.startsWith(`/images/scenes/${collection}/`),
          ),
        )
  const folders = existsSync(SCENES_DIR)
    ? readdirSync(SCENES_DIR, { withFileTypes: true })
        .filter((entry) => entry.isDirectory() && SLUG.test(entry.name))
        .map((entry) => entry.name)
        .sort()
    : []
  for (const id of folders) {
    if (collection !== null && id !== collection) continue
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
      const entry = await processSource({
        file,
        outDir: path.join(folder, 'generated', base),
        centre: { x: 0.5, y: 0.5 },
        previous: previous[publicPath(file)],
        force,
        log,
        full: true,
        registry,
        dryRun,
      })
      if (entry) photos[entry.source.src] = entry
    }
    // Sources removed after generating variants, and pairs created manually
    // before ever running the optimiser (e.g. the small Ayurveda photographs).
    const generated = path.join(folder, 'generated')
    const variantFolders = existsSync(generated)
      ? readdirSync(generated, { withFileTypes: true })
          .filter((entry) => entry.isDirectory())
          .map((entry) => entry.name)
          .sort()
      : []
    for (const base of variantFolders) {
      if (names.has(base) || (!PEDESTAL_NAME.test(base) && !BACKGROUND_NAME.test(base))) continue
      const prefix = `/images/scenes/${id}/`
      const oldSrc = Object.keys(previous).find(
        (src) =>
          src.startsWith(prefix) && src.slice(prefix.length).replace(/\.[^.]+$/, '') === base,
      )
      const src = oldSrc ?? `${prefix}${base}.webp`
      const entry = await existingSceneEntry(
        src,
        path.join(generated, base),
        previous[src],
        registry,
        log,
      )
      if (entry) photos[src] = entry
    }
  }
  writeManifest(
    SCENES_MANIFEST,
    'Generated by `npm run optimize:images` (tools/optimize-images.mjs) or the Scene Editor. Do not edit: put the photograph in public/images/scenes/<collection>/ (ingredients.webp, ingredients-<name>.webp, scene-wide.webp or scene-wide-2.webp) or its desktop.webp/mobile.webp pair in generated/<name>/ and run the command again.',
    'photos',
    photos,
    dryRun,
  )
  if (!shared) writeRegistry(registry, { dryRun })
  log(`${Object.keys(photos).length} fotografías de escena → src/data/sceneImages.json`)
  return photos
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href
if (isMain) {
  const args = process.argv.slice(2)
  const force = args.includes('--force')
  const collection =
    args.find((arg) => arg.startsWith('--collection='))?.slice('--collection='.length) ?? null
  if (collection !== null && !SLUG.test(collection)) throw new Error('Colección no válida.')
  if (
    !existsSync(SCENES_DIR) ||
    (collection !== null && !existsSync(path.join(SCENES_DIR, collection)))
  ) {
    throw new Error(
      'No se encuentra la carpeta de imágenes de las escenas. Conserva la carpeta public del proyecto.',
    )
  }
  const dryRun = args.includes('--dry-run') || args.includes('--check')
  const registry = readRegistry()
  const unprotect = args.filter((arg) => arg.startsWith('--unprotect=')).map((arg) => arg.slice(12))
  for (const key of unprotect) {
    if (registry.protected[key]) {
      Reflect.deleteProperty(registry.protected, key)
      registry.changed = true
      console.log(`Desprotegido: ${key}. Bórralo o renómbralo si quieres que el script lo genere.`)
    } else console.log(`No estaba protegido: ${key}`)
  }
  const before = Object.keys(registry.protected).length
  console.log(
    `Comprobación previa: ${before} fondos protegidos en tools/protected-backgrounds.json${dryRun ? ' · modo --dry-run: no se escribe nada' : ''}${force ? ' · --force: solo regenera lo generado por el script' : ''}.`,
  )
  for (const key of Object.keys(registry.protected).sort()) console.log(`  🔒 ${key}`)
  console.log('')
  if (collection === null) {
    await optimizeCarousel({ force, dryRun, registry })
    console.log('')
  }
  await optimizeScenes({ force, dryRun, registry, collection })
  writeRegistry(registry, { dryRun })
  const after = Object.keys(registry.protected).length
  console.log('')
  console.log(
    `${after} fondos personalizados protegidos${after > before ? ` (${after - before} nuevos)` : ''}. Ninguno se ha modificado.`,
  )
}
