<script setup lang="ts">
/**
 * DEVELOPMENT TOOL — the Scene Editor's page (`npm run dev`, `?editor=1`).
 * Never in a production build: src/main.ts imports it behind
 * `import.meta.env.DEV`.
 *
 * Laid out like a 3D editor: a toolbar, the hierarchy and library on the
 * left, the properties on the right, and between them the viewport. The
 * viewport is the real site in an iframe at the logical size being edited
 * (1920 × 1080, 390 × 844…), scaled to fit the room left by the panels, or
 * zoomed and panned at will. Scaling the view never changes what is edited:
 * the site inside lays itself out at its logical size, so positions,
 * breakpoints and the saved composition are exactly those of that screen.
 * Hiding, collapsing or resizing the panels only changes the view.
 */
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  reactive,
  ref,
  useTemplateRef,
  watch,
} from 'vue'
import { compositionWarnings } from '@/experience/compositionAdvice'
import { BREAKPOINTS, type CompositionZone, type DecorItem } from '@/experience/compositionSchema'
import BackgroundProperties from './BackgroundProperties.vue'
import DecorProperties from './DecorProperties.vue'
import ProductProperties from './ProductProperties.vue'
import type { HostApi, KeyInput } from './protocol'
import {
  BREAKPOINT_LABELS,
  BACKGROUND_ID,
  PRODUCT_ID,
  VIEWPORTS,
  ZONE_LABELS,
  addAsset,
  availableScenes,
  beginGesture,
  breakpoint,
  cancelGesture,
  capabilities,
  commitGesture,
  connectFrame,
  currentDocument,
  currentItems,
  currentStaging,
  dirtyKeys,
  duplicate,
  editor,
  exportCurrent,
  frameApi,
  frameUrl,
  importFile,
  clearBreakpoint,
  copyBreakpointFrom,
  inheritance,
  moveLayer,
  initEditor,
  isDirty,
  notify,
  redo,
  rememberUi,
  remove,
  reorder,
  resetToSaved,
  saveToProject,
  selectCollection,
  selectZone,
  selectedItem,
  setLive,
  setProductLive,
  setViewport,
  travel,
  undo,
  update,
  writeDrafts,
  type LibraryAsset,
  type Tool,
} from './store'

initEditor()

const viewportEl = useTemplateRef<HTMLElement>('viewport')
const fileInput = useTemplateRef<HTMLInputElement>('fileInput')
const library = useTemplateRef<HTMLElement>('library')
const iframeSrc = ref(frameUrl())

const scenes = computed(() => availableScenes())
const zones = computed(
  () => scenes.value.find((scene) => scene.collection === editor.collection)?.zones ?? [],
)
const can = computed(() => capabilities())
const item = computed(() => selectedItem())
const productSelected = computed(() => editor.selectedId === PRODUCT_ID)
const backgroundSelected = computed(
  () => editor.selectedId === BACKGROUND_ID && (can.value.background || can.value.backdrop),
)
const otherBreakpoints = computed(() => BREAKPOINTS.filter((entry) => entry !== breakpoint()))
const items = computed(() => currentItems())
const layers = computed(() =>
  (['front', 'back'] as const).map((layer) => ({
    layer,
    label: layer === 'front' ? 'Delante del producto' : 'Detrás del producto',
    // Top first, as the page draws them: the higher order, then (same order)
    // the later in the file, which the page draws on top (moveLayer agrees).
    items: items.value
      .map((entry, position) => ({ entry, position }))
      .filter(({ entry }) => entry.layer === layer)
      .sort((a, b) => b.entry.order - a.entry.order || b.position - a.position)
      .map(({ entry }) => entry),
  })),
)
const inherits = computed(() => inheritance())
const dirty = computed(() => isDirty())
const otherDirty = computed(() =>
  dirtyKeys().filter((key) => key !== `${editor.collection}/${editor.zone}`),
)
const history = computed(() => {
  const document = currentDocument()
  return { past: document?.past.length ?? 0, future: document?.future.length ?? 0 }
})
const productEdited = computed(() => {
  const { x, y, z, rotateX, rotateY, rotateZ, scale } = currentStaging().product
  return (
    x !== 0 || y !== 0 || z !== 0 || rotateX !== 0 || rotateY !== 0 || rotateZ !== 0 || scale !== 1
  )
})
const onScreen = computed(
  () =>
    editor.frame.ready &&
    editor.frame.collection === editor.collection &&
    editor.frame.zone === editor.zone,
)
const renaming = ref<string | null>(null)
/** Art-direction notes (never blocking): shown, never enforced. */
const warnings = computed(() => {
  const document = currentDocument()
  return document && can.value.decor ? compositionWarnings(document.composition, breakpoint()) : []
})
const itemWarnings = computed(() =>
  warnings.value.filter((warning) => warning.id && warning.id === editor.selectedId),
)
const warned = computed(() => new Set(warnings.value.map((warning) => warning.id)))

// --- The viewport: fit, zoom and pan (the view only, never the data) ---

const view = reactive({ x: 0, y: 0, fit: true, room: { width: 1, height: 1 } })
const FIT_MARGIN = 24
const ZOOM_RANGE = [0.05, 4] as const

const frameStyle = computed(() => ({
  width: `${editor.viewport.width}px`,
  height: `${editor.viewport.height}px`,
  transform: `translate(${view.x}px, ${view.y}px) scale(${editor.zoom})`,
}))

function fit() {
  const { width, height } = view.room
  const zoom = Math.min(
    (width - FIT_MARGIN * 2) / editor.viewport.width,
    (height - FIT_MARGIN * 2) / editor.viewport.height,
  )
  editor.zoom = Math.max(ZOOM_RANGE[0], Math.min(zoom, ZOOM_RANGE[1]))
  view.x = (width - editor.viewport.width * editor.zoom) / 2
  view.y = (height - editor.viewport.height * editor.zoom) / 2
  view.fit = true
}

