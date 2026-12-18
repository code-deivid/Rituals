/**
 * DEVELOPMENT TOOL — state of the Scene Editor (never in the production bundle:
 * only reachable through the dynamic import in src/main.ts, behind
 * `import.meta.env.DEV`).
 *
 * The editor works on copies of the saved compositions and hands them to the
 * real scene in the viewport's iframe (FrameApi.setComposition): the site
 * itself draws them, nothing is drawn twice.
 *
 * - Every change is recorded (undo/redo) and kept as a draft in localStorage,
 *   so a reload never loses work. Drafts from the first version of the editor
 *   (version 1 compositions) are read and migrated.
 * - «Guardar» sends the composition to the dev server, which validates it and
 *   rewrites src/data/scenes/<collection>/<zone>.json.
 * - The product's transform and the photograph's framing and look are the
 *   composition's `staging`, per screen class.
 * - Screen classes are independent: a change on one never reaches another.
 *   Files written before kept `null` for «same as the larger screen»; such a
 *   screen class keeps showing what it inherited, and gets a copy of its own
 *   as soon as it or a larger screen class of that scene is edited.
 * - On phones, a scene with a custom mobile picture (the user's own
 *   `mobile.webp`) is edited on that picture (experience/devicePicture.ts):
 *   its mobile decor and staging are fractions of it (`mobileFrame`).
 * - Zone ingredients may have a photographic background without pedestal
 *   (`background`: photograph, light, text colours), for every screen class.
 */
import { reactive, toRaw, watch } from 'vue'
import { getExperience } from '@/data/experiences'
import { rituals } from '@/data/rituals'
import {
  BREAKPOINTS,
  COMPOSITION_ZONES,
  EMPTY_BACKDROP,
  IDENTITY_TRANSFORM,
  defaultStaging,
  inheritedFrom,
  itemsFor,
  serializeComposition,
  stagingFor,
  stagingInheritedFrom,
  validateComposition,
  type BackdropFraming,
  type Breakpoint,
  type CompositionZone,
  type DecorItem,
  type ProductTransform,
  type SceneComposition,
  type Staging,
  type ZoneBackground,
  type BackgroundLighting,
  type BackdropLook,
  NEUTRAL_LOOK,
  isBackgroundZone,
  isNeutralLook,
  isPedestalZone,
} from '@/experience/compositionSchema'
import {
  compositionOnDevice,
  customMobilePicture,
  devicePicture,
  frameMap,
  frameOf,
  pictureForFrame,
  itemFromPicture,
  itemToPicture,
  pictureMap,
  sceneOnPicture,
  stagingFromPicture,
  stagingToPicture,
  type DevicePicture,
} from '@/experience/devicePicture'
import { sceneFraming } from '@/experience/choreography'
import { carouselFraming } from '@/three/carousel/carouselStage'
import { hashUnit } from '@/experience/parallax'
import {
  breakpointOf,
  compositionKey,
  getComposition,
  savedCompositions,
} from '@/experience/sceneComposition'
import {
  backgroundPhotos,
  resolveBackground,
  standsOnPedestal,
  zoneScenes,
} from '@/experience/zoneBackground'
import type { RitualId } from '@/types/ritual'
import { BACKGROUND_ID, PRODUCT_ID, type FrameApi, type Tool } from './protocol'

export { BACKGROUND_ID, PRODUCT_ID }
export type { Tool }

export interface LibraryAsset {
  src: string
  width: number
  height: number
}

interface Document {
  composition: SceneComposition
  /** The saved file, as text: tells whether there are unsaved changes. */
  savedText: string
  past: string[]
  future: string[]
  lastRecord: { key: string; time: number } | null
}

/** Logical sizes of the viewport (the iframe is exactly this size, scaled to fit). */
export const VIEWPORTS = [
  { id: 'desktop-1920', label: 'Escritorio 1920 × 1080', width: 1920, height: 1080 },
  { id: 'desktop-1440', label: 'Escritorio 1440 × 900', width: 1440, height: 900 },
  { id: 'laptop-1280', label: 'Portátil 1280 × 800', width: 1280, height: 800 },
  { id: 'tablet-land', label: 'Tablet horizontal 1024 × 768', width: 1024, height: 768 },
  { id: 'tablet', label: 'Tablet 768 × 1024', width: 768, height: 1024 },
  { id: 'mobile-390', label: 'Móvil 390 × 844', width: 390, height: 844 },
  { id: 'mobile-360', label: 'Móvil 360 × 800', width: 360, height: 800 },
  { id: 'mobile-320', label: 'Móvil 320 × 568', width: 320, height: 568 },
] as const

const STORAGE = 'rituals.sceneEditor.v1'
const draftKey = (key: string) => `${STORAGE}.draft.${key}`
const UI_KEY = `${STORAGE}.ui`
const HISTORY_LIMIT = 200
const COALESCE_MS = 700

export const BREAKPOINT_LABELS: Record<Breakpoint, string> = {
  desktop: 'Escritorio',
  tablet: 'Tablet',
  mobile: 'Móvil',
}
export const ZONE_LABELS: Record<CompositionZone, string> = {
  carousel: 'Inicio · Carrusel',
  ingredients: 'Zona 1 · Ingredientes',
  properties: 'Zona 2 · Propiedades',
  closing: 'Zona 3 · Cierre',
}
/** Order of the zone selector: the home carousel first. */
const ZONE_ORDER: readonly CompositionZone[] = [
  'carousel',
  ...COMPOSITION_ZONES.filter((zone) => zone !== 'carousel'),
]

/**
 * The raw data under reactive proxies, at every depth. A list derived from the
 * working copy (an inherited list converted to the phone's own picture) is a
 * new array of new objects that still hold reactive objects inside (asset,
 * anchor, shadow…): `toRaw` on the top alone leaves them, and structuredClone
 * cannot copy a proxy.
 */
function rawDeep(value: unknown): unknown {
  const raw: unknown = toRaw(value)
  if (Array.isArray(raw)) return raw.map(rawDeep)
  if (raw && typeof raw === 'object') {
    return Object.fromEntries(Object.entries(raw).map(([key, entry]) => [key, rawDeep(entry)]))
  }
  return raw
}

const clone = <T>(value: T): T => structuredClone(rawDeep(value)) as T

export interface PanelState {
  width: number
  open: boolean
}

