/**
 * Scene compositions: the decorative layers of one photographic scene (one
 * collection, one zone), saved as JSON in `src/data/scenes/<collection>/<zone>.json`.
 *
 * This module is pure (no DOM, no Vue, no path aliases): the Scene Editor, the
 * dev-server plugin that writes the files (tools/sceneEditorServer.ts) and the
 * tests share it. Production only uses `itemsFor` (the rest is tree-shaken):
 * the saved files are trusted data, checked by the tests.
 *
 * Coordinates are fractions of the scene photograph, so every element keeps
 * its place on the table whatever the crop of the picture (`coverRect`).
 */

export const COMPOSITION_VERSION = 1

/** Screen classes with their own composition. */
export const BREAKPOINTS = ['desktop', 'tablet', 'mobile'] as const
export type Breakpoint = (typeof BREAKPOINTS)[number]

/** Zones that can hold a photographic scene (same names as `ZONES`). */
export const COMPOSITION_ZONES = ['presentation', 'ingredients', 'properties', 'closing'] as const
export type CompositionZone = (typeof COMPOSITION_ZONES)[number]

/** Slow ambient loop of a floating element. */
export interface DecorDrift {
  /** Furthest offset from its place, in px (x right, y down). */
  x: number
  y: number
  /** Furthest rotation, in degrees. */
  rotate: number
  /** Duration of one loop, in seconds. */
  seconds: number
  /** Where in its loop it starts (0–1), so elements never move in step. */
  phase: number
}

/** Contact shadow on the table, under an object standing on it. */
export interface DecorShadow {
  /** Width and height, as fractions of the element's width. */
  width: number
  height: number
  opacity: number
  /** Shift away from the light, as a fraction of the element's width. */
  offsetX: number
}

/** One instance of an image in a scene. Several instances may share an image. */
export interface DecorItem {
  /** Unique within its breakpoint (`a-z`, `0-9`, `-`). */
  id: string
  /** Label in the editor's hierarchy. */
  name: string
  /** Transparent WebP under /public/images/scenes/<collection>/parallax/, and its native size. */
  asset: { src: string; width: number; height: number }
  /** Where the anchor point sits in the picture (0–1; slightly outside is allowed). */
  x: number
  y: number
  /** Uniform scale: displayed width as a fraction of the picture width. */
  size: number
  /** Degrees. */
  rotate: number
  /** Mirror horizontally. */
  flip: boolean
  /** Point of the element placed at x/y, as fractions of its own box. */
  anchor: { x: number; y: number }
  /**
   * Depth (Z): distance towards the viewer, as the px the element travels at
   * the furthest cursor position. 0 = on the wall; far petals 5–15, middle
   * 15–40, near 40–80, foreground 80–120. It also sets its extra travel while
   * the scene slides between zones.
   */
  depth: number
  /** Share of the parallax on each axis (1 = all of `depth`; 0.15 = resting on the table). */
  parallax: { x: number; y: number }
  /** Behind the product (photograph layer) or in front of it (under the texts). */
  layer: 'back' | 'front'
  /** Drawing order within its layer (higher on top). Independent of the depth. */
  order: number
  opacity: number
  /** Optical blur, in px (keep it for the few nearest elements). */
  blur: number
  /** Brightness relative to the scene's decor tone (1 = same). */
  light: number
  shadow: DecorShadow | null
  /** Ambient animation (floating elements). */
  drift: DecorDrift | null
  visible: boolean
  /** Editor only: protected from accidental changes. */
  locked: boolean
}

export interface SceneComposition {
  version: typeof COMPOSITION_VERSION
  collection: string
  zone: CompositionZone
  /**
   * One list per screen class. `null`: same as the next larger one (mobile →
   * tablet → desktop).
   */
  breakpoints: { desktop: DecorItem[]; tablet: DecorItem[] | null; mobile: DecorItem[] | null }
}

/** Limits of every numeric property (the editor's sliders use them too). */
export const LIMITS = {
  position: [-0.5, 1.5],
  size: [0.002, 1],
  rotate: [-360, 360],
  anchor: [-1, 2],
  depth: [0, 200],
  parallax: [0, 3],
  order: [-999, 999],
  opacity: [0, 1],
  blur: [0, 10],
  light: [0.2, 2],
  shadowSize: [0, 4],
  shadowOffset: [-2, 2],
  driftOffset: [-60, 60],
  driftRotate: [-90, 90],
  driftSeconds: [4, 120],
  phase: [0, 1],
  assetSide: [1, 8192],
} as const satisfies Record<string, readonly [number, number]>