/** Zoom keeping the point under the pointer (container px) in place. */
function zoomAt(point: { x: number; y: number }, factor: number) {
  const next = Math.max(ZOOM_RANGE[0], Math.min(editor.zoom * factor, ZOOM_RANGE[1]))
  const ratio = next / editor.zoom
  view.x = point.x - (point.x - view.x) * ratio
  view.y = point.y - (point.y - view.y) * ratio
  editor.zoom = next
  view.fit = false
}

function setZoom(zoom: number) {
  zoomAt({ x: view.room.width / 2, y: view.room.height / 2 }, zoom / editor.zoom)
}

function panBy(dx: number, dy: number) {
  view.x += dx
  view.y += dy
  view.fit = false
}

function wheelFactor(deltaY: number) {
  return Math.exp(-Math.max(-120, Math.min(deltaY, 120)) * 0.0015)
}

function handleViewportWheel(event: WheelEvent) {
  event.preventDefault()
  const rect = viewportEl.value?.getBoundingClientRect()
  if (!rect) return
  zoomAt({ x: event.clientX - rect.left, y: event.clientY - rect.top }, wheelFactor(event.deltaY))
}

let backgroundPan: { x: number; y: number } | null = null
function handleViewportDown(event: PointerEvent) {
  if (event.target !== event.currentTarget) return
  if (event.button !== 1 && event.button !== 0) return
  event.preventDefault()
  backgroundPan = { x: event.clientX, y: event.clientY }
  ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
  if (event.button === 0) editor.selectedId = null
}
function handleViewportMove(event: PointerEvent) {
  if (!backgroundPan) return
  panBy(event.clientX - backgroundPan.x, event.clientY - backgroundPan.y)
  backgroundPan = { x: event.clientX, y: event.clientY }
}
function handleViewportUp() {
  backgroundPan = null
}

let observer: ResizeObserver | null = null

// --- Panels: resize, collapse, hide all (Tab) ---

const resizing = ref<'left' | 'right' | null>(null)
let resizeStart = { x: 0, width: 0 }

function startResize(side: 'left' | 'right', event: PointerEvent) {
  resizing.value = side
  resizeStart = { x: event.clientX, width: editor[side].width }
  ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
}
function moveResize(event: PointerEvent) {
  const side = resizing.value
  if (!side) return
  const delta = (event.clientX - resizeStart.x) * (side === 'left' ? 1 : -1)
  editor[side].width = Math.round(Math.min(Math.max(resizeStart.width + delta, 200), 560))
}
function endResize() {
  if (!resizing.value) return
  resizing.value = null
  rememberUi()
}
function togglePanel(side: 'left' | 'right') {
  editor[side].open = !editor[side].open
  rememberUi()
}

const shellStyle = computed(() => {
  const column = (side: 'left' | 'right') =>
    editor.panelsHidden || editor.preview
      ? '0px'
      : editor[side].open
        ? `${editor[side].width}px`
        : '30px'
  return { '--left': column('left'), '--right': column('right') }
})

// --- Library and files ---

function addFromLibrary(asset: LibraryAsset) {
  const rect = frameApi()?.sceneRect()
  if (!rect) {
    notify('La escena de la zona no está en pantalla.', 'error')
    return
  }
  const x = (editor.viewport.width / 2 - rect.left) / rect.width
  const y = (editor.viewport.height / 2 - rect.top) / rect.height
  addAsset(asset, { x, y, size: Math.min(90 / rect.width, 0.2) })
}

// --- Layers: drag and drop (the ▲ ▼ buttons stay as the keyboard alternative) ---

/**
 * The element being dragged by its handle, and where it would land: a layer
 * and an index in that layer's list as shown (0 = top, nearest the viewer).
 */
const drag = reactive<{
  armed: string | null
  id: string | null
  layer: DecorItem['layer'] | null
  index: number
}>({ armed: null, id: null, layer: null, index: 0 })

function armDrag(id: string) {
  drag.armed = id
}

function startDrag(event: DragEvent, entry: DecorItem) {
  if (drag.armed !== entry.id || entry.locked) {
    event.preventDefault()
    return
  }
  drag.id = entry.id
  drag.layer = entry.layer
  event.dataTransfer?.setData('text/plain', entry.id)
  if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move'
}

/** Over a row: before it in its upper half, after it in its lower half. */
function overRow(event: DragEvent, layer: DecorItem['layer'], index: number) {
  if (!drag.id) return
  event.preventDefault()
  if (event.dataTransfer) event.dataTransfer.dropEffect = 'move'
  const row = event.currentTarget as HTMLElement
  const box = row.getBoundingClientRect()
  drag.layer = layer
  drag.index = event.clientY > box.top + box.height / 2 ? index + 1 : index
}

/** Over an empty layer group (or its heading): at its top. */
function overGroup(event: DragEvent, layer: DecorItem['layer'], count: number) {
  if (!drag.id) return
  event.preventDefault()
  if (event.target !== event.currentTarget) return
  drag.layer = layer
  drag.index = count === 0 ? 0 : drag.index
}

function dropLayer(event: DragEvent) {
  event.preventDefault()
  const id = drag.id
  const layer = drag.layer
  if (id && layer) {
    // The index as shown counts the element itself when it moves within its group.
    const group = layers.value.find((entry) => entry.layer === layer)?.items ?? []
    const from = group.findIndex((entry) => entry.id === id)
    const index = from >= 0 && from < drag.index ? drag.index - 1 : drag.index
    moveLayer(id, layer, index)
  }
  endDrag()
}

function endDrag() {
  drag.armed = null
  drag.id = null
  drag.layer = null
  drag.index = 0
}

/** Where the drop line is drawn: above this row, or below the last one. */
function dropMark(layer: DecorItem['layer'], index: number, count: number) {
  if (!drag.id || drag.layer !== layer) return ''
  if (drag.index === index) return 'is-drop-before'
  if (index === count - 1 && drag.index === count) return 'is-drop-after'
  return ''
}

/** The empty state's action: brings the collection's library into view, its first image focused. */
async function showLibrary() {
  if (!editor.left.open) togglePanel('left')
  await nextTick()
  const section = library.value
  if (!section) return
  section.scrollIntoView({ block: 'start', behavior: 'smooth' })
  const first = section.querySelector<HTMLButtonElement>('.library__item')
  if (first) first.focus({ preventScroll: true })
  else if (!editor.assetsError) {
    notify(
      `La biblioteca de ${editor.collection} está vacía: añade imágenes a su carpeta parallax/.`,
      'error',
    )
  }
}

