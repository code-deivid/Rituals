// Phase 4.5 — smaller copies of the site's pictures, for `srcset` (`npm run optimize:sizes`).
//
// The pictures you made are never modified, moved or re-encoded in place: every
// copy is written under public/images/sizes/, mirroring the original's path
// (/images/scenes/jing/generated/scene-wide/mobile.webp →
// /images/sizes/scenes/jing/generated/scene-wide/mobile-1440.webp), a folder
// that neither `npm run optimize:images` nor the Scene Editor's asset library
// reads. The manifest src/data/imageSizes.json lists their widths by original
// the site keeps naming the original everywhere (compositions, calibrations,
// the editor) and only adds the copies as smaller `srcset` candidates, next to
// the original itself. The browser then downloads the smallest file that still
// has at least as many pixels as the screen draws, so nothing is upscaled.
//
// What gets copies (always smaller than the original; never larger):
//   backgrounds (image manifests: carousel and scenes, desktop and mobile files)
//     landscape: 1920 and 2560 px wide; portrait: 1080 and 1440 px wide
//     (WebP q85, effort 6; chosen in PERFORMANCE-PHASE-4.5.md §2)
//   ingredient photographs (public/images/ingredients): 320 and 480 px
//   decor cut-outs placed in a composition (src/data/scenes/<collection>/<zone>.json,
//     any screen class): 256, 384, 512 and 768 px, with their transparency
//     (lossy colour q85, lossless alpha). Since Phase 4.5.1, cut-outs that only
//     sit in the Scene Editor's library get no copies: the library still lists
//     every original, and an element placed later is drawn from its original
//     until this command is run again (`--check` lists it, without failing).
// A copy is only kept when it saves at least 25 % of the original's bytes.
//
// Phase 4.5.1 — previews: every scene background of at least 150 KB also gets
// a light preview (360 px wide if portrait, 640 px if landscape, WebP q60,
// `<name>-preview.webp`). It is not a srcset candidate: the ritual shows it
// under the real picture while that one is still on its way (a move that
// could not wait for it), so a zone never appears black or without its
// pedestal; the real picture then fades in over it.
//
// A copy is made again when its original changed (SHA-256 in the manifest). If
// you replace a picture, run the command again; `--check` lists stale entries
// and exits with an error (tests/imageSizes.test.ts runs it), and the site
// ignores the copies of a picture whose size no longer matches the manifest.
//
//   npm run optimize:sizes            make what is missing or stale
//   npm run optimize:sizes -- --check only report
//   npm run optimize:sizes -- --force make everything again
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import * as prettier from 'prettier'
import sharp from 'sharp'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const PUBLIC = path.join(ROOT, 'public')
const MANIFEST = path.join(ROOT, 'src/data/imageSizes.json')
// Hashes and kinds, for this script only (the site imports the compact MANIFEST).
const REGISTRY = path.join(ROOT, 'tools/image-sizes-registry.json')
const SIZES_PREFIX = '/images/sizes'
const MIN_SAVING = 0.25

const LADDERS = {
  landscape: [1920, 2560],
  portrait: [1080, 1440],
  ingredient: [320, 480],
  decor: [256, 384, 512, 768],
}
const PREVIEW = { portrait: 360, landscape: 640, minBytes: 150 * 1024 }
const PREVIEW_ENCODE = { quality: 60, effort: 6, smartSubsample: true }
const previewSrc = (src) =>
  `${SIZES_PREFIX}${src.replace(/^\/images/, '').replace(/\.[a-z0-9]+$/i, '')}-preview.webp`
const ENCODE = {
  background: { quality: 85, effort: 6, smartSubsample: true },
  ingredient: { quality: 85, effort: 6, smartSubsample: true },
  decor: { quality: 85, alphaQuality: 100, effort: 6, smartSubsample: true },
}

const args = new Set(process.argv.slice(2))
const CHECK = args.has('--check')
const FORCE = args.has('--force')

const hashOf = (buffer) => createHash('sha256').update(buffer).digest('hex').slice(0, 12)
const disk = (src) => path.join(PUBLIC, ...src.split('/').filter(Boolean))
const sizeSrc = (src, width) =>
  `${SIZES_PREFIX}${src.replace(/^\/images/, '').replace(/\.[a-z0-9]+$/i, '')}-${width}.webp`

