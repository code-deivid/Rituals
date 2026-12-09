/**
 * How the words of the carousel change from one collection to the next.
 *
 * - `fluida` (Phase 4.3.1, production): the palette colour eases on the title,
 *   the only visible text that inherits it. Same timing, curve and colours as
 *   `original`; the caption keeps its fade, rise and blur (compositor).
 * - `original`: the colour eases on the whole section. `color` is inherited,
 *   so every descendant's style is recomputed on every frame (≈ 4× the style
 *   work of a collection change on mobile).
 *
 * Production uses `DEFAULT_COLLECTION_TRANSITION` (a build can override it with
 * `VITE_COLLECTION_TRANSITION`, used for A/B measurements). In development only,
 * `?transicion=original` or `?transicion=fluida` picks one, to compare them; the
 * parameter is not read, nor present, in a production bundle.
 */
export type CollectionTransition = 'original' | 'fluida'

export const DEFAULT_COLLECTION_TRANSITION: CollectionTransition = 'fluida'

function parse(value: unknown): CollectionTransition | null {
  return value === 'original' || value === 'fluida' ? value : null
}

/** The variant asked in the address (development comparison). */
export function askedTransition(search: string): unknown {
  return new URLSearchParams(search).get('transicion')
}

export function resolveCollectionTransition(
  asked: unknown,
  buildDefault?: unknown,
): CollectionTransition {
  return parse(asked) ?? parse(buildDefault) ?? DEFAULT_COLLECTION_TRANSITION
}

/** The variant of this page load. */
export const collectionTransition: CollectionTransition = resolveCollectionTransition(
  import.meta.env.DEV && typeof location !== 'undefined' ? askedTransition(location.search) : null,
  import.meta.env.VITE_COLLECTION_TRANSITION,
)