function chooseImport() {
  fileInput.value?.click()
}

function handleImport(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (file) void importFile(file)
  input.value = ''
}

function confirmReset() {
  if (window.confirm('¿Descartar los cambios y volver a la composición guardada en el proyecto?')) {
    resetToSaved()
  }
}

function confirmClear() {
  const label = BREAKPOINT_LABELS[breakpoint()]
  if (
    window.confirm(
      `¿Quitar los ${String(items.value.length)} elementos de ${label}? Los demás dispositivos no cambian (Ctrl+Z lo deshace).`,
    )
  ) {
    clearBreakpoint()
  }
}

function startTool(tool: Tool) {
  frameApi()?.startTool(tool)
}

function setGizmo(mode: 'translate' | 'rotate' | 'scale') {
  editor.gizmo = mode
  frameApi()?.setGizmo(mode)
}

function reloadViewport() {
  connectFrame(null)
  iframeSrc.value = `${frameUrl()}&t=${Date.now()}`
}

function close() {
  writeDrafts()
  const hash = editor.zone === 'carousel' ? '' : `#ritual/${editor.collection}`
  location.assign(`${location.pathname}${hash}`)
}

// --- Keyboard: the same shortcuts with the focus here or in the viewport ---

const NON_TEXT = new Set(['checkbox', 'radio', 'range', 'button', 'file', 'color'])

function isTyping(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false
  if (target.isContentEditable || ['TEXTAREA', 'SELECT'].includes(target.tagName)) return true
  return target instanceof HTMLInputElement && !NON_TEXT.has(target.type)
}

/** Returns true when the key was used. `target` is null for keys from the viewport. */
function handleKey(input: KeyInput, target: EventTarget | null): boolean {
  const frame = frameApi()
  if (editor.preview) {
    if (input.key !== 'Escape') return false
    editor.preview = false
    return true
  }
  const typing = isTyping(target)
  if (input.key === 'Escape') {
    if (typing) {
      ;(target as HTMLElement).blur()
      return true
    }
    if (!frame?.cancel()) editor.selectedId = null
    return true
  }
  if (typing) return false
  const key = input.key.toLowerCase()
  const control = input.ctrlKey || input.metaKey
  if (control && !input.altKey) {
    if (key === 'z' && input.shiftKey) redo()
    else if (key === 'z') undo()
    else if (key === 'y') redo()
    else if (key === 'd' && !input.shiftKey) duplicate()
    else if (key === 's') void saveToProject()
    else if (key === '0') fit()
    else return false
    return true
  }
  if (input.altKey) return false
  // Tab hides every panel, unless it is moving the focus through the panels' controls.
  if (input.key === 'Tab' && !input.shiftKey) {
    const inPanel = target instanceof HTMLElement && target.closest('.panel')
    if (inPanel) return false
    editor.panelsHidden = !editor.panelsHidden
    return true
  }
  if (input.shiftKey) return false
  if (editor.tool === 'rotate' && productSelected.value && ['x', 'y', 'z'].includes(key)) {
    frame?.setAxis(key as 'x' | 'y' | 'z')
    return true
  }
  if (key === 'g') startTool('move')
  else if (key === 's') startTool('scale')
  else if (key === 'r') startTool('rotate')
  else if (key === 'f') fit()
  else if (input.key === 'Delete') remove()
  else if (input.key === 'Enter' && editor.tool) frame?.confirm()
  else return false
  return true
}

function handleKeydown(event: KeyboardEvent) {
  if (handleKey(event, event.target)) {
    event.preventDefault()
    event.stopPropagation()
  }
}

// --- The scene's side of the conversation ---

const hostApi: HostApi = {
  ready(api) {
    connectFrame(api)
    travel()
  },
  items: () => currentItems(),
  target: () => ({ collection: editor.collection, zone: editor.zone }),
  selected: () => editor.selectedId,
  select(id) {
    editor.selectedId = id
  },
  setTool(tool) {
    editor.tool = tool
  },
  begin: () => beginGesture(),
  commit: (token) => {
    commitGesture(token)
  },
  cancel: (token) => {
    cancelGesture(token)
  },
  setLive,
  productTransform: () => ({ ...currentStaging().product }),
  setProductLive,
  key: (input) => handleKey(input, null),
  wheel({ x, y, deltaY }) {
    zoomAt({ x: view.x + x * editor.zoom, y: view.y + y * editor.zoom }, wheelFactor(deltaY))
  },
  pan(dx, dy) {
    panBy(dx * editor.zoom, dy * editor.zoom)
  },
  notify(message, kind) {
    notify(message, kind)
  },
}
window.__sceneEditorHost = hostApi

let pollTimer = 0
function poll() {
  const state = frameApi()?.state()
  if (!state) return
  Object.assign(editor.frame, state)
}

watch(
  () => [editor.viewport.width, editor.viewport.height] as const,
  () => {
    if (view.fit) fit()
  },
)
watch(
  () => [editor.panelsHidden, editor.preview, editor.left.open, editor.right.open] as const,
  () => {
    rememberUi()
  },
)
watch(
  () => editor.frozen,
  () => {
    rememberUi()
  },
)

onMounted(() => {
  document.title = 'Scene Editor · Rituals'
  window.addEventListener('keydown', handleKeydown)
  window.addEventListener('beforeunload', writeDrafts)
  pollTimer = window.setInterval(poll, 250)
  const element = viewportEl.value
  if (element) {
    observer = new ResizeObserver(() => {
      view.room = { width: element.clientWidth, height: element.clientHeight }
      if (view.fit) fit()
    })
    observer.observe(element)
  }
})

onBeforeUnmount(() => {
  window.clearInterval(pollTimer)
  observer?.disconnect()
  window.removeEventListener('keydown', handleKeydown)
  window.removeEventListener('beforeunload', writeDrafts)
  connectFrame(null)
  delete window.__sceneEditorHost
})

const fileName = (src: string) =>
  src
    .split('/')
    .pop()
    ?.replace(/\.webp$/, '') ?? src
