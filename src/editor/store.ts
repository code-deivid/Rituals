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
 * - The product's transform and the photograph's framing are the composition's
 *   `staging`, per screen class, with the same inheritance as the decor.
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
  isBackgroundZone,
  isPedestalZone,
} from '@/experience/compositionSchema'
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

const clone = <T>(value: T): T => structuredClone(toRaw(value))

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
    // The framing of a background without pedestal is edited like the carousel's.
    backdrop: Boolean(scene) && !pedestal,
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
  const savedText = serializeComposition(saved)
  const composition = readDraft(key) ?? clone(saved)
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

/** Items drawn for the breakpoint being edited (inherited ones included). */
export function currentItems(): DecorItem[] {
  const document = currentDocument()
  return document ? itemsFor(document.composition, breakpoint()) : []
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
 * The list this breakpoint edits. A breakpoint that inherits gets its own copy
 * at the first change, so tablet and mobile can be tuned on their own.
 */
function editableItems(document: Document): DecorItem[] {
  const target = breakpoint()
  const lists = document.composition.breakpoints
  if (target === 'desktop') return lists.desktop
  const own = lists[target]
  if (own) return own
  const copy = clone(itemsFor(document.composition, target))
  lists[target] = copy
  return lists[target] ?? copy
}

// --- Staging: the product and the photograph's framing ---

/** Staging on the breakpoint being edited (identity when nothing was changed). */
export function currentStaging(): Staging {
  const document = currentDocument()
  const staging = document ? stagingFor(document.composition, breakpoint()) : null
  return staging ?? defaultStaging()
}

export function stagingInheritance(): Breakpoint | null {
  const document = currentDocument()
  return document ? stagingInheritedFrom(document.composition, breakpoint()) : null
}

/** The staging this breakpoint edits, created from what it inherits on first change. */
function editableStaging(document: Document): Staging {
  const target = breakpoint()
  const set = document.composition.staging
  const own = set[target]
  if (own) return own
  set[target] = clone(stagingFor(document.composition, target) ?? defaultStaging())
  return set[target] ?? defaultStaging()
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

/** Back to inheriting the staging from the larger screen. */
export function inheritStaging() {
  const document = currentDocument()
  const target = breakpoint()
  if (!document || target === 'desktop') return
  record(document)
  document.composition.staging[target] = null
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
      depth: 20,
      parallax: { x: 1, y: 1 },
      layer: 'back',
      order: topOrder(items, 'back') + 1,
      opacity: 1,
      blur: 0,
      light: 1,
      shadow: null,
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
    const copy = clone(source)
    copy.id = uniqueId(source.id.replace(/-\d+$/, ''), items, true)
    copy.name = `${source.name} (copia)`.slice(0, 80)
    copy.x = round(source.x + 0.015)
    copy.y = round(source.y + 0.015)
    copy.locked = false
    copy.order = topOrder(items, copy.layer) + 1
    created = copy.id
    items.push(copy)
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

/** Back to inheriting from the larger screen (drops this breakpoint's own list). */
export function inheritBreakpoint() {
  const document = currentDocument()
  const target = breakpoint()
  if (!document || target === 'desktop') return
  record(document)
  document.composition.breakpoints[target] = null
  keepSelection()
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
