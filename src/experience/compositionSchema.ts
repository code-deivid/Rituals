/**
 * Scene compositions: the decorative layers of one photographic scene (one
 * collection, one zone), saved as JSON in `src/data/scenes/<collection>/<zone>.json`,
 * and the staging of the product in it (its transform relative to the
 * pedestal, and the framing of the photograph). The zone `carousel` is the
 * collection's scene on the home carousel.
 *
 * This module is pure (no DOM, no Vue, no path aliases): the Scene Editor, the
 * dev-server plugin that writes the files (tools/sceneEditorServer.ts) and the
 * tests share it. Production only uses `itemsFor` and `stagingFor` (the rest is tree-shaken):
 * the saved files are trusted data, checked by the tests.
 *
 * Coordinates are fractions of the scene photograph, so every element keeps
 * its place on the table whatever the crop of the picture (`coverRect`).
 */

/**
 * 2: adds `staging` and the zone `carousel`. Version 1 files are still read
 * (they get an empty staging) and are written back as version 2. The optional
 * `background` (phase 4.1+) needs no new version: files without it read and
 * write exactly as before.
 */
export const COMPOSITION_VERSION = 2
const READABLE_VERSIONS: readonly number[] = [1, 2]

/** Screen classes with their own composition. */
export const BREAKPOINTS = ['desktop', 'tablet', 'mobile'] as const
export type Breakpoint = (typeof BREAKPOINTS)[number]

/** The three zones of an experience (same names as `ZONES`) and the home carousel. */
export const COMPOSITION_ZONES = ['ingredients', 'properties', 'closing', 'carousel'] as const
export type CompositionZone = (typeof COMPOSITION_ZONES)[number]

/**
 * Zones that no longer exist. Data is keyed by zone name, so retiring one
 * changes no saved file: a leftover file or editor draft of a retired zone is
 * skipped when the compositions are read (never an error, never rewritten),
 * and the other zones keep every value. `presentation`: the first zone of the
 * experiences until phase 4.1 (the carousel now presents the product).
 */
export const RETIRED_ZONES: readonly string[] = ['presentation']

export function isRetiredZone(zone: unknown): boolean {
  return typeof zone === 'string' && RETIRED_ZONES.includes(zone)
}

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
  /** Horizontal shift (+ right), as a fraction of the element's width. */
  offsetX: number
  /**
   * Vertical shift (+ down), as a fraction of the element's height. Absent in
   * the files written before it existed: read as 0, the way they were always
   * drawn, and left out when the file is written again.
   */
  offsetY?: number
  /**
   * Colour of the shadow (`#hex` or `rgb()`). Absent: the warm dark brown it
   * always had (`DEFAULT_SHADOW_COLOR`); left out of the file when absent.
   */
  color?: string
  /**
   * Softness of its edge (0 = the original falloff, 1 = very diffuse). Drawn
   * with the gradient itself, never a CSS blur filter. Absent = 0.
   */
  blur?: number
}

/** The colour decor shadows were always drawn with (`DecorShadow.color` absent). */
export const DEFAULT_SHADOW_COLOR = '#1c0803'

