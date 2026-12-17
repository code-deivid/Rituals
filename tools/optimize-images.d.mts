// Types of tools/optimize-images.mjs, for the Scene Editor's dev server.
type Log = (line: string) => void

export function optimizeCarousel(options?: {
  force?: boolean
  dryRun?: boolean
  log?: Log
}): Promise<unknown>

/** Writes the variants of the collection's backgrounds; returns the manifest entries by source. */
export function optimizeScenes(options?: {
  force?: boolean
  dryRun?: boolean
  collection?: string | null
  log?: Log
}): Promise<Record<string, unknown>>

/** Protected (custom) backgrounds and the hashes of the files the script wrote. */
export interface Registry {
  protected: Record<string, { hash: string; width: number; height: number; [key: string]: unknown }>
  generated: Record<string, string>
  /** The registry file exists: an unknown mobile.webp is the user's. */
  complete?: boolean
  changed: boolean
}

export function readRegistry(): Registry
export function writeRegistry(registry: Registry, options?: { dryRun?: boolean }): void

/** Who made an existing output: null (missing), generated (this script) or custom (the user). */
export function classifyOutput(
  registry: Registry,
  out: string,
  expected: { width: number; height: number },
  log: Log,
): Promise<{ kind: 'generated' | 'custom'; width: number; height: number } | null>