interface EditorState {
  /** No panels, no outline: the page exactly as visitors see it. */
  preview: boolean
  /** Tab: both side panels hidden (the viewport takes the room). */
  panelsHidden: boolean
  left: PanelState
  right: PanelState
  /** Parallax and ambient motion paused while placing elements. */
  frozen: boolean
  collection: string
  zone: CompositionZone
  /** Logical size of the viewport: it decides the screen class being edited. */
  viewport: { id: string; width: number; height: number }
  /** Zoom of the viewport (1 = one logical px per screen px). */
  zoom: number
  selectedId: string | null
  tool: Tool | null
  gizmo: 'translate' | 'rotate' | 'scale'
  assets: LibraryAsset[]
  assetsError: string
  status: string
  statusKind: 'info' | 'ok' | 'error'
  errors: string[]
  documents: Record<string, Document>
  /** Where the scene in the iframe is (polled). */
  frame: {
    connected: boolean
    collection: string | null
    zone: CompositionZone | null
    ready: boolean
  }
}

const initialViewport = VIEWPORTS[1]

export const editor = reactive<EditorState>({
  preview: false,
  panelsHidden: false,
  left: { width: 280, open: true },
  right: { width: 320, open: true },
  frozen: true,
  collection: 'ayurveda',
  zone: 'properties',
  viewport: {
    id: initialViewport.id,
    width: initialViewport.width,
    height: initialViewport.height,
  },
  zoom: 1,
  selectedId: null,
  tool: null,
  gizmo: 'translate',
  assets: [],
  assetsError: '',
  status: '',
  statusKind: 'info',
  errors: [],
  documents: {},
  frame: { connected: false, collection: null, zone: null, ready: false },
})

// --- The scene in the viewport ---

let frame: FrameApi | null = null
const pushed = new Map<string, string>()

export function connectFrame(api: FrameApi | null) {
  frame = api
  pushed.clear()
  editor.frame.connected = Boolean(api)
  if (!api) return
  api.setFrozen(editor.frozen)
  api.setPreview(editor.preview)
  api.setUiScale(1 / editor.zoom)
  pushCompositions()
}

export function frameApi(): FrameApi | null {
  return frame
}

/** Sends the working copies that changed to the scene (JSON, read in its own realm). */
function pushCompositions() {
  if (!frame) return
  for (const [key, document] of Object.entries(editor.documents)) {
    const json = JSON.stringify(document.composition)
    if (pushed.get(key) === json) continue
    pushed.set(key, json)
    frame.setComposition(key, json)
  }
}

let pushQueued = false
watch(
  () => editor.documents,
  () => {
    if (pushQueued) return
    pushQueued = true
    queueMicrotask(() => {
      pushQueued = false
      pushCompositions()
    })
  },
  { deep: true },
)

watch(
  () => editor.frozen,
  (frozen) => frame?.setFrozen(frozen),
)
watch(
  () => editor.preview,
  (preview) => frame?.setPreview(preview),
)
watch(
  () => editor.zoom,
  (zoom) => frame?.setUiScale(1 / zoom),
)

// --- Collections, zones and documents ---

/** Collections and zones that have a saved composition. */
export function availableScenes(): { collection: string; zones: CompositionZone[] }[] {
  const map = new Map<string, Set<CompositionZone>>()
  for (const composition of savedCompositions()) {
    const zones = map.get(composition.collection) ?? new Set()
    zones.add(composition.zone)
    map.set(composition.collection, zones)
  }
  return [...map].map(([collection, zones]) => ({
    collection,
    zones: ZONE_ORDER.filter((zone) => zones.has(zone)),
  }))
}

export const currentKey = () => compositionKey(editor.collection, editor.zone)
export const breakpoint = (): Breakpoint => breakpointOf(editor.viewport)

/** What the current zone can hold: decor needs a photograph of an experience zone. */
export function capabilities(collection = editor.collection, zone = editor.zone) {
  const ritual = rituals.find((entry) => entry.id === collection)
  if (zone === 'carousel') {
    return {
      decor: false,
      backdrop: Boolean(ritual?.carouselScene),
      product: true,
      pedestal: Boolean(ritual?.carouselScene),
      background: false,
    }
  }
  const experience = ritual ? getExperience(ritual.id) : null
  if (!experience) {
    return { decor: false, backdrop: false, product: true, pedestal: false, background: false }
  }
  // The working copy decides: choosing a background enables decor and framing at once.
  const scene = zoneScenes(experience, (kind) =>
    kind === zone && collection === editor.collection && zone === editor.zone
      ? (currentDocument()?.composition ?? null)
      : getComposition(collection, kind),
  )[zone]
  const pedestal = standsOnPedestal(scene)
  return {
    decor: Boolean(scene),
    // Every photograph can be framed and adjusted («Fondo»).
    backdrop: Boolean(scene),
    product: true,
    /** The product stands on a pedestal (realign, contact point, shadow). */
    pedestal,
    /** The zone may have a photographic background without pedestal. */
    background: isBackgroundZone(zone),
  }
}

// --- Background of a zone without pedestal ---

/** The background the current zone shows (its composition's, or the default). */
export function currentBackground(): ZoneBackground | null {
  const experience = getExperience(editor.collection as RitualId)
  const document = currentDocument()
  if (!experience || !document) return null
  return resolveBackground(experience, editor.zone, document.composition)
}

/** Photographs the current collection's backgrounds can use (found by the pipeline). */
export function availableBackgrounds(): string[] {
  return backgroundPhotos(editor.collection)
}

type BackgroundPatch = Partial<Omit<ZoneBackground, 'lighting' | 'palette'>> & {
  lighting?: Partial<ZoneBackground['lighting']>
  palette?: Partial<ZoneBackground['palette']>
}

/**
 * Changes the background. The first change writes the whole `background` into
 * the composition (from the default look), so the file says exactly what is
 * shown; it applies to every screen class (the framing is per screen class).
 */
export function updateBackground(patch: BackgroundPatch, coalesce?: string) {
  const document = currentDocument()
  const base = currentBackground()
  if (!document || !base) return
  record(document, coalesce ?? `background:${Object.keys(patch).join()}`)
  document.composition.background = {
    ...base,
    ...patch,
    lighting: { ...base.lighting, ...patch.lighting },
    palette: { ...base.palette, ...patch.palette },
  }
  void loadAssets()
}