function walk(folder, out = []) {
  if (!existsSync(folder)) return out
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    const full = path.join(folder, entry.name)
    if (entry.isDirectory()) walk(full, out)
    else if (/\.(webp|png|jpe?g)$/i.test(entry.name)) out.push(full)
  }
  return out
}
const publicPath = (file) => `/${path.relative(PUBLIC, file).replaceAll('\\', '/')}`

/** Every file the image manifests can draw (src, kind); `only`: one manifest. */
function backgrounds(only) {
  const files = new Map()
  const visit = (value) => {
    if (!value || typeof value !== 'object') return
    if (typeof value.src === 'string' && typeof value.width === 'number' && !value.missing) {
      files.set(value.src, 'background')
    }
    for (const child of Object.values(value)) visit(child)
  }
  for (const name of only ? [only] : ['carouselImages.json', 'sceneImages.json']) {
    visit(JSON.parse(readFileSync(path.join(ROOT, 'src/data', name), 'utf8')))
  }
  return files
}

function inputs() {
  const files = backgrounds()
  for (const file of walk(path.join(PUBLIC, 'images/ingredients'))) {
    files.set(publicPath(file), 'ingredient')
  }
  for (const src of placedCutouts()) files.set(src, 'decor')
  return [...files].filter(([src]) => existsSync(disk(src)))
}

/** Every cut-out a composition places, on any screen class. */
function placedCutouts() {
  const placed = new Set()
  const folder = path.join(ROOT, 'src/data/scenes')
  for (const collection of existsSync(folder) ? readdirSync(folder) : []) {
    for (const name of readdirSync(path.join(folder, collection))) {
      if (!name.endsWith('.json')) continue
      const composition = JSON.parse(readFileSync(path.join(folder, collection, name), 'utf8'))
      for (const items of Object.values(composition.breakpoints ?? {})) {
        for (const item of items ?? []) {
          const src = item?.asset?.src
          if (typeof src === 'string' && /\.webp$/i.test(src) && !src.startsWith(SIZES_PREFIX)) {
            placed.add(src)
          }
        }
      }
    }
  }
  return placed
}

function ladder(kind, width, height) {
  if (kind === 'background') return width >= height ? LADDERS.landscape : LADDERS.portrait
  return LADDERS[kind]
}

const registry = existsSync(REGISTRY) ? JSON.parse(readFileSync(REGISTRY, 'utf8')) : {}
const previous = registry.files ?? {}
const previousPreviews = registry.previews ?? {}
const next = {}
const nextPreviews = {}
const stale = []
// Pictures with no copies yet (a cut-out just placed): drawn from the original.
const waiting = []
let made = 0
let savedBytes = 0

for (const [src, kind] of inputs().sort(([a], [b]) => a.localeCompare(b))) {
  const buffer = readFileSync(disk(src))
  const hash = hashOf(buffer)
  const meta = await sharp(buffer).metadata()
  const { width, height } = meta
  const old = previous[src]
  const widths = ladder(kind, width, height).filter((w) => w < width * 0.9)
  if (!widths.length) continue
  const upToDate =
    old && old.hash === hash && old.sizes.every((w) => existsSync(disk(sizeSrc(src, w))))
  if (CHECK) {
    if (old && !upToDate) stale.push(src)
    else if (!old) waiting.push(src)
    if (old) next[src] = old
    continue
  }
  if (upToDate && !FORCE) {
    next[src] = old
    continue
  }
  const sizes = []
  for (const w of widths) {
    const h = Math.round((height * w) / width)
    const out = sizeSrc(src, w)
    mkdirSync(path.dirname(disk(out)), { recursive: true })
    const encoded = await sharp(buffer)
      .resize(w, h, { kernel: 'lanczos3' })
      .webp(ENCODE[kind === 'background' ? 'background' : kind])
      .toBuffer()
    if (encoded.length > buffer.length * (1 - MIN_SAVING)) {
      rmSync(disk(out), { force: true })
      continue
    }
    writeFileSync(disk(out), encoded)
    sizes.push({ src: out, width: w, height: h, bytes: encoded.length })
    savedBytes += buffer.length - encoded.length
    made++
  }
  for (const w of old?.sizes ?? []) {
    if (!sizes.some((s) => s.width === w)) rmSync(disk(sizeSrc(src, w)), { force: true })
  }
  if (sizes.length) next[src] = { kind, width, height, hash, sizes: sizes.map((s) => s.width) }
  console.log(
    `  ${sizes.length ? '✓' : '·'} ${src} (${width}×${height}, ${Math.round(buffer.length / 1024)} KB)` +
      sizes.map((s) => ` → ${s.width} px ${Math.round(s.bytes / 1024)} KB`).join(','),
  )
}

