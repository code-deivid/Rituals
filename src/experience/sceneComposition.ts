import { shallowReactive, shallowRef } from 'vue'
import type { ViewportSize } from './choreography'
import { isRetiredZone, type Breakpoint, type SceneComposition } from './compositionSchema'

/**
 * The saved scene compositions (src/data/scenes/<collection>/<zone>.json),
 * bundled with the site: production reads them directly, without the editor
 * and without localStorage.
 */
const files = import.meta.glob<SceneComposition>('../data/scenes/*/*.json', {
  eager: true,
  import: 'default',
})

const saved = new Map<string, SceneComposition>()
for (const composition of Object.values(files)) {
  // A file of a retired zone, if one is left behind, is simply not used.
  if (isRetiredZone(composition.zone)) continue
  saved.set(compositionKey(composition.collection, composition.zone), composition)
}

export function compositionKey(collection: string, zone: string): string {
  return `${collection}/${zone}`
}

/** Screen class of a viewport: phones, tablets (and portrait screens), desktops. */
export function breakpointOf({ width, height }: ViewportSize): Breakpoint {
  if (width < 640) return 'mobile'
  if (width < 1024 || height > width * 1.05) return 'tablet'
  return 'desktop'
}

/**
 * Development only: the Scene Editor draws its working copies through these
 * hooks. In a production build `devScene` is `null` and every branch that uses
 * it is removed.
 */
export const devScene = import.meta.env.DEV
  ? {
      /** Working copies shown instead of the saved files while the editor is open. */
      overrides: shallowReactive(new Map<string, SceneComposition>()),
      /** Files saved from the editor (the page does not reload). */
      saved: shallowReactive(new Map<string, SceneComposition>()),
      /** Draw this screen class whatever the viewport (editor preview). */
      breakpoint: shallowRef<Breakpoint | null>(null),
      /** «Congelado»: the scenes keep still (no cursor parallax, no drift) while edited. */
      frozen: shallowRef(false),
      /**
       * An element is being moved on the editor's stage: the cursor parallax
       * keeps its target, so the element follows the pointer 1:1 (frozen or not).
       */
      held: shallowRef(false),
      /** The open ritual experience, so the editor can move between its zones. */
      ritual: shallowRef<{
        collection: string
        /** The product has arrived: the zones can be travelled. */
        ready: () => boolean
        zone: () => number
        goTo: (index: number) => void
      } | null>(null),
    }
  : null

/** Saved composition of a scene (the editor's working copy while it edits). */
export function getComposition(collection: string, zone: string): SceneComposition | null {
  const key = compositionKey(collection, zone)
  if (import.meta.env.DEV && devScene) {
    const working = devScene.overrides.get(key) ?? devScene.saved.get(key)
    if (working) return working
  }
  return saved.get(key) ?? null
}

/** Every saved composition (tests and the editor). */
export function savedCompositions(): SceneComposition[] {
  return [...saved.values()]
}