const percent = (value: number) => `${Math.round(value * 100)} %`
</script>

<template>
  <div
    class="scene-editor"
    :class="{ 'is-preview': editor.preview, 'is-resizing': resizing }"
    :style="shellStyle"
    data-editor="root"
    @pointermove="moveResize"
    @pointerup="endResize"
  >
    <header v-show="!editor.preview" class="bar">
      <strong class="bar__title">Scene Editor</strong>

      <div class="bar__group">
        <select
          aria-label="Colección"
          :value="editor.collection"
          data-editor="collection"
          @change="selectCollection(($event.target as HTMLSelectElement).value)"
        >
          <option v-for="scene in scenes" :key="scene.collection" :value="scene.collection">
            {{ scene.collection }}
          </option>
        </select>
        <select
          aria-label="Zona"
          :value="editor.zone"
          data-editor="zone"
          @change="selectZone(($event.target as HTMLSelectElement).value as CompositionZone)"
        >
          <option v-for="zone in zones" :key="zone" :value="zone">{{ ZONE_LABELS[zone] }}</option>
        </select>
      </div>

      <div class="bar__group">
        <select
          aria-label="Tamaño del viewport"
          :value="editor.viewport.id"
          data-editor="viewport-size"
          @change="setViewport(($event.target as HTMLSelectElement).value)"
        >
          <option v-for="entry in VIEWPORTS" :key="entry.id" :value="entry.id">
            {{ entry.label }}
          </option>
        </select>
        <span class="bar__tag" data-editor="breakpoint">{{ BREAKPOINT_LABELS[breakpoint()] }}</span>
      </div>

      <div class="bar__group" role="group" aria-label="Herramientas">
        <button
          type="button"
          title="Mover (G)"
          :aria-pressed="editor.tool === 'move'"
          :disabled="!item && !productSelected"
          @click="startTool('move')"
        >
          ✥ G
        </button>
        <button
          type="button"
          title="Rotar (R; con el producto, X / Y / Z cambian el eje)"
          :aria-pressed="editor.tool === 'rotate'"
          :disabled="!item && !productSelected"
          @click="startTool('rotate')"
        >
          ⟳ R
        </button>
        <button
          type="button"
          title="Escalar (S)"
          :aria-pressed="editor.tool === 'scale'"
          :disabled="!item && !productSelected"
          @click="startTool('scale')"
        >
          ⤡ S
        </button>
        <button
          type="button"
          title="Deshacer (Ctrl+Z)"
          :disabled="!history.past"
          data-editor="undo"
          @click="undo()"
        >
          ↶
        </button>
        <button
          type="button"
          title="Rehacer (Ctrl+Shift+Z)"
          :disabled="!history.future"
          data-editor="redo"
          @click="redo()"
        >
          ↷
        </button>
      </div>

      <div class="bar__group" role="group" aria-label="Vista">
        <button
          type="button"
          title="Ajustar al espacio disponible (F)"
          data-editor="fit"
          @click="fit()"
        >
          Ajustar
        </button>
        <button type="button" title="Alejar" @click="setZoom(editor.zoom / 1.25)">−</button>
        <button
          type="button"
          class="bar__zoom"
          title="Tamaño real (100 %)"
          data-editor="zoom"
          @click="setZoom(1)"
        >
          {{ percent(editor.zoom) }}
        </button>
        <button type="button" title="Acercar" @click="setZoom(editor.zoom * 1.25)">+</button>
        <button
          type="button"
          :aria-pressed="editor.frozen"
          data-editor="freeze"
          title="Congela el parallax y la animación ambiental mientras colocas"
          @click="editor.frozen = !editor.frozen"
        >
          {{ editor.frozen ? 'Congelado' : 'En movimiento' }}
        </button>
        <button
          type="button"
          :aria-pressed="editor.panelsHidden"
          title="Ocultar o mostrar los paneles (Tab)"
          data-editor="toggle-panels"
          @click="editor.panelsHidden = !editor.panelsHidden"
        >
          Paneles
        </button>
        <button type="button" data-editor="preview" @click="editor.preview = true">
          Vista previa
        </button>
        <button type="button" title="Recargar la escena" @click="reloadViewport()">⟲</button>
      </div>

      <div class="bar__group bar__group--end" role="group" aria-label="Archivo">
        <button
          type="button"
          class="is-primary"
          data-editor="save"
          :disabled="!dirty"
          title="Escribe src/data/scenes/<colección>/<zona>.json (Ctrl+S)"
          @click="saveToProject()"
        >
          Guardar
        </button>
        <button type="button" data-editor="export" @click="exportCurrent()">Exportar</button>
        <button type="button" data-editor="import" @click="chooseImport">Importar</button>
        <button type="button" data-editor="reset" :disabled="!dirty" @click="confirmReset">
          Restablecer
        </button>
        <button type="button" title="Cerrar el editor" data-editor="close" @click="close()">
          ✕
        </button>
        <input
          ref="fileInput"
          type="file"
          accept="application/json,.json"
          hidden
          data-editor="import-file"
          @change="handleImport"
        />
      </div>
    </header>

    <!-- Left: hierarchy and library -->
    <aside
      v-show="!editor.panelsHidden && !editor.preview"
      class="panel panel--left"
      :class="{ 'is-collapsed': !editor.left.open }"
      data-editor="panel-left"
    >
      <button
        type="button"
        class="panel__toggle"
        :title="editor.left.open ? 'Plegar el panel' : 'Desplegar el panel'"
        :aria-expanded="editor.left.open"
        data-editor="collapse-left"
        @click="togglePanel('left')"
      >
        {{ editor.left.open ? '‹' : '›' }}
      </button>
      <div v-if="editor.left.open" class="panel__body">
        <section class="panel__section">
          <h2>Jerarquía · {{ BREAKPOINT_LABELS[breakpoint()] }}</h2>
          <ul class="tree">
            <li
              class="tree__row tree__row--product"
              :class="{ 'is-selected': productSelected }"
              data-editor-item="@product"
              @click="editor.selectedId = PRODUCT_ID"
            >
              <span class="icon" aria-hidden="true">◆</span>
              <span class="tree__name">Producto 3D</span>
              <small v-if="productEdited" class="tree__depth" title="Transformado en esta zona"
                >●</small
              >
            </li>
            <li
              v-if="can.background || can.backdrop"
              class="tree__row tree__row--product"
              :class="{ 'is-selected': backgroundSelected }"
              data-editor-item="@background"
              @click="editor.selectedId = BACKGROUND_ID"
            >
              <span class="icon" aria-hidden="true">▣</span>
              <span class="tree__name">Fondo</span>
              <small class="tree__depth" :title="can.backdrop ? 'Con fotografía' : 'Fondo negro'">{{
                can.backdrop ? 'foto' : 'negro'
              }}</small>
            </li>
          </ul>
          <template v-if="can.decor">
            <p v-if="inherits" class="panel__note" data-editor="device-note">
              Muestra la composición de {{ BREAKPOINT_LABELS[inherits] }} hasta que edites. Al
              editar crea la suya propia: los cambios nunca pasan de un dispositivo a otro.
            </p>
            <p v-else class="panel__note" data-editor="device-note">
              Composición propia de {{ BREAKPOINT_LABELS[breakpoint()] }}: independiente de los
              demás dispositivos.
            </p>
            <p class="row row--buttons device-actions">
              <button
                v-for="source in otherBreakpoints"
                :key="source"
                type="button"
                :data-editor="`copy-items-${source}`"
                :title="`Sustituye los elementos de ${BREAKPOINT_LABELS[breakpoint()]} por una copia de los de ${BREAKPOINT_LABELS[source]}`"
                @click="copyBreakpointFrom(source)"
              >
                Copiar elementos de {{ BREAKPOINT_LABELS[source] }}
              </button>
              <button
                type="button"
                :disabled="!items.length"
                class="is-danger"
                data-editor="clear-breakpoint"
                :title="`Deja ${BREAKPOINT_LABELS[breakpoint()]} sin elementos (los demás dispositivos no cambian; Ctrl+Z lo deshace)`"
                @click="confirmClear()"
              >
                Vaciar
              </button>
            </p>
            <div v-if="!items.length" class="empty" data-editor="empty-layers">
              <p class="panel__note">Esta escena todavía no tiene elementos decorativos.</p>
              <button type="button" class="empty__add" data-editor="add-first" @click="showLibrary">
                Añadir elemento
              </button>
            </div>
            <div
              v-for="group in layers"
              v-else
              :key="group.layer"
              class="tree"
              :data-editor-layer="group.layer"
              @dragover="overGroup($event, group.layer, group.items.length)"
              @drop="dropLayer"
            >
              <h3>{{ group.label }} · {{ group.items.length }}</h3>
              <p
                v-if="!group.items.length"
                class="tree__dropzone"
                :class="{ 'is-active': drag.id && drag.layer === group.layer }"
              >
                {{ drag.id ? 'Suelta aquí' : 'Arrastra aquí desde ⠿' }}
              </p>
              <ul>
                <li
                  v-for="(entry, index) in group.items"
                  :key="entry.id"
                  class="tree__row"
                  :class="[
                    {
                      'is-selected': entry.id === editor.selectedId,
                      'is-hidden': !entry.visible,
                      'is-dragging': entry.id === drag.id,
                    },
                    dropMark(group.layer, index, group.items.length),
                  ]"
                  :data-editor-item="entry.id"
                  :draggable="drag.armed === entry.id"
                  @click="editor.selectedId = entry.id"
                  @dragstart="startDrag($event, entry)"
                  @dragover.stop="overRow($event, group.layer, index)"
                  @drop.stop="dropLayer"
                  @dragend="endDrag"
                >
                  <span
                    class="tree__handle"
                    :class="{ 'is-locked': entry.locked }"
                    :title="entry.locked ? 'Bloqueado' : 'Arrastra para cambiar el orden de capas'"
                    aria-hidden="true"
                    data-editor="drag-handle"
                    @pointerdown="armDrag(entry.id)"
                    @pointerup="drag.id || (drag.armed = null)"
                    >⠿</span
                  >
                  <button
                    type="button"
                    class="icon"
                    :title="entry.visible ? 'Ocultar' : 'Mostrar'"
                    :aria-label="`${entry.visible ? 'Ocultar' : 'Mostrar'} ${entry.name}`"
                    @click.stop="update(entry.id, { visible: !entry.visible })"
                  >
                    {{ entry.visible ? '◉' : '○' }}
                  </button>
                  <button
                    type="button"
                    class="icon"
                    :title="entry.locked ? 'Desbloquear' : 'Bloquear'"
                    :aria-label="`${entry.locked ? 'Desbloquear' : 'Bloquear'} ${entry.name}`"
                    @click.stop="update(entry.id, { locked: !entry.locked })"
                  >
                    {{ entry.locked ? '■' : '□' }}
                  </button>
                  <input
                    v-if="renaming === entry.id"
                    class="tree__rename"
                    :value="entry.name"
                    aria-label="Nombre"
                    @click.stop
                    @keydown.enter="($event.target as HTMLInputElement).blur()"
                    @blur="
                      (update(entry.id, {
                        name: ($event.target as HTMLInputElement).value.trim() || entry.name,
                      }),
                      (renaming = null))
                    "
                  />
                  <span v-else class="tree__name" @dblclick.stop="renaming = entry.id">
                    {{ entry.name }}
                  </span>
                  <small class="tree__depth" title="Profundidad Z">
                    <span
                      v-if="warned.has(entry.id)"
                      class="tree__advice"
                      title="Tiene avisos de composición"
                      >!</span
                    >{{ entry.depth }}
                  </small>
                  <button
                    type="button"
                    class="icon"
                    title="Subir en el orden (hacia el primer plano)"
                    :aria-label="`Subir ${entry.name} en el orden de capas`"
                    :disabled="index === 0"
                    @click.stop="reorder(entry.id, 1)"
                  >
                    ▲
                  </button>
                  <button
                    type="button"
                    class="icon"
                    title="Bajar en el orden (hacia el fondo)"
                    :aria-label="`Bajar ${entry.name} en el orden de capas`"
                    :disabled="index === group.items.length - 1"
                    @click.stop="reorder(entry.id, -1)"
                  >
                    ▼
                  </button>
                </li>
              </ul>
            </div>
          </template>
          <p v-else class="panel__note">
            {{
              editor.zone === 'carousel'
                ? 'El carrusel no tiene capas decorativas: se ajustan el producto, el fondo y la sombra.'
                : can.background
                  ? 'Fondo negro: elige una fotografía en «Fondo» para añadir decoración con parallax.'
                  : 'Esta zona no tiene fotografía: solo se edita el producto.'
            }}
          </p>
        </section>

        <section v-if="can.decor" ref="library" class="panel__section">
          <h2>Biblioteca</h2>
          <p v-if="editor.assetsError" class="panel__note is-error">{{ editor.assetsError }}</p>
          <div class="library">
            <button
              v-for="asset in editor.assets"
              :key="asset.src"
              type="button"
              class="library__item"
              :title="`Añadir ${fileName(asset.src)} (${asset.width} × ${asset.height})`"
              :data-editor-asset="fileName(asset.src)"
              @click="addFromLibrary(asset)"
            >
              <img :src="asset.src" alt="" loading="lazy" />
              <span>{{ fileName(asset.src) }}</span>
            </button>
          </div>
        </section>
      </div>
    </aside>
    <div
      v-show="!editor.panelsHidden && !editor.preview && editor.left.open"
      class="resizer resizer--left"
      title="Arrastra para cambiar el ancho"
      data-editor="resize-left"
      @pointerdown="startResize('left', $event)"
    />

    <!-- The viewport: the site at its logical size, scaled -->
    <main
      ref="viewport"
      class="viewport"
      data-editor="viewport-area"
      @wheel="handleViewportWheel"
      @pointerdown="handleViewportDown"
      @pointermove="handleViewportMove"
      @pointerup="handleViewportUp"
    >
      <div class="viewport__frame" :style="frameStyle">
        <iframe
          :key="iframeSrc"
          class="viewport__iframe"
          :src="iframeSrc"
          :width="editor.viewport.width"
          :height="editor.viewport.height"
          title="Escena"
          data-editor="frame"
        />
      </div>
      <p class="viewport__label">
        {{ editor.viewport.width }} × {{ editor.viewport.height }} · {{ percent(editor.zoom) }}
      </p>
      <button
        v-if="editor.preview"
        type="button"
        class="exit-preview"
        data-editor="exit-preview"
        @click="editor.preview = false"
      >
        Volver al editor (Esc)
      </button>
    </main>

    <div
      v-show="!editor.panelsHidden && !editor.preview && editor.right.open"
      class="resizer resizer--right"
      title="Arrastra para cambiar el ancho"
      data-editor="resize-right"
      @pointerdown="startResize('right', $event)"
    />
    <!-- Right: properties -->
    <aside
      v-show="!editor.panelsHidden && !editor.preview"
      class="panel panel--right"
      :class="{ 'is-collapsed': !editor.right.open }"
      data-editor="panel-right"
    >
      <button
        type="button"
        class="panel__toggle"
        :title="editor.right.open ? 'Plegar el panel' : 'Desplegar el panel'"
        :aria-expanded="editor.right.open"
        data-editor="collapse-right"
        @click="togglePanel('right')"
      >
        {{ editor.right.open ? '›' : '‹' }}
      </button>
      <div v-if="editor.right.open" class="panel__body">
        <ProductProperties v-if="productSelected" @gizmo="setGizmo" />
        <BackgroundProperties v-else-if="backgroundSelected" />
        <DecorProperties v-else-if="item" :item="item" :notes="itemWarnings" />
        <section v-else class="panel__section">
          <h2>Propiedades</h2>
          <p class="panel__note">
            Haz clic en un elemento de la escena o de la jerarquía, o en el producto. Arrastra para
            moverlo; G, R y S mueven, rotan y escalan con el teclado (Mayúsculas: un eje o pasos de
            15°). Con el producto, el gizmo 3D cambia también la profundidad y la rotación en cada
            eje.
          </p>
          <p class="panel__note">
            Rueda: zoom · botón central o Espacio + arrastrar: desplazar · F: ajustar · Tab:
            paneles.
          </p>
          <p v-if="can.decor" class="panel__note">
            {{ items.length }} elementos ·
            {{ percent(items.filter((i) => i.drift).length / Math.max(items.length, 1)) }}
            con animación ambiental.
          </p>
        </section>
      </div>
    </aside>

    <footer v-show="!editor.preview" class="status">
      <span
        class="status__dot"
        :class="{ 'is-dirty': dirty }"
        :title="dirty ? 'Cambios sin guardar en el proyecto' : 'Igual que el proyecto'"
      />
      <span data-editor="dirty">
        {{
          dirty
            ? 'Cambios sin guardar en el proyecto · borrador guardado en este navegador'
            : 'Sin cambios respecto al proyecto'
        }}
      </span>
      <span
        v-if="warnings.length"
        class="status__advice"
        data-editor="advice"
        :title="warnings.map((w) => `${w.name}: ${w.message}`).join(' · ')"
      >
        {{ warnings.length }} {{ warnings.length === 1 ? 'aviso' : 'avisos' }} de composición (no
        bloquean)
      </span>
      <span v-if="otherDirty.length" class="status__warn">
        Otras zonas con cambios: {{ otherDirty.join(', ') }}
      </span>
      <span
        v-if="editor.frame.connected && !onScreen"
        class="status__warn"
        data-editor="off-target"
      >
        La zona editada no está en pantalla.
        <button type="button" class="link" @click="travel()">Ir a la zona</button>
      </span>
      <span
        v-if="editor.status"
        class="status__message"
        :class="`is-${editor.statusKind}`"
        data-editor="status"
        role="status"
      >
        {{ editor.status }}
      </span>
      <ul v-if="editor.errors.length" class="status__errors">
        <li v-for="error in editor.errors.slice(0, 6)" :key="error">{{ error }}</li>
      </ul>
    </footer>
  </div>