/** Back to the zone's own photograph (if it exists) with the default look. */
export function resetBackground() {
  const document = currentDocument()
  if (!document?.composition.background) return
  record(document)
  delete document.composition.background
  void loadAssets()
  notify('Fondo restablecido: fotografía propia de la zona y aspecto por defecto.')
}

/**
 * Asks the dev server to look for new or replaced photographs of this
 * collection and to generate their variants (`npm run optimize:images`). The
 * manifest changes, so the page reloads with them; drafts are kept.
 */
export async function scanBackgrounds() {
  try {
    notify('Buscando fotografías y generando variantes…')
    const response = await fetch(
      `/__scene-editor/backgrounds/scan?collection=${encodeURIComponent(editor.collection)}`,
      { method: 'POST', headers: { 'X-Scene-Editor': '1' } },
    )
    const answer = (await response.json()) as { photos?: string[]; error?: string }
    if (!response.ok) {
      notify(answer.error ?? `Error ${String(response.status)}`, 'error')
      return
    }
    const found = answer.photos ?? []
    notify(
      found.length
        ? `Fotografías disponibles: ${found.map((src) => src.split('/').pop() ?? src).join(', ')}.`
        : 'No hay fotografías ingredients*.webp en la carpeta de la colección.',
      'ok',
    )
  } catch {
    notify('No se pudo contactar con el servidor de desarrollo (¿npm run dev?).', 'error')
  }
}

// --- Light of a scene with a pedestal ---

/** The light the current pedestal zone shows: the composition's, or the scene data's. */
export function currentSceneLighting(): BackgroundLighting | null {
  if (!isPedestalZone(editor.zone)) return null
  const experience = getExperience(editor.collection as RitualId)
  const scene = experience?.scenes[editor.zone]
  if (!scene || scene.pedestal === false) return null
  return currentDocument()?.composition.lighting ?? { ...scene.lighting }
}

/** Whether the composition overrides the scene's light. */
export function hasSceneLighting(): boolean {
  return Boolean(currentDocument()?.composition.lighting)
}

/**
 * Changes the light of the pedestal scene. The first change writes the whole
 * `lighting` (from the scene data), the same on every screen class.
 */
export function updateSceneLighting(patch: Partial<BackgroundLighting>, coalesce?: string) {
  const document = currentDocument()
  const base = currentSceneLighting()
  if (!document || !base) return
  record(document, coalesce ?? `lighting:${Object.keys(patch).join()}`)
  document.composition.lighting = { ...base, ...patch }
}

/** Back to the light of the scene data. */
export function resetSceneLighting() {
  const document = currentDocument()
  if (!document?.composition.lighting) return
  record(document)
  delete document.composition.lighting
  notify('Iluminación restablecida: la de los datos de la escena.')
}

function savedComposition(key: string): SceneComposition | null {
  const file = savedCompositions().find(
    (entry) => compositionKey(entry.collection, entry.zone) === key,
  )
  if (!file) return null
  // Files of version 1 are migrated (staging added) like any imported data.
  const result = validateComposition(file)
  return result.ok ? result.value : clone(file)
}

/** Loads (once) the working copy of a scene: its draft, or the saved file. */
export function ensureDocument(key: string): Document | null {
  const existing = editor.documents[key]
  if (existing) return existing
  const saved = savedComposition(key)
  if (!saved) return null
  // Measured on the scene's custom mobile picture when it has one: the same
  // look as the file (experience/devicePicture.ts), so not a change.
  const normalized = normalizeMobile(saved)
  const savedText = serializeComposition(normalized)
  const draft = readDraft(key)
  const composition = draft ? normalizeMobile(draft) : clone(normalized)
  editor.documents[key] = { composition, savedText, past: [], future: [], lastRecord: null }
  return editor.documents[key]
}

export function currentDocument(): Document | null {
  return ensureDocument(currentKey())
}

export function isDirty(key = currentKey()): boolean {
  const document = editor.documents[key]
  return Boolean(document && serializeComposition(document.composition) !== document.savedText)
}

export function dirtyKeys(): string[] {
  return Object.keys(editor.documents).filter((key) => isDirty(key))
}

/**
 * Items drawn for the breakpoint being edited (inherited ones included), in
 * the coordinates of the picture it draws (on phones, the custom mobile
 * picture if the scene has one).
 */
export function currentItems(): DecorItem[] {
  const document = currentDocument()
  if (!document) return []
  const target = breakpoint()
  if (target !== 'mobile') return itemsFor(document.composition, target)
  const { picture, aspect } = mobilePictureOf(document.composition)
  return compositionOnDevice(document.composition, 'mobile', picture, aspect).items
}

export function inheritance(): Breakpoint | null {
  const document = currentDocument()
  return document ? inheritedFrom(document.composition, breakpoint()) : null
}

export function selectedItem(): DecorItem | null {
  return currentItems().find((item) => item.id === editor.selectedId) ?? null
}

export function productSelected(): boolean {
  return editor.selectedId === PRODUCT_ID
}

/**
 * The list this breakpoint edits. Editing one screen class never changes
 * another: the smaller screen classes that still inherit from it get their own
 * copy first, and a breakpoint that inherits gets its own copy at the first change.
 */
function editableItems(document: Document): DecorItem[] {
  const target = breakpoint()
  detachSmaller(document, target, 'items')
  return ownItems(document, target)
}

const SMALLER: Record<Breakpoint, Breakpoint[]> = {
  desktop: ['tablet', 'mobile'],
  tablet: ['mobile'],
  mobile: [],
}

/** The list of a screen class, materialised from what it shows if it inherited. */
function ownItems(document: Document, target: Breakpoint): DecorItem[] {
  const composition = document.composition
  const lists = composition.breakpoints
  if (target === 'desktop') return lists.desktop
  const own = lists[target]
  if (own) return own
  let copy: DecorItem[]
  if (target === 'mobile') {
    const { picture, aspect } = mobilePictureOf(composition)
    copy = clone(compositionOnDevice(composition, 'mobile', picture, aspect).items)
    if (picture && !composition.mobileFrame) composition.mobileFrame = frameOf(picture)
  } else copy = clone(itemsFor(composition, target))
  lists[target] = copy
  return lists[target] ?? copy
}