// --- Previews of the scene backgrounds ---
for (const [src] of [...backgrounds('sceneImages.json')].sort(([a], [b]) => a.localeCompare(b))) {
  if (!existsSync(disk(src))) continue
  const buffer = readFileSync(disk(src))
  if (buffer.length < PREVIEW.minBytes) continue
  const hash = hashOf(buffer)
  const old = previousPreviews[src]
  const upToDate = old && old.hash === hash && existsSync(disk(previewSrc(src)))
  if (CHECK) {
    if (!upToDate) stale.push(`${src} (preview)`)
    if (old) nextPreviews[src] = old
    continue
  }
  if (upToDate && !FORCE) {
    nextPreviews[src] = old
    continue
  }
  const { width, height } = await sharp(buffer).metadata()
  const w = height > width ? PREVIEW.portrait : PREVIEW.landscape
  const encoded = await sharp(buffer)
    .resize(w, Math.round((height * w) / width), { kernel: 'lanczos3' })
    .webp(PREVIEW_ENCODE)
    .toBuffer()
  mkdirSync(path.dirname(disk(previewSrc(src))), { recursive: true })
  writeFileSync(disk(previewSrc(src)), encoded)
  nextPreviews[src] = { width, height, hash, preview: w }
  made++
  console.log(`  ✓ ${src} → vista previa ${w} px ${Math.round(encoded.length / 1024)} KB`)
}

if (CHECK) {
  if (stale.length) {
    console.error(
      `Copias desactualizadas (ejecuta npm run optimize:sizes):\n  ${stale.join('\n  ')}`,
    )
    process.exit(1)
  }
  if (waiting.length) {
    console.log(
      `Sin copias todavía (se dibujan con su original; ejecuta npm run optimize:sizes):\n  ${waiting.join('\n  ')}`,
    )
  }
  console.log('imageSizes.json al día.')
} else {
  // Copies of pictures that no longer exist are removed with their entry.
  for (const [src, entry] of Object.entries(previous)) {
    if (next[src]) continue
    for (const w of entry.sizes) rmSync(disk(sizeSrc(src, w)), { force: true })
  }
  for (const src of Object.keys(previousPreviews)) {
    if (!nextPreviews[src]) rmSync(disk(previewSrc(src)), { force: true })
  }
  writeFileSync(
    REGISTRY,
    `${JSON.stringify(
      {
        $comment:
          'Written by `npm run optimize:sizes` (tools/image-sizes.mjs): hash and kind of every original with smaller copies. Do not edit.',
        files: next,
        previews: nextPreviews,
      },
      null,
      2,
    )}\n`,
  )
  // Compact, because the site imports it: [width, height, ...copy widths] per
  // original; a copy's path follows from the original and its width.
  const compact = Object.fromEntries(
    Object.entries(next).map(([src, e]) => [src, [e.width, e.height, ...e.sizes]]),
  )
  const manifestText = `${JSON.stringify({
    $comment:
      'Generated by `npm run optimize:sizes` (tools/image-sizes.mjs). Per original: [width, height, ...widths of its smaller copies]; /images/x/y.webp at width W is /images/sizes/x/y-W.webp. The originals are never modified. Do not edit.',
    files: compact,
    // [width, height] of the original; its preview is <name>-preview.webp.
    previews: Object.fromEntries(
      Object.entries(nextPreviews).map(([src, e]) => [src, [e.width, e.height]]),
    ),
  })}\n`
  // In the project's style (`prettier --check src`).
  const options = (await prettier.resolveConfig(MANIFEST)) ?? {}
  writeFileSync(MANIFEST, await prettier.format(manifestText, { ...options, filepath: MANIFEST }))
  console.log(
    `${made} copias escritas; ${Math.round(savedBytes / 1048576)} MB menos que sus originales.`,
  )
}