</template>

<style>
/* The editor's page: global on purpose (a dev-only page, nothing else on it). */
html.scene-editor-page,
html.scene-editor-page body {
  overflow: hidden;
  background: #1b1b1b;
}

.scene-editor {
  --panel: #2a2a2a;
  --panel-2: #232323;
  --line: #161616;
  --text: #dcdcdc;
  --muted: #9a9a9a;
  --accent: #ff9f1c;

  position: fixed;
  inset: 0;
  display: grid;
  grid-template:
    'bar bar bar bar bar' 40px
    'left lres view rres right' minmax(0, 1fr)
    'status status status status status' auto
    / var(--left) auto minmax(0, 1fr) auto var(--right);
  font:
    12px/1.35 system-ui,
    -apple-system,
    'Segoe UI',
    sans-serif;
  color: var(--text);
  background: #1b1b1b;
}

.scene-editor.is-preview {
  grid-template:
    'view' minmax(0, 1fr)
    / minmax(0, 1fr);
}

.scene-editor.is-resizing,
.scene-editor.is-resizing * {
  cursor: col-resize !important;
  user-select: none;
}

/* While a panel is resized the iframe must not swallow the pointer. */
.scene-editor.is-resizing .viewport__iframe {
  pointer-events: none;
}

.scene-editor button,
.scene-editor select,
.scene-editor input:not([type='checkbox'], [type='range']) {
  font: inherit;
  color: var(--text);
}

