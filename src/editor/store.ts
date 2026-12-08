/**
 * DEVELOPMENT TOOL — state of the Scene Editor (never in the production bundle:
 * only reachable through the dynamic import in App.vue, behind
 * `import.meta.env.DEV`).
 *
 * The editor works on copies of the saved compositions and hands them to the
 * real scene through `devScene.overrides`: the page itself is the viewport, no
 * second representation is drawn.
 *
 * - Every change is recorded (undo/redo) and kept as a draft in localStorage,
 *   so a reload never loses work.
 * - «Guardar en el proyecto» sends the composition to the dev server, which
 *   validates it and writes src/data/scenes/<collection>/<zone>.json.
 */
import { reactive, toRaw, watch } from 'vue'
import {
  BREAKPOINTS,
  inheritedFrom,
  itemsFor,
  serializeComposition,
  validateComposition,
  type Breakpoint,
  type CompositionZone,
  type DecorItem,
  type SceneComposition,
} from '@/experience/compositionSchema'
import { hashUnit } from '@/experience/parallax'
import {
  breakpointOf,
  compositionKey,
  devScene,
  savedCompositions,
} from '@/experience/sceneComposition'
import { ZONES } from '@/types/experience'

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

export type Tool = 'move' | 'scale' | 'rotate'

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
export const ZONE_LABELS: Partial<Record<CompositionZone, string>> = {
  properties: 'Zona 3 · Propiedades',
  closing: 'Zona 4 · Cierre',
}

function bridge() {
  if (!devScene) throw new Error('The Scene Editor only runs in development.')
  return devScene
}

const clone = <T>(value: T): T => structuredClone(toRaw(value))

interface EditorState {
  open: boolean
  /** No panels, no outline: the page exactly as visitors see it. */
  preview: boolean
  /** A device window opened from the editor: shows, never writes drafts. */
  follower: boolean
  /** Parallax and ambient motion paused while placing elements. */
  frozen: boolean
  collection: string
  zone: CompositionZone
  /** `null`: the breakpoint of this window's viewport. */
  forcedBreakpoint: Breakpoint | null
  viewportBreakpoint: Breakpoint
  selectedId: string | null
  tool: Tool | null
  assets: LibraryAsset[]
  assetsError: string
  status: string
  statusKind: 'info' | 'ok' | 'error'
  errors: string[]
  documents: Record<string, Document>
}

export const editor = reactive<EditorState>({
  open: false,
  preview: false,
  follower: false,
  frozen: true,
  collection: 'ayurveda',
  zone: 'properties',
  forcedBreakpoint: null,
  viewportBreakpoint: breakpointOf({ width: window.innerWidth, height: window.innerHeight }),
  selectedId: null,
  tool: null,
  assets: [],
  assetsError: '',
  status: '',
  statusKind: 'info',
  errors: [],
  documents: {},
})

// --- Collections, zones and documents ---

/** Collections and zones that have a saved composition. */
export function availableScenes(): { collection: string; zones: CompositionZone[] }[] {
  const map = new Map<string, Set<CompositionZone>>()
  for (const composition of [...savedCompositions(), ...bridge().saved.values()]) {
    const zones = map.get(composition.collection) ?? new Set()
    zones.add(composition.zone)
    map.set(composition.collection, zones)
  }
  return [...map].map(([collection, zones]) => ({
    collection,
    zones: ZONES.filter((zone) => zones.has(zone)),
  }))
}

export const currentKey = () => compositionKey(editor.collection, editor.zone)
export const breakpoint = (): Breakpoint => editor.forcedBreakpoint ?? editor.viewportBreakpoint

function savedComposition(key: string): SceneComposition | null {
  return (
    bridge().saved.get(key) ??
    savedCompositions().find((entry) => compositionKey(entry.collection, entry.zone) === key) ??
    null
  )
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
  const document = editor.documents[key]
  bridge().overrides.set(key, document.composition)
  return document
}

export function currentDocument(): Document | null {
  return ensureDocument(currentKey())
}