/** The staging of a screen class, materialised from what it shows if it inherited. */
function ownStaging(document: Document, target: Breakpoint): Staging {
  const composition = document.composition
  const set = composition.staging
  const own = set[target]
  if (own) return own
  let copy: Staging
  if (target === 'mobile') {
    const { picture, aspect } = mobilePictureOf(composition)
    copy = clone(
      compositionOnDevice(composition, 'mobile', picture, aspect).staging ?? defaultStaging(),
    )
    if (picture && !composition.mobileFrame) composition.mobileFrame = frameOf(picture)
  } else copy = clone(stagingFor(composition, target) ?? defaultStaging())
  set[target] = copy
  return set[target] ?? copy
}

/**
 * Before a screen class changes, the smaller ones that inherit from it take a
 * copy of what they show now: the change stays on the screen class edited.
 */
function detachSmaller(document: Document, target: Breakpoint, part: 'items' | 'staging') {
  const { breakpoints, staging } = document.composition
  for (const smaller of SMALLER[target]) {
    if (part === 'items' && breakpoints[smaller] === null) ownItems(document, smaller)
    // A staging that inherits nothing yet is the scene's own (identity): it
    // becomes explicit, so a change on the larger screen does not reach it.
    if (part === 'staging' && staging[smaller] === null) ownStaging(document, smaller)
  }
}

// --- The custom mobile picture of the scene being edited ---

/**
 * The scene's custom mobile picture (the user's own `mobile.webp`, found by
 * the image pipeline) and the aspect of its main photograph.
 */
function mobilePictureOf(composition: SceneComposition): {
  picture: DevicePicture | null
  aspect: number
} {
  const { collection, zone } = composition
  const ritual = rituals.find((entry) => entry.id === collection)
  const mobile = { width: 390, height: 844 }
  if (zone === 'carousel') {
    const scene = ritual?.carouselScene
    if (!scene) return { picture: null, aspect: 1 }
    const framing = carouselFraming(scene, mobile)
    return {
      picture: pictureForFrame(
        customMobilePicture(scene.photo, scene.framing.narrow),
        composition.mobileFrame,
      ),
      aspect: framing.width / framing.height,
    }
  }
  const experience = ritual ? getExperience(ritual.id) : null
  if (!experience) return { picture: null, aspect: 1 }
  const scene = zoneScenes(experience, (kind) =>
    kind === zone ? composition : getComposition(collection, kind),
  )[zone]
  if (!scene) return { picture: null, aspect: 1 }
  const framing = sceneFraming(scene, mobile)
  return {
    picture: pictureForFrame(
      customMobilePicture(scene.photo, scene.framing.narrow),
      composition.mobileFrame,
    ),
    aspect: framing.width / framing.height,
  }
}

/**
 * The framing the scene being edited has on the editor's viewport, before
 * the editor's own changes (what `null` means in `staging[…].backdrop`), in
 * the coordinates of the picture it draws: the same functions as the page.
 */
export function currentFramingDefaults(): {
  focusX: number
  focusY: number
  zoom: number
  contactX: number
  contactY: number
} | null {
  const document = currentDocument()
  if (!document) return null
  const viewport = editor.viewport
  const target = breakpoint()
  const ritual = rituals.find((entry) => entry.id === editor.collection)
  let framing: { focusX: number; focusY: number; zoom?: number; contactX: number; contactY: number }
  if (editor.zone === 'carousel') {
    const scene = ritual?.carouselScene
    if (!scene) return null
    const picture = devicePicture(
      scene.photo,
      target,
      scene.framing.narrow,
      document.composition.mobileFrame,
    )
    framing = carouselFraming(picture ? sceneOnPicture(scene, picture, viewport) : scene, viewport)
  } else {
    const experience = ritual ? getExperience(ritual.id) : null
    if (!experience) return null
    const zone = editor.zone
    const scene = zoneScenes(experience, (kind) =>
      kind === zone ? document.composition : getComposition(editor.collection, kind),
    )[zone]
    if (!scene) return null
    const picture = devicePicture(
      scene.photo,
      target,
      scene.framing.narrow,
      document.composition.mobileFrame,
    )
    framing = sceneFraming(picture ? sceneOnPicture(scene, picture, viewport) : scene, viewport)
  }
  return {
    focusX: framing.focusX,
    focusY: framing.focusY,
    zoom: framing.zoom ?? 1,
    contactX: framing.contactX,
    contactY: framing.contactY,
  }
}

/** The custom mobile picture of the scene being edited, if any. */
export function currentMobilePicture(): DevicePicture | null {
  const document = currentDocument()
  return document ? mobilePictureOf(document.composition).picture : null
}

/**
 * The composition with its own mobile decor and staging measured on what
 * phones draw: moved onto the custom mobile picture (and `mobileFrame`
 * written) when the scene has one, back onto the main photograph when it no
 * longer has. The look is the same as the file's (the site converts the same
 * way when it draws it); only «Guardar» writes it.
 */
export function normalizeMobile(input: SceneComposition): SceneComposition {
  const composition = clone(input)
  const { picture, aspect } = mobilePictureOf(composition)
  const frame = composition.mobileFrame
  const { mobile } = composition.breakpoints
  const staging = composition.staging.mobile
  if (picture && !frame) {
    if (mobile === null && staging === null) return composition
    const map = pictureMap(picture, aspect)
    if (mobile) composition.breakpoints.mobile = mobile.map((item) => itemToPicture(item, map))
    if (staging) composition.staging.mobile = stagingToPicture(staging, map)
    composition.mobileFrame = frameOf(picture)
  } else if (!picture && frame) {
    const map = frameMap(frame, aspect)
    if (mobile) composition.breakpoints.mobile = mobile.map((item) => itemFromPicture(item, map))
    if (staging) composition.staging.mobile = stagingFromPicture(staging, map)
    delete composition.mobileFrame
  } else if (picture && frame && JSON.stringify(frameOf(picture)) !== JSON.stringify(frame)) {
    // The user replaced the picture: positions stay fractions of it.
    composition.mobileFrame = frameOf(picture)
  }
  return composition
}

// --- Staging: the product and the photograph's framing ---