.scene-editor button,
.scene-editor select {
  padding: 3px 8px;
  border: 1px solid var(--line);
  border-radius: 3px;
  background: #3a3a3a;
  cursor: pointer;
}

.scene-editor button:hover:not(:disabled) {
  background: #474747;
}

.scene-editor button:disabled {
  opacity: 0.4;
  cursor: default;
}

.scene-editor button[aria-pressed='true'] {
  background: #5a4220;
  border-color: var(--accent);
}

.scene-editor button.is-primary:not(:disabled) {
  background: var(--accent);
  border-color: var(--accent);
  color: #1d1d1d;
  font-weight: 600;
}

.scene-editor button.is-danger:not(:disabled) {
  background: #6b2626;
}

.scene-editor :focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 1px;
}

.scene-editor .link {
  padding: 0;
  border: 0;
  background: none;
  color: var(--accent);
  text-decoration: underline;
}

.scene-editor .bar {
  grid-area: bar;
  display: flex;
  gap: 10px;
  align-items: center;
  padding: 0 10px;
  overflow-x: auto;
  white-space: nowrap;
  border-bottom: 1px solid var(--line);
  background: var(--panel);
  scrollbar-width: thin;
}

.scene-editor .bar__title {
  color: var(--accent);
  letter-spacing: 0.02em;
}

