import manifest from '../data/imageSizes.json'

/**
 * Smaller copies of the site's pictures (Phase 4.5), for `srcset`.
 *
 * `npm run optimize:sizes` (tools/image-sizes.mjs) writes them under
 * /images/sizes/ and lists them in src/data/imageSizes.json by original file.
 * The original keeps being the picture everywhere (compositions, calibrations,
 * Scene Editor): the copies are only extra candidates of its `srcset`, next to
 * the original itself, so the browser downloads the smallest file that still
 * has at least the pixels the screen draws, and never upscales a copy where
 * the original would have been sharper.
 *
 * A picture whose size no longer matches the manifest (replaced by the user
 * without running the command again) keeps only its original.
 */

export interface SizedFile {
  src: string
  width: number
}

/** [width, height, ...widths of the copies, smallest first] of an original. */
type Entry = number[]

/** Where the copy of `src` at `width` px is (the rule of tools/image-sizes.mjs). */
export function sizeSrc(src: string, width: number): string {
  const path = src.replace(/^\/images/, '').replace(/\.[a-z0-9]+$/i, '')
  return `/images/sizes${path}-${String(width)}.webp`
}

const FILES = (manifest as { files: Record<string, Entry | undefined> }).files
const PREVIEWS = (manifest as { previews?: Record<string, number[] | undefined> }).previews ?? {}

/**
 * The light preview of a scene background (Phase 4.5.1: 360 or 640 px, a few
 * dozen KB), drawn under the real picture while that one is on its way. Null
 * without one, or when the picture's size no longer matches the manifest.
 */
export function previewOf(file: { src: string; width: number; height: number }): string | null {
  const entry = PREVIEWS[file.src]
  if (!entry || entry[0] !== file.width || entry[1] !== file.height) return null
  const path = file.src.replace(/^\/images/, '').replace(/\.[a-z0-9]+$/i, '')
  return `/images/sizes${path}-preview.webp`
}

/** The copies of a picture (smallest first), if it has any for this size. */
export function sizesOf(file: { src: string; width: number; height: number }): SizedFile[] {
  const entry = FILES[file.src]
  if (!entry || entry[0] !== file.width || entry[1] !== file.height) return []
  return entry.slice(2).map((width) => ({ src: sizeSrc(file.src, width), width }))
}

/**
 * The original as the manifest measured it, for pictures whose data does not
 * record a size (ingredient photographs). Null without copies.
 */
export function measured(src: string): { src: string; width: number; height: number } | null {
  const entry = FILES[src]
  const [width, height] = entry ?? []
  return width && height ? { src, width, height } : null
}

/**
 * A `srcset` of the given files plus their copies, by width (duplicates
 * dropped, the first file of each width kept; files in `failed` left out),
 * or undefined when there is only one candidate.
 *
 * `maxWidth` (Phase 4.5.1, phone backgrounds): candidates wider than it are
 * left out as long as a narrower one remains, so even a 3× phone never
 * downloads more than that; the `srcset` is then kept even with a single
 * candidate, so the `src` (the original) is never the one downloaded.
 */
export function srcsetOf(
  files: readonly { src: string; width: number; height: number }[],
  failed: ReadonlySet<string> = new Set(),
  maxWidth = Infinity,
): string | undefined {
  const byWidth = new Map<number, string>()
  for (const file of files) {
    for (const candidate of [...sizesOf(file), { src: file.src, width: file.width }]) {
      if (failed.has(candidate.src)) continue
      if (!byWidth.has(candidate.width)) byWidth.set(candidate.width, candidate.src)
    }
  }
  const capped = new Map([...byWidth].filter(([width]) => width <= maxWidth))
  if (capped.size > 0 && capped.size < byWidth.size) return srcsetText(capped)
  if (byWidth.size < 2) return undefined
  return srcsetText(byWidth)
}

function srcsetText(byWidth: ReadonlyMap<number, string>): string {
  return [...byWidth]
    .sort(([a], [b]) => a - b)
    .map(([width, src]) => `${src} ${String(width)}w`)
    .join(', ')
}