/** Staging on the breakpoint being edited (identity when nothing was changed). */
export function currentStaging(): Staging {
  const document = currentDocument()
  if (!document) return defaultStaging()
  const target = breakpoint()
  if (target !== 'mobile') return stagingFor(document.composition, target) ?? defaultStaging()
  const { picture, aspect } = mobilePictureOf(document.composition)
  return (
    compositionOnDevice(document.composition, 'mobile', picture, aspect).staging ?? defaultStaging()
  )
}

export function stagingInheritance(): Breakpoint | null {
  const document = currentDocument()
  return document ? stagingInheritedFrom(document.composition, breakpoint()) : null
}

/** The staging this breakpoint edits, created from what it shows on first change. */
function editableStaging(document: Document): Staging {
  const target = breakpoint()
  detachSmaller(document, target, 'staging')
  return ownStaging(document, target)
}

function mutateStaging(change: (staging: Staging) => void, coalesce?: string) {
  const document = currentDocument()
  if (!document) return
  record(document, coalesce)
  change(editableStaging(document))
}

export function updateProduct(patch: Partial<ProductTransform>, coalesce?: string) {
  mutateStaging(
    (staging) => {
      Object.assign(staging.product, patch)
    },
    coalesce ?? `product:${Object.keys(patch).join()}`,
  )
}

/** Live change during a gesture on the product (the gesture records the step). */
export function setProductLive(transform: ProductTransform) {
  const document = currentDocument()
  if (!document) return
  Object.assign(editableStaging(document).product, roundTransform(transform))
}

export function updateBackdrop(patch: Partial<BackdropFraming>, coalesce?: string) {
  mutateStaging(
    (staging) => {
      Object.assign(staging.backdrop, patch)
    },
    coalesce ?? `backdrop:${Object.keys(patch).join()}`,
  )
}

/** Back on the pedestal (or the zone's own place): keeps the rotation and the scale. */
export function realignProduct() {
  updateProduct({ x: 0, y: 0, z: 0 }, 'product:realign')
  notify('Producto alineado de nuevo con el pedestal.')
}

/** The scene's own pose: every transform of this screen class undone. */
export function resetProduct() {
  updateProduct({ ...IDENTITY_TRANSFORM }, 'product:reset')
  notify('Transformaciones del producto restablecidas.')
}

export function resetBackdrop() {
  updateBackdrop({ ...EMPTY_BACKDROP }, 'backdrop:reset')
}

/**
 * A one-off copy of another screen class's staging (product, framing and
 * look) into this one. Never a link: later changes stay where they are made.
 */
export function copyStagingFrom(source: Breakpoint) {
  const document = currentDocument()
  const target = breakpoint()
  if (!document || source === target) return
  record(document)
  detachSmaller(document, target, 'staging')
  const from = stagingFor(document.composition, source)
  let copy = clone(from ?? defaultStaging())
  if (target === 'mobile' || source === 'mobile') {
    const { picture, aspect } = mobilePictureOf(document.composition)
    const frame = document.composition.mobileFrame
    if (source === 'mobile' && frame && document.composition.staging.mobile) {
      copy = stagingFromPicture(copy, frameMap(frame, aspect))
    }
    if (target === 'mobile' && picture) {
      copy = stagingToPicture(copy, pictureMap(picture, aspect))
      document.composition.mobileFrame ??= frameOf(picture)
    }
  }
  document.composition.staging[target] = copy
  notify(`Encuadre y producto copiados de ${BREAKPOINT_LABELS[source]}.`)
}

// --- Look of the photograph («Ajustes visuales del fondo»), per screen class ---

/** The look on the breakpoint being edited (neutral when never set). */
export function currentLook(): BackdropLook {
  return { ...NEUTRAL_LOOK, ...currentStaging().look }
}

export function updateLook(patch: Partial<BackdropLook>, coalesce?: string) {
  mutateStaging(
    (staging) => {
      const look = { ...NEUTRAL_LOOK, ...staging.look, ...patch }
      // A neutral look is not written: the file stays as it was.
      if (isNeutralLook(look) && look.veilColor === NEUTRAL_LOOK.veilColor) delete staging.look
      else staging.look = look
    },
    coalesce ?? `look:${Object.keys(patch).join()}`,
  )
}

export function resetLook() {
  mutateStaging((staging) => {
    delete staging.look
  }, 'look:reset')
  notify('Ajustes visuales del fondo restablecidos (neutros).')
}

function roundTransform(transform: ProductTransform): ProductTransform {
  return {
    x: round(transform.x),
    y: round(transform.y),
    z: round(transform.z, 3),
    rotateX: round(transform.rotateX, 2),
    rotateY: round(transform.rotateY, 2),
    rotateZ: round(transform.rotateZ, 2),
    scale: round(transform.scale, 4),
  }
}

// --- History ---

const snapshot = (document: Document) => JSON.stringify(toRaw(document.composition))

function restore(document: Document, text: string) {
  const data = JSON.parse(text) as SceneComposition
  document.composition.breakpoints = data.breakpoints
  document.composition.staging = data.staging
  // Optional parts: restored, or removed when the step had none.
  if (data.background) document.composition.background = data.background
  else delete document.composition.background
  if (data.lighting) document.composition.lighting = data.lighting
  else delete document.composition.lighting
  if (data.mobileFrame) document.composition.mobileFrame = data.mobileFrame
  else delete document.composition.mobileFrame
}

/**
 * Remembers the state before a change. Changes of the same property within a
 * short time (a slider being dragged) make one step.
 */
function record(document: Document, coalesce?: string) {
  const now = performance.now()
  const last = document.lastRecord
  if (coalesce && last?.key === coalesce && now - last.time < COALESCE_MS) {
    document.lastRecord = { key: coalesce, time: now }
    return
  }
  document.past.push(snapshot(document))
  if (document.past.length > HISTORY_LIMIT) document.past.shift()
  document.future = []
  document.lastRecord = coalesce ? { key: coalesce, time: now } : null
}

/** For gestures (drag, G/S/R, gizmo): the state when it started, recorded if it commits. */
export function beginGesture(): string | null {
  const document = currentDocument()
  return document ? snapshot(document) : null
}

export function commitGesture(before: string | null) {
  const document = currentDocument()
  if (!document || before === null || before === snapshot(document)) return
  document.past.push(before)
  if (document.past.length > HISTORY_LIMIT) document.past.shift()
  document.future = []
  document.lastRecord = null
}

