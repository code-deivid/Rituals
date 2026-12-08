// Types of tools/optimize-images.mjs, for the Scene Editor's dev server.
type Log = (line: string) => void

export function optimizeCarousel(options?: { force?: boolean; log?: Log }): Promise<unknown>

/** Writes the variants of the collection's backgrounds; returns the manifest entries by source. */
export function optimizeScenes(options?: {
  force?: boolean
  collection?: string | null
  log?: Log
}): Promise<Record<string, unknown>>