/** A decor shadow with both shifts resolved (`offsetY` absent = 0). */
export function shadowOffsets(shadow: DecorShadow): { x: number; y: number } {
  return { x: shadow.offsetX, y: shadow.offsetY ?? 0 }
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

/**
 * Manual transform of the 3D product, on top of the pose the scene gives it
 * (standing on the pedestal, or the zone's pose). Identity = no change. The
 * GLB files are never touched.
 */
export interface ProductTransform {
  /**
   * Offset of the point where the product meets its surface, as fractions of
   * the scene's picture (or of the screen in a zone without a photograph).
   * Negative `y` lifts the product off the surface.
   */
  x: number
  y: number
  /** Towards the viewer, in world units (perspective only: the size on screen is kept). */
  z: number
  /** Degrees: lean forwards (X), turn on its own axis (Y), sideways lean (Z). */
  rotateX: number
  rotateY: number
  rotateZ: number
  /** Uniform scale (1 = as the scene sizes it). */
  scale: number
}

/**
 * Framing of the scene's photograph and contact point, over the values of the
 * scene's data. `null` keeps the data's value.
 */
export interface BackdropFraming {
  /** Focal point of the crop (`object-position`), 0–1. */
  focusX: number | null
  focusY: number | null
  /** Extra enlargement over `object-fit: cover` (1 = cover). */
  zoom: number | null
  /** Where the product stands on the pedestal, as fractions of the picture. */
  contactX: number | null
  contactY: number | null
  /** Multiplier of the contact shadow's darkness. */
  shadow: number | null
}

/**
 * Non-destructive look of the background photograph only (never the 3D
 * product, the decor or the texts), per screen class. Every value neutral =
 * the picture exactly as it is; the whole object is absent from files that
 * never set it.
 */
export interface BackdropLook {
  /** CSS filter multipliers (1 = unchanged). */
  brightness: number
  contrast: number
  saturation: number
  /** −1 (cooler, blue) … 0 (as shot) … 1 (warmer, amber): a static tinted overlay. */
  temperature: number
  /** A plain veil over the picture: its strength (0–1) and colour. */
  veil: number
  veilColor: string
}

export const NEUTRAL_LOOK: Readonly<BackdropLook> = Object.freeze({
  brightness: 1,
  contrast: 1,
  saturation: 1,
  temperature: 0,
  veil: 0,
  veilColor: '#000000',
})

export function isNeutralLook(look: BackdropLook | null | undefined): boolean {
  if (!look) return true
  return (
    look.brightness === 1 &&
    look.contrast === 1 &&
    look.saturation === 1 &&
    look.temperature === 0 &&
    look.veil === 0
  )
}

export interface Staging {
  product: ProductTransform
  backdrop: BackdropFraming
  /** Look of the photograph on this screen class. Absent: neutral (files written before it). */
  look?: BackdropLook
}

/**
 * The scene's own mobile picture (a custom `mobile.webp`, an independent
 * vertical composition) that the mobile composition was measured on: its size
 * and the crop of the main photograph it stands in for (fractions of it).
 * With it, the mobile decor and staging are fractions of that picture;
 * without it (every file written before), fractions of the main photograph.
 * See experience/devicePicture.ts.
 */
export interface MobileFrame {
  width: number
  height: number
  crop: { left: number; top: number; width: number; height: number }
}

/**
 * Zones whose background may be a photograph without pedestal: the product
 * keeps the zone's own pose (it does not stand on anything), and the picture
 * only replaces the black stage.
 */
export const BACKGROUND_ZONES = ['ingredients'] as const
export type BackgroundZone = (typeof BACKGROUND_ZONES)[number]

export function isBackgroundZone(zone: unknown): zone is BackgroundZone {
  return BACKGROUND_ZONES.includes(zone as BackgroundZone)
}

/**
 * Zones whose photograph has a pedestal (data in src/data/experiences): their
 * composition may override the scene's light (`lighting`).
 */
export const PEDESTAL_ZONES = ['properties', 'closing'] as const
export type PedestalZone = (typeof PEDESTAL_ZONES)[number]

export function isPedestalZone(zone: unknown): zone is PedestalZone {
  return PEDESTAL_ZONES.includes(zone as PedestalZone)
}

/** Light on the product while the background is on screen. */
export interface BackgroundLighting {
  /** Tone-mapping exposure. */
  exposure: number
  /** Multiplier of the key light, and its colour (the light of the photograph). */
  key: number
  keyTint: string
  /** Multiplier of the rim lights, and their colour. */
  rim: number
  rimTint: string
  /** Accent light near the base. */
  accentIntensity: number
}

/**
 * Photographic background of a zone without pedestal (`BACKGROUND_ZONES`).
 * The framing (position and scale of the picture) is per screen class, in
 * `staging[…].backdrop` (focusX, focusY, zoom), like any scene.
 */
export interface ZoneBackground {
  /**
   * The source under /images/scenes/<collection>/ (its optimised variants are
   * in src/data/sceneImages.json). `null`: the black stage, even when the
   * zone's own photograph exists.
   */
  src: string | null
  lighting: BackgroundLighting
  /** Colours of the texts over the picture. */
  palette: { text: string; muted: string; accent: string }
  /** Darkening behind the texts, at the top of the screen (0–1). */
  scrim: number
  /** The studio light pool under the product, over the picture (0–1). */
  glow: number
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
  /**
   * Staging of the product per screen class, with the same inheritance.
   * `desktop: null` = the scene's own staging (identity).
   */
  staging: { desktop: Staging | null; tablet: Staging | null; mobile: Staging | null }
  /**
   * Background of a zone without pedestal. Absent: the zone's own photograph
   * (`/images/scenes/<collection>/<zone>.webp`) with the default look if it
   * exists, the black stage otherwise.
   */
  background?: ZoneBackground
  /**
   * Light on the product in a zone with a pedestal (`PEDESTAL_ZONES`), the
   * same on every screen class, over the scene's own light (experience data).
   * Absent: the data's light. Written by the Scene Editor's «Iluminación».
   */
  lighting?: BackgroundLighting
  /**
   * Present when the mobile composition is measured on the scene's own mobile
   * picture (`MobileFrame`). Absent: on the main photograph, as before.
   */
  mobileFrame?: MobileFrame
}

export const IDENTITY_TRANSFORM: Readonly<ProductTransform> = Object.freeze({
  x: 0,
  y: 0,
  z: 0,
  rotateX: 0,
  rotateY: 0,
  rotateZ: 0,
  scale: 1,
})

export const EMPTY_BACKDROP: Readonly<BackdropFraming> = Object.freeze({
  focusX: null,
  focusY: null,
  zoom: null,
  contactX: null,
  contactY: null,
  shadow: null,
})

export function defaultStaging(): Staging {
  return { product: { ...IDENTITY_TRANSFORM }, backdrop: { ...EMPTY_BACKDROP } }
}

export function emptyStagingSet(): SceneComposition['staging'] {
  return { desktop: null, tablet: null, mobile: null }
}

/** Limits of every numeric property (the editor's sliders use them too). */
export const LIMITS = {
  // Wide enough for elements measured on another picture (a custom mobile
  // picture covers only part of the main photograph): far outside it, never drawn.
  position: [-4, 5],
  size: [0.002, 4],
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
  productOffset: [-1, 1],
  productDepth: [-4, 4],
  productRotate: [-180, 180],
  productScale: [0.2, 4],
  focus: [0, 1],
  zoom: [1, 3],
  contact: [-0.25, 1.25],
  shadowAmount: [0, 3],
  exposure: [0.2, 2.5],
  lightAmount: [0, 4],
  scrim: [0, 1],
  glow: [0, 1],
  shadowBlur: [0, 1],
  lookFilter: [0, 2],
  temperature: [-1, 1],
  veil: [0, 1],
  frameSide: [1, 16384],
  // A calibrated mobile picture may stand in for more than the photograph.
  cropFraction: [-4, 5],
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

/**
 * Where the backgrounds of a collection live: directly in its scenes folder,
 * named after the zone (`ingredients.webp`, `ingredients-night.webp`).
 */
export function isBackgroundPath(src: string, collection: string): boolean {
  const folder = `/images/scenes/${collection}/`
  if (!isCollectionSlug(collection) || !src.startsWith(folder)) return false
  const name = src.slice(folder.length)
  return new RegExp(
    `^(?:${BACKGROUND_ZONES.join('|')})(?:-[a-z0-9-]+)?\\.(?:webp|jpe?g|png|avif)$`,
  ).test(name)
}

const COLOR = /^(?:#[0-9a-f]{3,8}|rgba?\([0-9 .,%/]+\))$/i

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

/**
 * The items drawn on a screen class. A list of its own (even an empty one) is
 * always used as it is; `null` is the legacy «same as the next larger screen»
 * of files written before the screen classes became independent: read the
 * same way so they keep their look, and replaced by a copy of its own by the
 * Scene Editor as soon as any screen class of that scene is edited.
 */
export function itemsFor(composition: SceneComposition, breakpoint: Breakpoint): DecorItem[] {
  const { desktop, tablet, mobile } = composition.breakpoints
  if (breakpoint === 'mobile') return mobile ?? tablet ?? desktop
  if (breakpoint === 'tablet') return tablet ?? desktop
  return desktop
}

/** The staging used on a screen class, following the inheritance (`null` = identity). */
export function stagingFor(composition: SceneComposition, breakpoint: Breakpoint): Staging | null {
  const { desktop, tablet, mobile } = composition.staging
  if (breakpoint === 'mobile') return mobile ?? tablet ?? desktop
  if (breakpoint === 'tablet') return tablet ?? desktop
  return desktop
}

/** Which breakpoint a screen class takes its staging from, when it has none of its own. */
export function stagingInheritedFrom(
  composition: SceneComposition,
  breakpoint: Breakpoint,
): Breakpoint | null {
  const { tablet, mobile } = composition.staging
  if (breakpoint === 'desktop') return null
  if (breakpoint === 'tablet') return tablet ? null : 'desktop'
  if (mobile) return null
  return tablet ? 'tablet' : 'desktop'
}

export function isIdentityTransform(transform: ProductTransform): boolean {
  return (Object.keys(IDENTITY_TRANSFORM) as (keyof ProductTransform)[]).every(
    (key) => transform[key] === IDENTITY_TRANSFORM[key],
  )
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
  if (typeof input.version !== 'number' || !READABLE_VERSIONS.includes(input.version)) {
    fail('version', `debe ser ${READABLE_VERSIONS.join(' o ')}`)
  }
  const collection = input.collection
  if (typeof collection !== 'string' || !SLUG.test(collection)) {
    fail('collection', 'identificador no válido')
  }
  const zone = input.zone
  if (isRetiredZone(zone)) fail('zone', `la zona «${String(zone)}» se ha retirado`)
  else if (!COMPOSITION_ZONES.includes(zone as CompositionZone)) fail('zone', 'zona desconocida')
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

  // Version 1 had no staging: it is read as the scene's own (identity).
  const staging = emptyStagingSet()
  if (input.version !== 1 || input.staging !== undefined) {
    const raw = input.staging
    if (!isObject(raw)) fail('staging', 'falta el objeto con desktop, tablet y mobile')
    else {
      for (const breakpoint of BREAKPOINTS) {
        const value = raw[breakpoint]
        if (value === null || value === undefined) continue
        staging[breakpoint] = readStaging(value, `staging.${breakpoint}`, fail)
      }
    }
  }

  let background: ZoneBackground | undefined
  if (input.background !== undefined) {
    if (!isBackgroundZone(zone)) fail('background', 'esta zona no admite un fondo sin pedestal')
    background = readBackground(
      input.background,
      typeof collection === 'string' ? collection : '',
      fail,
    )
  }

  let lighting: BackgroundLighting | undefined
  if (input.lighting !== undefined) {
    if (!isPedestalZone(zone)) fail('lighting', 'solo las zonas con pedestal admiten iluminación')
    lighting = readLighting(input.lighting, 'lighting', fail)
  }

  let mobileFrame: MobileFrame | undefined
  if (input.mobileFrame !== undefined) {
    mobileFrame = readMobileFrame(input.mobileFrame, fail)
  }

  if (errors.length > 0) return { ok: false, errors }
  const value: SceneComposition = {
    version: COMPOSITION_VERSION,
    collection: collection as string,
    zone: zone as CompositionZone,
    breakpoints: {
      desktop: lists.desktop ?? [],
      tablet: lists.tablet ?? null,
      mobile: lists.mobile ?? null,
    },
    staging,
  }
  // Only written when set: files without it stay exactly as they were.
  if (background) value.background = background
  if (lighting) value.lighting = lighting
  if (mobileFrame) value.mobileFrame = mobileFrame
  return { ok: true, value }
}

function readMobileFrame(raw: unknown, fail: Fail): MobileFrame {
  const path = 'mobileFrame'
  if (!isObject(raw)) fail(path, 'debe ser un objeto')
  const value = isObject(raw) ? raw : {}
  const crop = isObject(value.crop) ? value.crop : {}
  if (!isObject(value.crop)) fail(`${path}.crop`, 'debe ser un objeto')
  const num = (input: unknown, key: string, [min, max]: readonly [number, number]) => {
    if (typeof input !== 'number' || !Number.isFinite(input)) {
      fail(`${path}.${key}`, 'debe ser un número')
      return 1
    }
    if (input < min || input > max) fail(`${path}.${key}`, `fuera de rango (${min} a ${max})`)
    return input
  }
  const frame: MobileFrame = {
    width: num(value.width, 'width', LIMITS.frameSide),
    height: num(value.height, 'height', LIMITS.frameSide),
    crop: {
      left: num(crop.left, 'crop.left', LIMITS.cropFraction),
      top: num(crop.top, 'crop.top', LIMITS.cropFraction),
      width: num(crop.width, 'crop.width', LIMITS.cropFraction),
      height: num(crop.height, 'crop.height', LIMITS.cropFraction),
    },
  }
  if (frame.crop.width <= 0 || frame.crop.height <= 0) fail(`${path}.crop`, 'tamaño no válido')
  return frame
}

function readLook(raw: unknown, path: string, fail: Fail): BackdropLook {
  if (!isObject(raw)) fail(path, 'debe ser un objeto')
  const value = isObject(raw) ? raw : {}
  const num = (input: unknown, key: string, range: readonly [number, number], fallback: number) => {
    if (input === undefined) return fallback
    if (typeof input !== 'number' || !Number.isFinite(input)) {
      fail(`${path}.${key}`, 'debe ser un número')
      return fallback
    }
    if (input < range[0] || input > range[1]) {
      fail(`${path}.${key}`, `fuera de rango (${range[0]} a ${range[1]})`)
    }
    return input
  }
  let veilColor = NEUTRAL_LOOK.veilColor
  if (value.veilColor !== undefined) {
    if (typeof value.veilColor !== 'string' || !COLOR.test(value.veilColor.trim())) {
      fail(`${path}.veilColor`, 'debe ser un color (#hex o rgb())')
    } else veilColor = value.veilColor.trim()
  }
  return {
    brightness: num(value.brightness, 'brightness', LIMITS.lookFilter, 1),
    contrast: num(value.contrast, 'contrast', LIMITS.lookFilter, 1),
    saturation: num(value.saturation, 'saturation', LIMITS.lookFilter, 1),
    temperature: num(value.temperature, 'temperature', LIMITS.temperature, 0),
    veil: num(value.veil, 'veil', LIMITS.veil, 0),
    veilColor,
  }
}

/** Light values (a background's or a pedestal scene's), checked against `LIMITS`. */
function readLighting(raw: unknown, path: string, fail: Fail): BackgroundLighting {
  if (!isObject(raw)) fail(path, 'debe ser un objeto')
  const lighting = isObject(raw) ? raw : {}
  const num = (input: unknown, key: string, [min, max]: readonly [number, number]) => {
    if (typeof input !== 'number' || !Number.isFinite(input)) {
      fail(`${path}.${key}`, 'debe ser un número')
      return min
    }
    if (input < min || input > max) fail(`${path}.${key}`, `fuera de rango (${min} a ${max})`)
    return input
  }
  const color = (input: unknown, key: string) => {
    if (typeof input !== 'string' || !COLOR.test(input.trim())) {
      fail(`${path}.${key}`, 'debe ser un color (#hex o rgb())')
      return '#ffffff'
    }
    return input.trim()
  }
  return {
    exposure: num(lighting.exposure, 'exposure', LIMITS.exposure),
    key: num(lighting.key, 'key', LIMITS.lightAmount),
    keyTint: color(lighting.keyTint, 'keyTint'),
    rim: num(lighting.rim, 'rim', LIMITS.lightAmount),
    rimTint: color(lighting.rimTint, 'rimTint'),
    accentIntensity: num(lighting.accentIntensity, 'accentIntensity', LIMITS.lightAmount),
  }
}

function readBackground(raw: unknown, collection: string, fail: Fail): ZoneBackground {
  const path = 'background'
  if (!isObject(raw)) fail(path, 'debe ser un objeto')
  const value = isObject(raw) ? raw : {}
  const palette = isObject(value.palette) ? value.palette : {}
  if (!isObject(value.palette)) fail(`${path}.palette`, 'debe ser un objeto')
  const num = (input: unknown, key: string, [min, max]: readonly [number, number]) => {
    if (typeof input !== 'number' || !Number.isFinite(input)) {
      fail(`${path}.${key}`, 'debe ser un número')
      return min
    }
    if (input < min || input > max) fail(`${path}.${key}`, `fuera de rango (${min} a ${max})`)
    return input
  }
  const color = (input: unknown, key: string) => {
    if (typeof input !== 'string' || !COLOR.test(input.trim())) {
      fail(`${path}.${key}`, 'debe ser un color (#hex o rgb())')
      return '#ffffff'
    }
    return input.trim()
  }
  const src = value.src
  if (src !== null && (typeof src !== 'string' || !isBackgroundPath(src, collection))) {
    fail(
      `${path}.src`,
      `debe ser null o una imagen /images/scenes/${collection}/ingredients[-nombre].webp`,
    )
  }
  return {
    src: typeof src === 'string' ? src : null,
    lighting: readLighting(value.lighting, `${path}.lighting`, fail),
    palette: {
      text: color(palette.text, 'palette.text'),
      muted: color(palette.muted, 'palette.muted'),
      accent: color(palette.accent, 'palette.accent'),
    },
    scrim: num(value.scrim, 'scrim', LIMITS.scrim),
    glow: num(value.glow, 'glow', LIMITS.glow),
  }
}

function readStaging(raw: unknown, path: string, fail: Fail): Staging {
  if (!isObject(raw)) fail(path, 'debe ser un objeto o null')
  const value = isObject(raw) ? raw : {}
  const product = isObject(value.product) ? value.product : {}
  if (!isObject(value.product)) fail(`${path}.product`, 'debe ser un objeto')
  const backdrop = isObject(value.backdrop) ? value.backdrop : {}
  if (!isObject(value.backdrop)) fail(`${path}.backdrop`, 'debe ser un objeto')
  const num = (input: unknown, key: string, [min, max]: readonly [number, number]) => {
    if (typeof input !== 'number' || !Number.isFinite(input)) {
      fail(`${path}.${key}`, 'debe ser un número')
      return key === 'product.scale' ? 1 : 0
    }
    if (input < min || input > max) fail(`${path}.${key}`, `fuera de rango (${min} a ${max})`)
    return input
  }
  const optional = (input: unknown, key: string, range: readonly [number, number]) =>
    input === null || input === undefined ? null : num(input, `backdrop.${key}`, range)
  const staging: Staging = {
    product: {
      x: num(product.x, 'product.x', LIMITS.productOffset),
      y: num(product.y, 'product.y', LIMITS.productOffset),
      z: num(product.z, 'product.z', LIMITS.productDepth),
      rotateX: num(product.rotateX, 'product.rotateX', LIMITS.productRotate),
      rotateY: num(product.rotateY, 'product.rotateY', LIMITS.productRotate),
      rotateZ: num(product.rotateZ, 'product.rotateZ', LIMITS.productRotate),
      scale: num(product.scale, 'product.scale', LIMITS.productScale),
    },
    backdrop: {
      focusX: optional(backdrop.focusX, 'focusX', LIMITS.focus),
      focusY: optional(backdrop.focusY, 'focusY', LIMITS.focus),
      zoom: optional(backdrop.zoom, 'zoom', LIMITS.zoom),
      contactX: optional(backdrop.contactX, 'contactX', LIMITS.contact),
      contactY: optional(backdrop.contactY, 'contactY', LIMITS.contact),
      shadow: optional(backdrop.shadow, 'shadow', LIMITS.shadowAmount),
    },
  }
  // Only kept when the file has it: older files stay byte for byte as they were.
  if (value.look !== undefined) staging.look = readLook(value.look, `${path}.look`, fail)
  return staging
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
    // Only kept when the file has it: older files stay byte for byte as they were.
    if (raw.offsetY !== undefined) {
      shadow.offsetY = num(raw.offsetY, 'shadow.offsetY', LIMITS.shadowOffset)
    }
    if (raw.color !== undefined) {
      if (typeof raw.color !== 'string' || !COLOR.test(raw.color.trim())) {
        fail(`${path}.shadow.color`, 'debe ser un color (#hex o rgb())')
      } else shadow.color = raw.color.trim()
    }
    if (raw.blur !== undefined) shadow.blur = num(raw.blur, 'shadow.blur', LIMITS.shadowBlur)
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