export function cancelGesture(before: string | null) {
  const document = currentDocument()
  if (document && before !== null) restore(document, before)
}

export function undo() {
  const document = currentDocument()
  const previous = document?.past.pop()
  if (!document || previous === undefined) return
  document.future.push(snapshot(document))
  restore(document, previous)
  document.lastRecord = null
  keepSelection()
}

export function redo() {
  const document = currentDocument()
  const next = document?.future.pop()
  if (!document || next === undefined) return
  document.past.push(snapshot(document))
  restore(document, next)
  document.lastRecord = null
  keepSelection()
}

function keepSelection() {
  if (editor.selectedId === PRODUCT_ID || editor.selectedId === BACKGROUND_ID) return
  if (!currentItems().some((item) => item.id === editor.selectedId)) editor.selectedId = null
}

// --- Editing the decor ---

function mutate(change: (items: DecorItem[]) => void, coalesce?: string) {
  const document = currentDocument()
  if (!document) return
  record(document, coalesce)
  change(editableItems(document))
}

/** Live change during a gesture (no history step of its own). */
export function setLive(id: string, patch: Partial<DecorItem>) {
  const document = currentDocument()
  if (!document) return
  const item = editableItems(document).find((entry) => entry.id === id)
  if (item && !item.locked) Object.assign(item, patch)
}

export function update(id: string, patch: Partial<DecorItem>, coalesce?: string) {
  const item = currentItems().find((entry) => entry.id === id)
  if (!item) return
  // A locked element only accepts unlocking, hiding and renaming.
  const allowed = ['locked', 'visible', 'name']
  if (item.locked && Object.keys(patch).some((key) => !allowed.includes(key))) {
    notify('El elemento está bloqueado.', 'error')
    return
  }
  mutate(
    (items) => {
      const target = items.find((entry) => entry.id === id)
      if (target) Object.assign(target, patch)
    },
    coalesce ?? `${id}:${Object.keys(patch).join()}`,
  )
}

function uniqueId(base: string, items: DecorItem[], numbered = false): string {
  const stem =
    base
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 50) || 'elemento'
  const taken = new Set(items.map((item) => item.id))
  if (!numbered && !taken.has(stem)) return stem
  for (let index = 2; ; index++) {
    const id = `${stem}-${index}`
    if (!taken.has(id)) return id
  }
}

const topOrder = (items: DecorItem[], layer: DecorItem['layer']) =>
  Math.max(0, ...items.filter((item) => item.layer === layer).map((item) => item.order))

/**
 * What an element added from the library starts with: on the wall's plane
 * (depth 0: it neither follows the cursor nor travels further than the
 * photograph when the scene slides), no ambient animation, and a soft
 * contact shadow. The parallax shares stay at 100 % so that raising the depth
 * later moves it as usual. Elements already placed and duplicates keep their
 * own values.
 */
export const NEW_ITEM_DEFAULTS = Object.freeze({
  depth: 0,
  parallax: Object.freeze({ x: 1, y: 1 }),
})

/**
 * The soft, discreet contact shadow of a new element: an ellipse under the
 * base of its silhouette (never a rectangle around the image), slightly
 * narrower than the element, drawn under it.
 */
export function newItemShadow(anchor: { x: number; y: number }) {
  return {
    width: 0.9,
    height: 0.14,
    opacity: 0.35,
    offsetX: 0,
    // Centred just above the bottom of the element's box, whatever its anchor.
    offsetY: round(0.96 - anchor.y, 2),
  }
}

/** New instance of a library image, centred in what is on screen. */
export function addAsset(asset: LibraryAsset, at: { x: number; y: number; size: number }) {
  if (!capabilities().decor) {
    notify('Esta zona no tiene fotografía: no admite elementos decorativos.', 'error')
    return
  }
  const file =
    asset.src
      .split('/')
      .pop()
      ?.replace(/\.webp$/i, '') ?? 'elemento'
  let created = ''
  mutate((items) => {
    const id = uniqueId(file, items)
    created = id
    items.push({
      id,
      name: file,
      asset: { ...asset },
      x: round(at.x),
      y: round(at.y),
      size: round(at.size),
      rotate: 0,
      flip: false,
      anchor: { x: 0.5, y: 0.5 },
      ...NEW_ITEM_DEFAULTS,
      parallax: { ...NEW_ITEM_DEFAULTS.parallax },
      layer: 'back',
      order: topOrder(items, 'back') + 1,
      opacity: 1,
      blur: 0,
      light: 1,
      shadow: newItemShadow({ x: 0.5, y: 0.5 }),
      drift: null,
      visible: true,
      locked: false,
    })
  })
  editor.selectedId = created
  notify(`Añadido «${file}».`)
}

export function duplicate(id = editor.selectedId) {
  if (id === PRODUCT_ID) {
    notify('El producto 3D no se duplica.', 'error')
    return
  }
  const source = currentItems().find((item) => item.id === id)
  if (!source) return
  let created = ''
  mutate((items) => {
    // Every value kept (position, order, depth, shadow, animation…): only
    // the id and the name are new, and the copy is unlocked so it can be
    // moved. Right after the original in the file with the same order, it is
    // drawn just above it (moveLayer and the layer list agree).
    const copy = clone(source)
    copy.id = uniqueId(source.id.replace(/-\d+$/, ''), items, true)
    copy.name = `${source.name} (copia)`.slice(0, 80)
    copy.locked = false
    created = copy.id
    const index = items.findIndex((item) => item.id === source.id)
    items.splice(index + 1, 0, copy)
  })
  editor.selectedId = created
  notify(`Duplicado como «${created}».`)
}

export function remove(id = editor.selectedId) {
  if (id === PRODUCT_ID) {
    notify('El producto principal no se puede eliminar.', 'error')
    return
  }
  const item = currentItems().find((entry) => entry.id === id)
  if (!item) return
  if (item.locked) {
    notify('El elemento está bloqueado.', 'error')
    return
  }
  mutate((items) => {
    const index = items.findIndex((entry) => entry.id === id)
    if (index >= 0) items.splice(index, 1)
  })
  if (editor.selectedId === id) editor.selectedId = null
  notify(`Eliminado «${item.name}».`)
}