.scene-editor .bar__group {
  display: flex;
  gap: 3px;
  align-items: center;
}

.scene-editor .bar__group--end {
  margin-left: auto;
}

.scene-editor .bar__tag {
  padding: 2px 6px;
  border-radius: 3px;
  background: #1f1f1f;
  color: var(--muted);
}

.scene-editor .bar__zoom {
  min-width: 56px;
  font-variant-numeric: tabular-nums;
}

.scene-editor .panel {
  position: relative;
  min-width: 0;
  min-height: 0;
  background: var(--panel);
  border-color: var(--line);
  border-style: solid;
  border-width: 0;
}

.scene-editor .panel--left {
  grid-area: left;
  border-right-width: 1px;
}

.scene-editor .panel--right {
  grid-area: right;
  border-left-width: 1px;
}

.scene-editor .panel__body {
  height: 100%;
  overflow: auto;
  overscroll-behavior: contain;
  scrollbar-width: thin;
}

.scene-editor .panel__toggle {
  position: absolute;
  top: 4px;
  z-index: 1;
  width: 22px;
  height: 22px;
  padding: 0;
  line-height: 1;
}

.scene-editor .panel--left .panel__toggle {
  right: 4px;
}

.scene-editor .panel--right .panel__toggle {
  left: 4px;
}

.scene-editor .panel--right .panel__section:first-child h2 {
  padding-left: 26px;
}

.scene-editor .panel.is-collapsed .panel__toggle {
  left: 3px;
  right: auto;
}

.scene-editor .resizer {
  width: 5px;
  cursor: col-resize;
  background: var(--line);
}

.scene-editor .resizer:hover {
  background: var(--accent);
}

.scene-editor .resizer--left {
  grid-area: lres;
}

.scene-editor .resizer--right {
  grid-area: rres;
}

.scene-editor .panel__section {
  padding: 8px 10px 12px;
  border-bottom: 1px solid var(--line);
}

.scene-editor h2 {
  margin: 0 0 6px;
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--muted);
}

.scene-editor h3 {
  margin: 12px 0 4px;
  padding-top: 8px;
  border-top: 1px solid #333;
  font-size: 11px;
  font-weight: 600;
  color: #bdbdbd;
}

.scene-editor .tree h3 {
  margin-top: 6px;
  padding-top: 4px;
  border: 0;
  color: var(--muted);
}

.scene-editor .panel__note {
  margin: 0 0 6px;
  color: var(--muted);
}

.scene-editor .empty {
  display: grid;
  justify-items: start;
  gap: 8px;
  margin: 10px 0 4px;
}

.scene-editor .empty .panel__note {
  margin: 0;
}

.scene-editor .empty__add {
  border-color: var(--accent);
}

.scene-editor .panel__note.is-error {
  color: #ff7b7b;
}

.scene-editor .tree,
.scene-editor .tree ul {
  margin: 0;
  padding: 0;
  list-style: none;
}

.scene-editor .tree__row {
  position: relative;
  display: grid;
  grid-template-columns: 16px 18px 18px 1fr auto 18px 18px;
  gap: 2px;
  align-items: center;
  padding: 1px 2px;
  border-radius: 3px;
  cursor: pointer;
}

.scene-editor .tree__row--product {
  grid-template-columns: 18px 1fr auto;
  margin-bottom: 6px;
  color: #9fd8f5;
}

.scene-editor .tree__handle {
  display: grid;
  place-items: center;
  height: 18px;
  color: #7d7d7d;
  font-size: 12px;
  line-height: 1;
  cursor: grab;
  user-select: none;
}