export const MAX_ITEMS = 200
const ID = /^[a-z0-9][a-z0-9-]{0,63}$/
const SLUG = /^[a-z0-9][a-z0-9-]{0,31}$/

export function isCollectionSlug(value: unknown): value is string {
  return typeof value === 'string' && SLUG.test(value)
}

/** Where the decor images of a collection live (and nowhere else). */
export function assetFolder(collection: string): string {
  return `/images/scenes/${collection}/parallax/`
}

export function isAssetPath(src: string, collection: string): boolean {
  const folder = assetFolder(collection)
  if (!src.startsWith(folder)) return false
  const rest = src.slice(folder.length)
  return /^(?:[a-z0-9_-]+\/)*[a-z0-9_-]+\.webp$/i.test(rest)
}

/**
 * The only file a composition may be saved to: `<collection>/<zone>.json`
 * under src/data/scenes, or `null` when the names are not valid. Never built
 * from a path sent by the browser.
 */
export function compositionFile(collection: unknown, zone: unknown): string | null {
  if (!isCollectionSlug(collection)) return null
  if (!COMPOSITION_ZONES.includes(zone as CompositionZone)) return null
  return `${collection}/${zone as CompositionZone}.json`
}

/** The items drawn on a screen class, following the inheritance. */
export function itemsFor(composition: SceneComposition, breakpoint: Breakpoint): DecorItem[] {
  const { desktop, tablet, mobile } = composition.breakpoints
  if (breakpoint === 'mobile') return mobile ?? tablet ?? desktop
  if (breakpoint === 'tablet') return tablet ?? desktop
  return desktop
}

/** Which breakpoint a screen class inherits from, when it has no list of its own. */
export function inheritedFrom(
  composition: SceneComposition,
  breakpoint: Breakpoint,
): Breakpoint | null {
  const { tablet, mobile } = composition.breakpoints
  if (breakpoint === 'desktop') return null
  if (breakpoint === 'tablet') return tablet ? null : 'desktop'
  if (mobile) return null
  return tablet ? 'tablet' : 'desktop'
}

export type ValidationResult =
  { ok: true; value: SceneComposition } | { ok: false; errors: string[] }

/**
 * Checks untrusted data (an imported file, a request body) and returns a clean
 * copy: unknown fields are dropped, so nothing unexpected reaches the files.
 */
export function validateComposition(input: unknown): ValidationResult {
  const errors: string[] = []
  const fail = (path: string, message: string) => {
    if (errors.length < 50) errors.push(`${path}: ${message}`)
  }

  if (!isObject(input)) return { ok: false, errors: ['La composición debe ser un objeto JSON.'] }
  if (input.version !== COMPOSITION_VERSION) {
    fail('version', `debe ser ${COMPOSITION_VERSION}`)
  }
  const collection = input.collection
  if (typeof collection !== 'string' || !SLUG.test(collection)) {
    fail('collection', 'identificador no válido')
  }
  const zone = input.zone
  if (!COMPOSITION_ZONES.includes(zone as CompositionZone)) fail('zone', 'zona desconocida')
  const breakpoints = input.breakpoints
  if (!isObject(breakpoints)) {
    fail('breakpoints', 'falta el objeto con desktop, tablet y mobile')
    return { ok: false, errors }
  }

  const lists: Partial<Record<Breakpoint, DecorItem[] | null>> = {}
  for (const breakpoint of BREAKPOINTS) {
    const list = breakpoints[breakpoint]
    if (list === null && breakpoint !== 'desktop') {
      lists[breakpoint] = null
      continue
    }
    if (!Array.isArray(list)) {
      fail(
        `breakpoints.${breakpoint}`,
        breakpoint === 'desktop' ? 'debe ser una lista' : 'debe ser una lista o null',
      )
      continue
    }
    if (list.length > MAX_ITEMS) fail(`breakpoints.${breakpoint}`, `más de ${MAX_ITEMS} elementos`)
    const ids = new Set<string>()
    lists[breakpoint] = list.map((raw, index) => {
      const item = readItem(
        raw,
        `${breakpoint}[${index}]`,
        typeof collection === 'string' ? collection : '',
        fail,
      )
      if (ids.has(item.id)) fail(`${breakpoint}[${index}].id`, `«${item.id}» está repetido`)
      ids.add(item.id)
      return item
    })
  }

  if (errors.length > 0) return { ok: false, errors }
  return {
    ok: true,
    value: {
      version: COMPOSITION_VERSION,
      collection: collection as string,
      zone: zone as CompositionZone,
      breakpoints: {
        desktop: lists.desktop ?? [],
        tablet: lists.tablet ?? null,
        mobile: lists.mobile ?? null,
      },
    },
  }
}