/** One step up or down in the drawing order of its layer. */
export function reorder(id: string, direction: 1 | -1) {
  const layer = currentItems().find((entry) => entry.id === id)?.layer
  const sorted = currentItems()
    .filter((item) => item.layer === layer)
    .sort((a, b) => a.order - b.order)
  const index = sorted.findIndex((item) => item.id === id)
  const neighbour = sorted[index + direction]
  const item = sorted[index]
  if (!item || !neighbour) return
  mutate((items) => {
    const a = items.find((entry) => entry.id === item.id)
    const b = items.find((entry) => entry.id === neighbour.id)
    if (!a || !b) return
    const order = a.order === b.order ? b.order + direction : b.order
    b.order = a.order
    a.order = order
  })
}

/**
 * Moves an element to a place in the layer list (drag and drop), as the list
 * shows it: `index` counts from the top, the element nearest the viewer. The
 * layer may change (in front of / behind the product). Only the drawing order
 * changes: position, scale, rotation, depth, parallax, shadow and animation
 * stay as they are. The other elements keep their relative order.
 */
export function moveLayer(id: string, layer: DecorItem['layer'], index: number) {
  const moving = currentItems().find((entry) => entry.id === id)
  if (!moving) return
  if (moving.locked) {
    notify('El elemento está bloqueado.', 'error')
    return
  }
  // The list as shown: top first (highest order), the array order breaking ties.
  const shown = (items: DecorItem[], which: DecorItem['layer']) =>
    items
      .map((item, position) => ({ item, position }))
      .filter((entry) => entry.item.layer === which)
      .sort((a, b) => b.item.order - a.item.order || b.position - a.position)
      .map((entry) => entry.item.id)
  const before = shown(currentItems(), layer).filter((entry) => entry !== id)
  const target = Math.min(Math.max(Math.round(index), 0), before.length)
  const after = [...before.slice(0, target), id, ...before.slice(target)]
  const current = shown(currentItems(), moving.layer)
  if (moving.layer === layer && current.join() === after.join()) return
  mutate((items) => {
    const byId = new Map(items.map((item) => [item.id, item]))
    const element = byId.get(id)
    if (!element) return
    element.layer = layer
    // Renumbered bottom to top (1…n): the same drawing order for the others.
    after.forEach((entry, position) => {
      const item = byId.get(entry)
      if (item) item.order = after.length - position
    })
  })
  notify(`«${moving.name}» movido en el orden de capas.`)
}

/**
 * A one-off copy of another screen class's elements into this one (replacing
 * its list). Never a link: later changes stay where they are made.
 */
export function copyBreakpointFrom(source: Breakpoint) {
  const document = currentDocument()
  const target = breakpoint()
  if (!document || source === target) return
  record(document)
  detachSmaller(document, target, 'items')
  const composition = document.composition
  const { picture, aspect } = mobilePictureOf(composition)
  // What the source shows, on the main photograph.
  let items = clone(itemsFor(composition, source))
  if (source === 'mobile' && composition.mobileFrame && composition.breakpoints.mobile) {
    const map = frameMap(composition.mobileFrame, aspect)
    items = items.map((item) => itemFromPicture(item, map))
  }
  if (target === 'mobile' && picture) {
    const map = pictureMap(picture, aspect)
    items = items.map((item) => itemToPicture(item, map))
    if (!composition.mobileFrame) {
      // Its own staging, if any, moves onto the picture with it.
      const staging = composition.staging.mobile
      if (staging) composition.staging.mobile = stagingToPicture(staging, map)
      composition.mobileFrame = frameOf(picture)
    }
  }
  composition.breakpoints[target] = items
  keepSelection()
  notify(`Elementos copiados de ${BREAKPOINT_LABELS[source]} (${items.length}).`)
}

/** An empty composition for this screen class (valid: nothing inherited). */
export function clearBreakpoint() {
  const document = currentDocument()
  const target = breakpoint()
  if (!document) return
  record(document)
  detachSmaller(document, target, 'items')
  const composition = document.composition
  if (target === 'mobile' && !composition.mobileFrame) {
    const { picture, aspect } = mobilePictureOf(composition)
    if (picture) {
      const staging = composition.staging.mobile
      if (staging)
        composition.staging.mobile = stagingToPicture(staging, pictureMap(picture, aspect))
      composition.mobileFrame = frameOf(picture)
    }
  }
  document.composition.breakpoints[target] = []
  editor.selectedId = null
  notify(`Composición de ${BREAKPOINT_LABELS[target]} vaciada.`)
}

export const defaultDrift = (id: string) => ({
  x: 8,
  y: 10,
  rotate: 10,
  seconds: 16,
  phase: Math.round(hashUnit(id) * 100) / 100,
})
export const defaultShadow = () => ({
  width: 1.05,
  height: 0.16,
  opacity: 0.5,
  offsetX: -0.06,
  offsetY: 0,
})