.scene-editor .tree__row:hover .tree__handle {
  color: #b5b5b5;
}

.scene-editor .tree__handle:hover {
  color: var(--text);
}

.scene-editor .tree__handle.is-locked {
  visibility: hidden;
}

.scene-editor .tree__row.is-dragging {
  opacity: 0.45;
}

/* Where the dragged layer will land: a line above (or below the last row). */
.scene-editor .tree__row.is-drop-before::before,
.scene-editor .tree__row.is-drop-after::after {
  content: '';
  position: absolute;
  left: 0;
  right: 0;
  height: 2px;
  border-radius: 1px;
  background: var(--accent);
  pointer-events: none;
}

.scene-editor .tree__row.is-drop-before::before {
  top: -1px;
}

.scene-editor .tree__row.is-drop-after::after {
  bottom: -1px;
}

.scene-editor .tree__dropzone {
  overflow: hidden;
  margin: 0 0 4px;
  padding: 4px;
  white-space: nowrap;
  text-overflow: ellipsis;
  border: 1px dashed #444;
  border-radius: 3px;
  color: var(--muted);
  text-align: center;
}

.scene-editor .tree__dropzone.is-active {
  border-color: var(--accent);
  color: var(--text);
}

.scene-editor .device-actions button {
  font-size: 11px;
}

.scene-editor .row__pair {
  display: flex;
  gap: 4px;
  align-items: center;
  min-width: 0;
}

.scene-editor .row__pair > input:not(.swatch) {
  flex: 1;
}

.scene-editor .swatch {
  width: 22px;
  height: 20px;
  padding: 0;
  border: 1px solid #444;
  background: none;
}

.scene-editor .tree__row:hover {
  background: #333;
}

.scene-editor .tree__row.is-selected {
  background: #5a4220;
}

.scene-editor .tree__row.is-selected .tree__depth {
  color: #e0cdb2;
}

.scene-editor .tree__row.is-hidden .tree__name {
  color: #6f6f6f;
  text-decoration: line-through;
}

.scene-editor .tree__name {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.scene-editor .tree__rename {
  min-width: 0;
  padding: 1px 3px;
  border: 1px solid var(--accent);
  background: #1f1f1f;
}

.scene-editor .tree__depth {
  color: var(--muted);
  font-variant-numeric: tabular-nums;
}

.scene-editor .icon {
  display: grid;
  place-items: center;
  padding: 0;
  width: 18px;
  height: 18px;
  border: 0;
  background: none;
  color: var(--muted);
  font-size: 10px;
}

.scene-editor .library {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(72px, 1fr));
  gap: 4px;
}

.scene-editor .library__item {
  display: grid;
  gap: 2px;
  padding: 4px;
  background: var(--panel-2);
}

.scene-editor .library__item img {
  width: 100%;
  height: 52px;
  object-fit: contain;
  background: repeating-conic-gradient(#2f2f2f 0% 25%, #262626 0% 50%) 0 0 / 10px 10px;
}

.scene-editor .library__item span {
  overflow: hidden;
  font-size: 10px;
  color: var(--muted);
  white-space: nowrap;
  text-overflow: ellipsis;
}

.scene-editor .props {
  display: grid;
  gap: 3px;
}

.scene-editor .row {
  display: grid;
  grid-template-columns: 92px 1fr;
  gap: 6px;
  align-items: center;
  margin: 0;
  color: #c8c8c8;
}

.scene-editor .row input:not([type='checkbox']),
.scene-editor .row select {
  min-width: 0;
  padding: 2px 4px;
  border: 1px solid var(--line);
  border-radius: 3px;
  background: #1f1f1f;
}

.scene-editor .row--buttons {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.scene-editor h3 label {
  display: flex;
  gap: 6px;
  align-items: center;
}

.scene-editor code {
  color: #bdbdbd;
}

.scene-editor .viewport {
  grid-area: view;
  position: relative;
  overflow: hidden;
  background:
    radial-gradient(circle at 1px 1px, #2c2c2c 1px, transparent 0) 0 0 / 16px 16px,
    #161616;
  touch-action: none;
}

.scene-editor .viewport__frame {
  position: absolute;
  top: 0;
  left: 0;
  transform-origin: 0 0;
  box-shadow:
    0 0 0 1px #000,
    0 10px 40px rgb(0 0 0 / 55%);
  background: #000;
}

.scene-editor .viewport__iframe {
  display: block;
  width: 100%;
  height: 100%;
  border: 0;
}

.scene-editor .viewport__label {
  position: absolute;
  left: 8px;
  bottom: 6px;
  margin: 0;
  color: var(--muted);
  font-variant-numeric: tabular-nums;
  pointer-events: none;
}

.scene-editor .status {
  grid-area: status;
  display: flex;
  flex-wrap: wrap;
  gap: 4px 14px;
  align-items: center;
  min-height: 26px;
  padding: 4px 10px;
  border-top: 1px solid var(--line);
  background: var(--panel);
  color: var(--muted);
}

.scene-editor .status__dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #5fb36b;
}

.scene-editor .status__dot.is-dirty {
  background: var(--accent);
}

.scene-editor .status__advice,
.scene-editor .tree__advice,
.scene-editor .advice {
  color: #9fc4ff;
}

.scene-editor .tree__advice {
  margin-right: 4px;
  font-weight: 700;
}

.scene-editor .advice {
  margin: 4px 0 2px;
  padding: 4px 6px;
  border-left: 2px solid #6f9de0;
  background: #26303d;
}

.scene-editor .status__warn {
  color: #ffcf7a;
}

.scene-editor .status__message.is-ok {
  color: #7fd18b;
}

.scene-editor .status__message.is-error {
  color: #ff7b7b;
}

.scene-editor .status__errors {
  flex-basis: 100%;
  margin: 0;
  padding-left: 18px;
  color: #ff9b9b;
}

.scene-editor .exit-preview {
  position: absolute;
  right: 12px;
  bottom: 12px;
  padding: 6px 12px;
  background: rgb(42 42 42 / 85%);
}
</style>