type Fail = (path: string, message: string) => void

function readItem(raw: unknown, path: string, collection: string, fail: Fail): DecorItem {
  const item = isObject(raw) ? raw : {}
  if (!isObject(raw)) fail(path, 'debe ser un objeto')
  const num = (value: unknown, key: string, [min, max]: readonly [number, number]) => {
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      fail(`${path}.${key}`, 'debe ser un número')
      return min
    }
    if (value < min || value > max) fail(`${path}.${key}`, `fuera de rango (${min} a ${max})`)
    return value
  }
  const bool = (value: unknown, key: string) => {
    if (typeof value !== 'boolean') fail(`${path}.${key}`, 'debe ser true o false')
    return value === true
  }

  const id = typeof item.id === 'string' ? item.id : ''
  if (!ID.test(id)) fail(`${path}.id`, 'solo minúsculas, números y guiones (máx. 64)')
  const name = typeof item.name === 'string' ? item.name.trim() : ''
  if (!name || name.length > 80) fail(`${path}.name`, 'nombre vacío o demasiado largo')

  const asset = isObject(item.asset) ? item.asset : {}
  const src = typeof asset.src === 'string' ? asset.src : ''
  if (!isAssetPath(src, collection)) {
    fail(`${path}.asset.src`, `debe ser un .webp dentro de ${assetFolder(collection)}`)
  }
  const anchor = isObject(item.anchor) ? item.anchor : {}
  const parallax = isObject(item.parallax) ? item.parallax : {}
  const layer = item.layer
  if (layer !== 'back' && layer !== 'front') fail(`${path}.layer`, 'debe ser back o front')
  const order = num(item.order, 'order', LIMITS.order)
  if (!Number.isInteger(order)) fail(`${path}.order`, 'debe ser un entero')

  let shadow: DecorShadow | null = null
  if (item.shadow !== null) {
    const raw = isObject(item.shadow) ? item.shadow : {}
    if (!isObject(item.shadow)) fail(`${path}.shadow`, 'debe ser un objeto o null')
    shadow = {
      width: num(raw.width, 'shadow.width', LIMITS.shadowSize),
      height: num(raw.height, 'shadow.height', LIMITS.shadowSize),
      opacity: num(raw.opacity, 'shadow.opacity', LIMITS.opacity),
      offsetX: num(raw.offsetX, 'shadow.offsetX', LIMITS.shadowOffset),
    }
  }
  let drift: DecorDrift | null = null
  if (item.drift !== null) {
    const raw = isObject(item.drift) ? item.drift : {}
    if (!isObject(item.drift)) fail(`${path}.drift`, 'debe ser un objeto o null')
    drift = {
      x: num(raw.x, 'drift.x', LIMITS.driftOffset),
      y: num(raw.y, 'drift.y', LIMITS.driftOffset),
      rotate: num(raw.rotate, 'drift.rotate', LIMITS.driftRotate),
      seconds: num(raw.seconds, 'drift.seconds', LIMITS.driftSeconds),
      phase: num(raw.phase, 'drift.phase', LIMITS.phase),
    }
  }

  return {
    id,
    name,
    asset: {
      src,
      width: num(asset.width, 'asset.width', LIMITS.assetSide),
      height: num(asset.height, 'asset.height', LIMITS.assetSide),
    },
    x: num(item.x, 'x', LIMITS.position),
    y: num(item.y, 'y', LIMITS.position),
    size: num(item.size, 'size', LIMITS.size),
    rotate: num(item.rotate, 'rotate', LIMITS.rotate),
    flip: bool(item.flip, 'flip'),
    anchor: {
      x: num(anchor.x, 'anchor.x', LIMITS.anchor),
      y: num(anchor.y, 'anchor.y', LIMITS.anchor),
    },
    depth: num(item.depth, 'depth', LIMITS.depth),
    parallax: {
      x: num(parallax.x, 'parallax.x', LIMITS.parallax),
      y: num(parallax.y, 'parallax.y', LIMITS.parallax),
    },
    layer: layer === 'front' ? 'front' : 'back',
    order,
    opacity: num(item.opacity, 'opacity', LIMITS.opacity),
    blur: num(item.blur, 'blur', LIMITS.blur),
    light: num(item.light, 'light', LIMITS.light),
    shadow,
    drift,
    visible: bool(item.visible, 'visible'),
    locked: bool(item.locked, 'locked'),
  }
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** The JSON text written to disk: stable, two-space indented, final newline. */
export function serializeComposition(composition: SceneComposition): string {
  return `${JSON.stringify(composition, null, 2)}\n`
}