export function isDirty(key = currentKey()): boolean {
  const document = editor.documents[key]
  return Boolean(document && serializeComposition(document.composition) !== document.savedText)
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

// --- History ---

const snapshot = (document: Document) => JSON.stringify(toRaw(document.composition))

function restore(document: Document, text: string) {
  const data = JSON.parse(text) as SceneComposition
  document.composition.breakpoints = data.breakpoints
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

/** For gestures (drag, G/S/R): the state when it started, recorded if it commits. */
export function beginGesture(): string | null {
  const document = currentDocument()
  return document ? snapshot(document) : null
}

export function commitGesture(before: string | null) {
  const document = currentDocument()
  if (!document || before === null || before === snapshot(document)) return
  document.past.push(before)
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
  if (!currentItems().some((item) => item.id === editor.selectedId)) editor.selectedId = null
}

// --- Editing ---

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
  const sorted = currentItems()
    .filter((item) => item.layer === currentItems().find((entry) => entry.id === id)?.layer)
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
export const defaultShadow = () => ({ width: 1.05, height: 0.16, opacity: 0.5, offsetX: -0.06 })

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
    if (editor.follower) return
    window.clearTimeout(draftTimer)
    draftTimer = window.setTimeout(writeDrafts, 250)
  },
  { deep: true },
)

function writeDrafts() {
  for (const [key, document] of Object.entries(editor.documents)) {
    if (isDirty(key))
      localStorage.setItem(draftKey(key), serializeComposition(document.composition))
    else localStorage.removeItem(draftKey(key))
  }
}

/** Device windows follow the editor's drafts and zone live. */
window.addEventListener('storage', (event) => {
  if (!editor.open || !event.key?.startsWith(STORAGE)) return
  if (event.key === UI_KEY) {
    if (editor.follower) followUi?.()
    return
  }
  const key = event.key.slice(draftKey('').length)
  const document = editor.documents[key]
  if (!document) return
  const draft = readDraft(key)
  document.composition.breakpoints = draft
    ? draft.breakpoints
    : (JSON.parse(document.savedText) as SceneComposition).breakpoints
})

export function rememberUi() {
  if (editor.follower) return
  localStorage.setItem(UI_KEY, JSON.stringify({ collection: editor.collection, zone: editor.zone }))
}

export function readUi(): { collection: string; zone: CompositionZone } | null {
  try {
    const data = JSON.parse(localStorage.getItem(UI_KEY) ?? 'null') as {
      collection?: unknown
      zone?: unknown
    } | null
    if (typeof data?.collection === 'string' && ZONES.includes(data.zone as CompositionZone)) {
      return { collection: data.collection, zone: data.zone as CompositionZone }
    }
  } catch {
    // ignore
  }
  return null
}

let followUi: (() => void) | null = null
export function onFollowUi(handler: () => void) {
  followUi = handler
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
  editor.collection = result.value.collection
  editor.zone = result.value.zone
  record(document)
  document.composition.breakpoints = result.value.breakpoints
  keepSelection()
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
    bridge().saved.set(currentKey(), clone(result.value))
    localStorage.removeItem(draftKey(currentKey()))
    notify(`Guardado en ${answer.file ?? 'el proyecto'}.`, 'ok')
  } catch {
    notify('No se pudo contactar con el servidor de desarrollo. Exporta el JSON.', 'error')
  }
}

export async function loadAssets() {
  editor.assetsError = ''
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

// --- Open and close ---

export function openEditor(options: { preview?: boolean; follower?: boolean } = {}) {
  editor.preview = options.preview ?? false
  editor.follower = options.follower ?? false
  const ui = readUi()
  const scenes = availableScenes()
  const scene = scenes.find((entry) => entry.collection === ui?.collection) ?? scenes[0]
  if (scene) {
    editor.collection = scene.collection
    editor.zone = ui && scene.zones.includes(ui.zone) ? ui.zone : (scene.zones[0] ?? 'properties')
  }
  for (const entry of scenes) {
    for (const zone of entry.zones) ensureDocument(compositionKey(entry.collection, zone))
  }
  editor.open = true
  void loadAssets()
}

export function closeEditor() {
  window.clearTimeout(draftTimer)
  if (!editor.follower) writeDrafts()
  editor.open = false
  editor.tool = null
  editor.selectedId = null
  editor.documents = {}
  bridge().overrides.clear()
  bridge().breakpoint.value = null
}

watch(
  () => [editor.open, editor.forcedBreakpoint] as const,
  ([open, forced]) => {
    bridge().breakpoint.value = open ? forced : null
  },
)

export { BREAKPOINTS }