export function round(value: number, digits = 4) {
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

// --- Drafts, files and the project ---

function readDraft(key: string): SceneComposition | null {
  const text = localStorage.getItem(draftKey(key))
  if (!text) return null
  try {
    const result = validateComposition(JSON.parse(text))
    if (result.ok) return result.value
  } catch {
    // Unreadable draft: ignored, the saved file is used.
  }
  localStorage.removeItem(draftKey(key))
  return null
}

let draftTimer = 0
/** Drafts follow every change (debounced); an unchanged scene has none. */
watch(
  () => editor.documents,
  () => {
    window.clearTimeout(draftTimer)
    draftTimer = window.setTimeout(writeDrafts, 250)
  },
  { deep: true },
)

export function writeDrafts() {
  window.clearTimeout(draftTimer)
  for (const [key, document] of Object.entries(editor.documents)) {
    if (isDirty(key)) {
      localStorage.setItem(draftKey(key), serializeComposition(document.composition))
    } else localStorage.removeItem(draftKey(key))
  }
}

interface UiMemory {
  collection: string
  zone: CompositionZone
  viewport: string
  left: PanelState
  right: PanelState
  frozen: boolean
}

export function rememberUi() {
  const memory: UiMemory = {
    collection: editor.collection,
    zone: editor.zone,
    viewport: editor.viewport.id,
    left: { ...editor.left },
    right: { ...editor.right },
    frozen: editor.frozen,
  }
  localStorage.setItem(UI_KEY, JSON.stringify(memory))
}

function readUi(): Partial<UiMemory> {
  try {
    const data = JSON.parse(localStorage.getItem(UI_KEY) ?? 'null') as Partial<UiMemory> | null
    return data && typeof data === 'object' ? data : {}
  } catch {
    return {}
  }
}

const panelOf = (value: unknown, fallback: PanelState): PanelState => {
  const panel = value as Partial<PanelState> | undefined
  return {
    width:
      typeof panel?.width === 'number' ? Math.min(Math.max(panel.width, 200), 560) : fallback.width,
    open: typeof panel?.open === 'boolean' ? panel.open : fallback.open,
  }
}

/** Back to the saved file (the change itself can be undone). */
export function resetToSaved() {
  const document = currentDocument()
  if (!document) return
  record(document)
  restore(document, JSON.stringify(JSON.parse(document.savedText)))
  keepSelection()
  notify('Composición restablecida a la versión guardada en el proyecto.')
}

export function exportCurrent() {
  const document = currentDocument()
  if (!document) return
  const blob = new Blob([serializeComposition(document.composition)], { type: 'application/json' })
  const link = Object.assign(window.document.createElement('a'), {
    href: URL.createObjectURL(blob),
    download: `${editor.collection}-${editor.zone}.json`,
  })
  link.click()
  URL.revokeObjectURL(link.href)
  notify(`Exportado ${link.download}.`)
}

export async function importFile(file: File) {
  let data: unknown
  try {
    data = JSON.parse(await file.text())
  } catch {
    notify('El archivo no es JSON válido.', 'error')
    return
  }
  const result = validateComposition(data)
  if (!result.ok) {
    notify('La composición importada no es válida.', 'error', result.errors)
    return
  }
  const key = compositionKey(result.value.collection, result.value.zone)
  const document = ensureDocument(key)
  if (!document) {
    notify(`No existe la escena ${key} en el proyecto.`, 'error')
    return
  }
  const zoneChanged =
    editor.collection !== result.value.collection || editor.zone !== result.value.zone
  editor.collection = result.value.collection
  editor.zone = result.value.zone
  record(document)
  // The whole composition: its background and lighting too, not only the layers.
  restore(document, JSON.stringify(result.value))
  keepSelection()
  if (zoneChanged) travel()
  notify(`Importada la composición de ${key}. Revísala y guárdala en el proyecto.`, 'ok')
}

export async function saveToProject() {
  const document = currentDocument()
  if (!document) return
  const result = validateComposition(toRaw(document.composition))
  if (!result.ok) {
    notify('La composición no es válida.', 'error', result.errors)
    return
  }
  try {
    const response = await fetch('/__scene-editor/save', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Scene-Editor': '1' },
      body: JSON.stringify(result.value),
    })
    const answer = (await response.json()) as { file?: string; error?: string; details?: string[] }
    if (!response.ok) {
      notify(answer.error ?? `Error ${response.status}`, 'error', answer.details ?? [])
      return
    }
    document.savedText = serializeComposition(result.value)
    localStorage.removeItem(draftKey(currentKey()))
    notify(`Guardado en ${answer.file ?? 'el proyecto'}.`, 'ok')
  } catch {
    notify('No se pudo contactar con el servidor de desarrollo. Exporta el JSON.', 'error')
  }
}

export async function loadAssets() {
  editor.assetsError = ''
  if (!capabilities().decor) {
    editor.assets = []
    return
  }
  try {
    const response = await fetch(
      `/__scene-editor/assets?collection=${encodeURIComponent(editor.collection)}`,
    )
    if (!response.ok) throw new Error(String(response.status))
    editor.assets = ((await response.json()) as { assets: LibraryAsset[] }).assets
  } catch {
    editor.assets = []
    editor.assetsError = 'No se pudo leer la biblioteca (¿npm run dev?).'
  }
}

let statusTimer = 0
export function notify(
  message: string,
  kind: 'info' | 'ok' | 'error' = 'info',
  errors: string[] = [],
) {
  editor.status = message
  editor.statusKind = kind
  editor.errors = errors
  window.clearTimeout(statusTimer)
  if (kind !== 'error') statusTimer = window.setTimeout(() => (editor.status = ''), 4000)
}

// --- Navigation of the scene ---

/** Sends the scene in the viewport to the collection and zone being edited. */
export function travel() {
  frame?.goTo(editor.collection, editor.zone)
}

export function selectCollection(collection: string) {
  const zones = availableScenes().find((entry) => entry.collection === collection)?.zones ?? []
  editor.collection = collection
  if (!zones.includes(editor.zone)) editor.zone = zones[0] ?? 'carousel'
  editor.selectedId = null
  rememberUi()
  void loadAssets()
  travel()
}

export function selectZone(zone: CompositionZone) {
  editor.zone = zone
  editor.selectedId = null
  rememberUi()
  void loadAssets()
  travel()
}

export function setViewport(id: string) {
  const preset = VIEWPORTS.find((entry) => entry.id === id)
  if (!preset) return
  editor.viewport = { id: preset.id, width: preset.width, height: preset.height }
  rememberUi()
}

/** Frame URL for the current target (the site, plus the agent). */
export function frameUrl(): string {
  const ritualZone = editor.zone !== 'carousel' && getExperience(editor.collection as RitualId)
  return `${location.pathname}?scene-frame=1${ritualZone ? `#ritual/${editor.collection}` : ''}`
}

// --- Start ---

export function initEditor() {
  const memory = readUi()
  const scenes = availableScenes()
  const scene = scenes.find((entry) => entry.collection === memory.collection) ?? scenes[0]
  if (scene) {
    editor.collection = scene.collection
    editor.zone =
      memory.zone && scene.zones.includes(memory.zone)
        ? memory.zone
        : (scene.zones[0] ?? 'carousel')
  }
  const preset = VIEWPORTS.find((entry) => entry.id === memory.viewport)
  if (preset) editor.viewport = { id: preset.id, width: preset.width, height: preset.height }
  editor.left = panelOf(memory.left, editor.left)
  editor.right = panelOf(memory.right, editor.right)
  if (typeof memory.frozen === 'boolean') editor.frozen = memory.frozen
  for (const entry of scenes) {
    for (const zone of entry.zones) ensureDocument(compositionKey(entry.collection, zone))
  }
  void loadAssets()
}

export { BREAKPOINTS }
