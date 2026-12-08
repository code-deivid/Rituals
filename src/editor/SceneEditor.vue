<script setup lang="ts">
/**
 * DEVELOPMENT TOOL — Scene Editor for the parallax decor of the photographic
 * scenes. Only exists in `npm run dev` (see SceneEditorHost.vue and README).
 *
 * The page is the viewport: the real scene, with its real crop, light and
 * canvas, draws the working copy of the composition. The panels around it
 * edit the data; ViewportOverlay handles direct selection and transforms.
 */
import { computed, onBeforeUnmount, onMounted, ref, useTemplateRef, watch, watchEffect } from 'vue'
import { useExperienceNavigation } from '@/composables/useExperienceNavigation'
import { hasExperience } from '@/data/experiences'
import type { CompositionZone, DecorItem } from '@/experience/compositionSchema'
import { LIMITS } from '@/experience/compositionSchema'
import { breakpointOf, devScene } from '@/experience/sceneComposition'
import { ZONES } from '@/types/experience'
import type { RitualId } from '@/types/ritual'
import NumberField from './NumberField.vue'
import ViewportOverlay from './ViewportOverlay.vue'
import {
  BREAKPOINTS,
  BREAKPOINT_LABELS,
  ZONE_LABELS,
  addAsset,
  availableScenes,
  breakpoint,
  closeEditor,
  currentDocument,
  currentItems,
  defaultDrift,
  defaultShadow,
  duplicate,
  editor,
  exportCurrent,
  importFile,
  inheritBreakpoint,
  inheritance,
  isDirty,
  loadAssets,
  onFollowUi,
  openEditor,
  readUi,
  redo,
  rememberUi,
  remove,
  reorder,
  resetToSaved,
  round,
  saveToProject,
  selectedItem,
  undo,
  update,
  type LibraryAsset,
  type Tool,
} from './store'

const props = withDefaults(defineProps<{ preview?: boolean; follower?: boolean }>(), {
  preview: false,
  follower: false,
})
const emit = defineEmits<{ close: [] }>()

const navigation = useExperienceNavigation()
const overlay = useTemplateRef<InstanceType<typeof ViewportOverlay>>('overlay')
const fileInput = useTemplateRef<HTMLInputElement>('fileInput')

const scenes = computed(() => availableScenes())
const zones = computed(
  () => scenes.value.find((scene) => scene.collection === editor.collection)?.zones ?? [],
)
const item = computed(() => selectedItem())
const items = computed(() => currentItems())
const layers = computed(() =>
  (['front', 'back'] as const).map((layer) => ({
    layer,
    label: layer === 'front' ? 'Delante del producto' : 'Detrás del producto',
    items: items.value.filter((entry) => entry.layer === layer).sort((a, b) => b.order - a.order),
  })),
)
const inherits = computed(() => inheritance())
const dirty = computed(() => isDirty())
const history = computed(() => {
  const document = currentDocument()
  return { past: document?.past.length ?? 0, future: document?.future.length ?? 0 }
})
const zoneOnScreen = ref(true)
const renaming = ref<string | null>(null)

/** Depth bands of the brief, shown next to the Z slider. */
function plane(depth: number) {
  if (depth < 5) return 'pared'
  if (depth <= 15) return 'lejano'
  if (depth <= 40) return 'intermedio'
  if (depth <= 80) return 'cercano'
  return 'primer plano'
}

function set(patch: Partial<DecorItem>, key?: string) {
  if (item.value) update(item.value.id, patch, key)
}

// --- Collection, zone and the real experience behind the editor ---

let pendingZone: CompositionZone | null = null
let travelTimer = 0

/** Opens the collection's experience and travels to the zone being edited. */
function travel() {
  window.clearTimeout(travelTimer)
  const ritual = devScene?.ritual.value
  if (!ritual || ritual.collection !== editor.collection) {
    if (navigation.view.value === 'ritual' && navigation.phase.value === 'idle') {
      navigation.closeRitual()
    } else if (
      navigation.view.value === 'collections' &&
      navigation.phase.value === 'idle' &&
      hasExperience(editor.collection as RitualId)
    ) {
      navigation.openRitual(editor.collection as RitualId)
    }
    travelTimer = window.setTimeout(travel, 400)
    return
  }
  if (!ritual.ready()) {
    travelTimer = window.setTimeout(travel, 300)
    return
  }
  pendingZone = editor.zone
  ritual.goTo(ZONES.indexOf(editor.zone))
}

function selectCollection(collection: string) {
  editor.collection = collection
  editor.zone = zones.value[0] ?? 'properties'
  editor.selectedId = null
  rememberUi()
  void loadAssets()
  travel()
}

function selectZone(zone: CompositionZone) {
  editor.zone = zone
  editor.selectedId = null
  rememberUi()
  travel()
}

/** Follows the zone on screen when it is changed by scrolling. */
function syncZone() {
  const ritual = devScene?.ritual.value
  if (!ritual?.ready() || ritual.collection !== editor.collection) return
  const kind = ZONES[ritual.zone()]
  if (pendingZone) {
    if (kind === pendingZone) pendingZone = null
    zoneOnScreen.value = true
    return
  }
  zoneOnScreen.value = kind === editor.zone
  if (kind && kind !== editor.zone && zones.value.includes(kind)) {
    editor.zone = kind
    editor.selectedId = null
    rememberUi()
  }
}

// --- Library and files ---

/** A new instance in the middle of the free area between the panels. */
function addFromLibrary(asset: LibraryAsset) {
  const frame = document
    .querySelector(`.ritual-backdrop[data-zone="${editor.zone}"] .parallax`)
    ?.getBoundingClientRect()
  if (!frame) return
  const left = editor.preview ? 0 : 280
  const right = editor.preview ? innerWidth : innerWidth - 320
  const x = ((left + right) / 2 - frame.left) / frame.width
  const y = (innerHeight / 2 - frame.top) / frame.height
  addAsset(asset, { x, y, size: Math.min(90 / frame.width, 0.2) })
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

const DEVICES = { desktop: [1440, 900], tablet: [768, 1024], mobile: [390, 844] } as const

/** The same page in a window of that size, following this editor live. */
function openDevice(kind: keyof typeof DEVICES) {
  const [width, height] = DEVICES[kind]
  const url = `${location.pathname}?editor=1&preview=1${location.hash}`
  window.open(url, `scene-preview-${kind}`, `popup,width=${width},height=${height}`)
}

function startTool(tool: Tool) {
  overlay.value?.startModal(tool)
}

// --- Keyboard (only while the editor is open; never while typing) ---

const NON_TEXT = new Set(['checkbox', 'radio', 'range', 'button', 'file', 'color'])

function isTyping(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false
  if (target.isContentEditable || ['TEXTAREA', 'SELECT'].includes(target.tagName)) return true
  // Checkboxes, sliders and buttons do not take text: the shortcuts work on them.
  return target instanceof HTMLInputElement && !NON_TEXT.has(target.type)
}

function handleKeydown(event: KeyboardEvent) {
  const consume = () => {
    event.preventDefault()
    event.stopImmediatePropagation()
  }
  if (editor.preview) {
    if (event.key === 'Escape' && !editor.follower) {
      editor.preview = false
      consume()
    }
    return
  }
  const typing = isTyping(event.target)
  // Escape never leaves the ritual while editing.
  if (event.key === 'Escape') {
    consume()
    if (typing) (event.target as HTMLElement).blur()
    else if (!overlay.value?.cancel()) editor.selectedId = null
    return
  }
  if (typing) return
  const key = event.key.toLowerCase()
  const control = event.ctrlKey || event.metaKey
  if (control && !event.altKey) {
    if (key === 'z' && event.shiftKey) redo()
    else if (key === 'z') undo()
    else if (key === 'y') redo()
    else if (key === 'd' && !event.shiftKey) duplicate()
    else return
    consume()
    return
  }
  if (event.altKey || event.shiftKey) return
  if (key === 'g') startTool('move')
  else if (key === 's') startTool('scale')
  else if (key === 'r') startTool('rotate')
  else if (event.key === 'Delete') remove()
  else if (event.key === 'Enter' && editor.tool) overlay.value?.confirm()
  else return
  consume()
}

function handleResize() {
  editor.viewportBreakpoint = breakpointOf({ width: innerWidth, height: innerHeight })
}

watchEffect(() => {
  document.documentElement.classList.toggle(
    'scene-editor-frozen',
    editor.open && editor.frozen && !editor.preview,
  )
  document.documentElement.classList.toggle('scene-editor-open', editor.open && !editor.preview)
})

watch(
  () => editor.collection,
  () => {
    editor.selectedId = null
  },
)

let syncTimer = 0
onMounted(() => {
  openEditor({ preview: props.preview, follower: props.follower })
  if (editor.follower) {
    editor.frozen = false
    onFollowUi(() => {
      const ui = readUi()
      if (!ui) return
      editor.collection = ui.collection
      editor.zone = ui.zone
      travel()
    })
  }
  window.addEventListener('keydown', handleKeydown, { capture: true })
  window.addEventListener('resize', handleResize)
  syncTimer = window.setInterval(syncZone, 250)
  travel()
})

onBeforeUnmount(() => {
  window.clearTimeout(travelTimer)
  window.clearInterval(syncTimer)
  window.removeEventListener('keydown', handleKeydown, { capture: true })
  window.removeEventListener('resize', handleResize)
  closeEditor()
  document.documentElement.classList.remove('scene-editor-frozen', 'scene-editor-open')
})

const fileName = (src: string) =>
  src
    .split('/')
    .pop()
    ?.replace(/\.webp$/, '') ?? src
const percent = (value: number) => `${Math.round(value * 100)} %`
</script>

<template>
  <div class="scene-editor" :class="{ 'is-preview': editor.preview }" data-editor="root">
    <ViewportOverlay v-if="!editor.preview" ref="overlay" />

    <template v-if="!editor.preview">
      <header class="bar" @wheel.stop @pointerdown.stop>
        <strong class="bar__title">Scene Editor</strong>

        <label class="bar__group">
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
        </label>
        <label class="bar__group">
          <select
            aria-label="Zona"
            :value="editor.zone"
            data-editor="zone"
            @change="selectZone(($event.target as HTMLSelectElement).value as CompositionZone)"
          >
            <option v-for="zone in zones" :key="zone" :value="zone">
              {{ ZONE_LABELS[zone] ?? zone }}
            </option>
          </select>
        </label>

        <div class="bar__group" role="group" aria-label="Pantalla">
          <button
            type="button"
            :aria-pressed="editor.forcedBreakpoint === null"
            :title="`Según la ventana (${BREAKPOINT_LABELS[editor.viewportBreakpoint]})`"
            data-editor="breakpoint-auto"
            @click="editor.forcedBreakpoint = null"
          >
            Auto
          </button>
          <button
            v-for="entry in BREAKPOINTS"
            :key="entry"
            type="button"
            :aria-pressed="editor.forcedBreakpoint === entry"
            :data-editor="`breakpoint-${entry}`"
            @click="editor.forcedBreakpoint = entry"
          >
            {{ BREAKPOINT_LABELS[entry] }}
          </button>
        </div>

        <div class="bar__group" role="group" aria-label="Herramientas">
          <button
            type="button"
            title="Mover (G)"
            :aria-pressed="editor.tool === 'move'"
            :disabled="!item"
            @click="startTool('move')"
          >
            ✥ G
          </button>
          <button
            type="button"
            title="Escalar (S)"
            :aria-pressed="editor.tool === 'scale'"
            :disabled="!item"
            @click="startTool('scale')"
          >
            ⤡ S
          </button>
          <button
            type="button"
            title="Rotar (R)"
            :aria-pressed="editor.tool === 'rotate'"
            :disabled="!item"
            @click="startTool('rotate')"
          >
            ⟳ R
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
            :aria-pressed="editor.frozen"
            data-editor="freeze"
            title="Congela el parallax y la animación ambiental mientras colocas"
            @click="editor.frozen = !editor.frozen"
          >
            {{ editor.frozen ? 'Congelado' : 'En movimiento' }}
          </button>
          <button type="button" data-editor="preview" @click="editor.preview = true">
            Vista previa
          </button>
          <button type="button" title="Ventana de 768 × 1024" @click="openDevice('tablet')">
            ⧉ Tablet
          </button>
          <button type="button" title="Ventana de 390 × 844" @click="openDevice('mobile')">
            ⧉ Móvil
          </button>
        </div>

        <div class="bar__group bar__group--end" role="group" aria-label="Archivo">
          <button
            type="button"
            class="is-primary"
            data-editor="save"
            :disabled="!dirty"
            title="Escribe src/data/scenes/<colección>/<zona>.json"
            @click="saveToProject()"
          >
            Guardar
          </button>
          <button type="button" data-editor="export" @click="exportCurrent()">Exportar</button>
          <button type="button" data-editor="import" @click="chooseImport">Importar</button>
          <button type="button" data-editor="reset" :disabled="!dirty" @click="confirmReset">
            Restablecer
          </button>
          <button type="button" title="Cerrar (Ctrl+Shift+E)" @click="emit('close')">✕</button>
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

      <aside class="panel panel--left" @wheel.stop @pointerdown.stop>
        <section class="panel__section">
          <h2>Jerarquía · {{ BREAKPOINT_LABELS[breakpoint()] }}</h2>
          <p v-if="inherits" class="panel__note">
            Hereda de {{ BREAKPOINT_LABELS[inherits] }}. El primer cambio crea una versión propia.
          </p>
          <p v-else-if="breakpoint() !== 'desktop'" class="panel__note">
            Versión propia.
            <button type="button" class="link" @click="inheritBreakpoint()">
              Volver a heredar
            </button>
          </p>
          <div v-for="group in layers" :key="group.layer" class="tree">
            <h3>{{ group.label }} · {{ group.items.length }}</h3>
            <ul>
              <li
                v-for="entry in group.items"
                :key="entry.id"
                class="tree__row"
                :class="{
                  'is-selected': entry.id === editor.selectedId,
                  'is-hidden': !entry.visible,
                }"
                :data-editor-item="entry.id"
                @click="editor.selectedId = entry.id"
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
                <small class="tree__depth" title="Profundidad Z">{{ entry.depth }}</small>
                <button
                  type="button"
                  class="icon"
                  title="Subir en el orden"
                  @click.stop="reorder(entry.id, 1)"
                >
                  ▲
                </button>
                <button
                  type="button"
                  class="icon"
                  title="Bajar en el orden"
                  @click.stop="reorder(entry.id, -1)"
                >
                  ▼
                </button>
              </li>
            </ul>
          </div>
        </section>

        <section class="panel__section">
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
      </aside>

      <aside class="panel panel--right" @wheel.stop @pointerdown.stop>
        <section v-if="item" class="panel__section props" data-editor="properties">
          <h2>Propiedades</h2>
          <label class="row">
            <span>Nombre</span>
            <input
              :value="item.name"
              data-editor="name"
              @change="set({ name: ($event.target as HTMLInputElement).value.trim() || item.name })"
            />
          </label>
          <p class="panel__note">
            <code>{{ item.id }}</code> · {{ fileName(item.asset.src) }}
          </p>

          <h3>Transformación</h3>
          <NumberField
            label="Posición X"
            :value="item.x"
            :min="LIMITS.position[0]"
            :max="LIMITS.position[1]"
            :step="0.001"
            :disabled="item.locked"
            @update="set({ x: round($event) })"
          />
          <NumberField
            label="Posición Y"
            :value="item.y"
            :min="LIMITS.position[0]"
            :max="LIMITS.position[1]"
            :step="0.001"
            :disabled="item.locked"
            @update="set({ y: round($event) })"
          />
          <NumberField
            label="Escala"
            hint="ancho / foto"
            :value="item.size"
            :min="LIMITS.size[0]"
            :max="0.4"
            :step="0.001"
            :scale="100"
            unit="%"
            :disabled="item.locked"
            @update="set({ size: round($event) })"
          />
          <NumberField
            label="Rotación"
            :value="item.rotate"
            :min="-180"
            :max="180"
            :step="0.5"
            unit="°"
            :disabled="item.locked"
            @update="set({ rotate: round($event, 1) })"
          />
          <label class="row">
            <span>Voltear</span>
            <input
              type="checkbox"
              :checked="item.flip"
              :disabled="item.locked"
              @change="set({ flip: ($event.target as HTMLInputElement).checked })"
            />
          </label>
          <NumberField
            label="Ancla X"
            :value="item.anchor.x"
            :min="0"
            :max="1"
            :step="0.01"
            :disabled="item.locked"
            @update="set({ anchor: { ...item.anchor, x: round($event, 3) } }, `${item.id}:anchor`)"
          />
          <NumberField
            label="Ancla Y"
            :value="item.anchor.y"
            :min="0"
            :max="1"
            :step="0.01"
            :disabled="item.locked"
            @update="set({ anchor: { ...item.anchor, y: round($event, 3) } }, `${item.id}:anchor`)"
          />
          <p class="row row--buttons">
            <button
              type="button"
              :disabled="item.locked"
              @click="set({ anchor: { x: 0.5, y: 0.5 } })"
            >
              Ancla al centro
            </button>
            <button
              type="button"
              :disabled="item.locked"
              @click="set({ anchor: { x: 0.5, y: 0.96 } })"
            >
              Ancla a la base
            </button>
          </p>

          <h3>Profundidad y parallax</h3>
          <NumberField
            label="Profundidad Z"
            :hint="plane(item.depth)"
            :value="item.depth"
            :min="0"
            :max="150"
            :step="1"
            unit="px"
            :disabled="item.locked"
            @update="set({ depth: Math.round($event) })"
          />
          <NumberField
            label="Parallax X"
            :value="item.parallax.x"
            :min="0"
            :max="2"
            :step="0.05"
            :scale="100"
            unit="%"
            :disabled="item.locked"
            @update="
              set({ parallax: { ...item.parallax, x: round($event, 2) } }, `${item.id}:parallax-x`)
            "
          />
          <NumberField
            label="Parallax Y"
            :value="item.parallax.y"
            :min="0"
            :max="2"
            :step="0.05"
            :scale="100"
            unit="%"
            :disabled="item.locked"
            @update="
              set({ parallax: { ...item.parallax, y: round($event, 2) } }, `${item.id}:parallax-y`)
            "
          />
          <label class="row">
            <span>Plano</span>
            <select
              :value="item.layer"
              :disabled="item.locked"
              data-editor="layer"
              @change="
                set({ layer: ($event.target as HTMLSelectElement).value as DecorItem['layer'] })
              "
            >
              <option value="back">Detrás del producto</option>
              <option value="front">Delante del producto</option>
            </select>
          </label>
          <NumberField
            label="Orden"
            hint="dentro del plano"
            :value="item.order"
            :min="-50"
            :max="200"
            :step="1"
            :disabled="item.locked"
            @update="set({ order: Math.round($event) })"
          />

          <h3>Aspecto</h3>
          <NumberField
            label="Opacidad"
            :value="item.opacity"
            :min="0"
            :max="1"
            :step="0.01"
            :scale="100"
            unit="%"
            :disabled="item.locked"
            @update="set({ opacity: round($event, 2) })"
          />
          <NumberField
            label="Desenfoque"
            :hint="item.blur > 0 ? 'usar con moderación' : ''"
            :value="item.blur"
            :min="0"
            :max="6"
            :step="0.1"
            unit="px"
            :disabled="item.locked"
            @update="set({ blur: round($event, 1) })"
          />
          <NumberField
            label="Luz"
            :value="item.light"
            :min="0.4"
            :max="1.6"
            :step="0.01"
            :disabled="item.locked"
            @update="set({ light: round($event, 2) })"
          />

          <h3>
            <label>
              <input
                type="checkbox"
                :checked="item.shadow !== null"
                :disabled="item.locked"
                @change="
                  set({
                    shadow: ($event.target as HTMLInputElement).checked ? defaultShadow() : null,
                  })
                "
              />
              Sombra de contacto
            </label>
          </h3>
          <template v-if="item.shadow">
            <NumberField
              label="Ancho"
              :value="item.shadow.width"
              :min="0"
              :max="2"
              :disabled="item.locked"
              @update="
                set({ shadow: { ...item.shadow!, width: round($event, 2) } }, `${item.id}:sw`)
              "
            />
            <NumberField
              label="Alto"
              :value="item.shadow.height"
              :min="0"
              :max="1"
              :disabled="item.locked"
              @update="
                set({ shadow: { ...item.shadow!, height: round($event, 2) } }, `${item.id}:sh`)
              "
            />
            <NumberField
              label="Intensidad"
              :value="item.shadow.opacity"
              :min="0"
              :max="1"
              :disabled="item.locked"
              @update="
                set({ shadow: { ...item.shadow!, opacity: round($event, 2) } }, `${item.id}:so`)
              "
            />
            <NumberField
              label="Desplazamiento"
              :value="item.shadow.offsetX"
              :min="-0.5"
              :max="0.5"
              :disabled="item.locked"
              @update="
                set({ shadow: { ...item.shadow!, offsetX: round($event, 2) } }, `${item.id}:sx`)
              "
            />
          </template>

          <h3>
            <label>
              <input
                type="checkbox"
                :checked="item.drift !== null"
                :disabled="item.locked"
                data-editor="drift"
                @change="
                  set({
                    drift: ($event.target as HTMLInputElement).checked
                      ? defaultDrift(item.id)
                      : null,
                  })
                "
              />
              Animación ambiental
            </label>
          </h3>
          <template v-if="item.drift">
            <NumberField
              label="Oscilación X"
              :value="item.drift.x"
              :min="-30"
              :max="30"
              :step="0.5"
              unit="px"
              :disabled="item.locked"
              @update="set({ drift: { ...item.drift!, x: round($event, 1) } }, `${item.id}:dx`)"
            />
            <NumberField
              label="Oscilación Y"
              :value="item.drift.y"
              :min="-30"
              :max="30"
              :step="0.5"
              unit="px"
              :disabled="item.locked"
              @update="set({ drift: { ...item.drift!, y: round($event, 1) } }, `${item.id}:dy`)"
            />
            <NumberField
              label="Giro"
              :value="item.drift.rotate"
              :min="-30"
              :max="30"
              :step="0.5"
              unit="°"
              :disabled="item.locked"
              @update="
                set({ drift: { ...item.drift!, rotate: round($event, 1) } }, `${item.id}:dr`)
              "
            />
            <NumberField
              label="Duración"
              :value="item.drift.seconds"
              :min="LIMITS.driftSeconds[0]"
              :max="40"
              :step="0.5"
              unit="s"
              :disabled="item.locked"
              @update="
                set({ drift: { ...item.drift!, seconds: round($event, 1) } }, `${item.id}:ds`)
              "
            />
            <NumberField
              label="Fase"
              :value="item.drift.phase"
              :min="0"
              :max="1"
              :disabled="item.locked"
              @update="set({ drift: { ...item.drift!, phase: round($event, 2) } }, `${item.id}:dp`)"
            />
          </template>

          <h3>Estado</h3>
          <label class="row">
            <span>Visible</span>
            <input
              type="checkbox"
              :checked="item.visible"
              @change="set({ visible: ($event.target as HTMLInputElement).checked })"
            />
          </label>
          <label class="row">
            <span>Bloqueado</span>
            <input
              type="checkbox"
              :checked="item.locked"
              data-editor="locked"
              @change="set({ locked: ($event.target as HTMLInputElement).checked })"
            />
          </label>
          <p class="row row--buttons">
            <button type="button" data-editor="duplicate" @click="duplicate()">
              Duplicar (Ctrl+D)
            </button>
            <button
              type="button"
              class="is-danger"
              data-editor="delete"
              :disabled="item.locked"
              @click="remove()"
            >
              Eliminar (Supr)
            </button>
          </p>
        </section>
        <section v-else class="panel__section">
          <h2>Propiedades</h2>
          <p class="panel__note">
            Haz clic en un elemento de la escena o de la jerarquía. Arrastra para moverlo; el
            tirador de la esquina escala y el superior rota. G, S y R hacen lo mismo con el teclado;
            Mayúsculas restringe a un eje o a pasos de 15°.
          </p>
          <p class="panel__note">
            {{ items.length }} elementos ·
            {{ percent(items.filter((i) => i.drift).length / Math.max(items.length, 1)) }}
            con animación ambiental.
          </p>
        </section>
      </aside>

      <footer class="status" @wheel.stop @pointerdown.stop>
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
        <span v-if="!zoneOnScreen" class="status__warn">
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
    </template>

    <button
      v-else-if="!editor.follower"
      type="button"
      class="exit-preview"
      data-editor="exit-preview"
      @click="editor.preview = false"
    >
      Volver al editor (Esc)
    </button>
  </div>
</template>

<style>
/* Global on purpose: these only exist while the editor (a dev-only chunk) is loaded. */
html.scene-editor-frozen .ritual-backdrops {
  --px: 0 !important;
  --py: 0 !important;
  --pxs: 0 !important;
  --pys: 0 !important;
}

html.scene-editor-frozen .decor__body {
  animation: none !important;
}

/* The header of the site sits under the editor's bar. */
html.scene-editor-open .site-header {
  visibility: hidden;
}
</style>

<style scoped>
.scene-editor {
  --panel: #2a2a2a;
  --panel-2: #232323;
  --line: #161616;
  --text: #dcdcdc;
  --muted: #8d8d8d;
  --accent: #ff9f1c;

  font:
    12px/1.35 system-ui,
    -apple-system,
    'Segoe UI',
    sans-serif;
  color: var(--text);
}

.bar,
.panel,
.status {
  position: fixed;
  z-index: 9100;
  background: var(--panel);
  border: 1px solid var(--line);
  box-shadow: 0 6px 24px rgb(0 0 0 / 35%);
}

.bar {
  top: 0;
  left: 0;
  right: 0;
  display: flex;
  flex-wrap: nowrap;
  gap: 8px;
  align-items: center;
  height: 38px;
  padding: 0 10px;
  overflow-x: auto;
  white-space: nowrap;
  scrollbar-width: thin;
}

.bar__title {
  color: var(--accent);
  letter-spacing: 0.02em;
}

.bar__group {
  display: flex;
  gap: 3px;
  align-items: center;
}

.bar__group > span {
  color: var(--muted);
  margin-right: 3px;
}

.bar__group--end {
  margin-left: auto;
}

button,
select,
input:not([type='checkbox'], [type='range']) {
  font: inherit;
  color: var(--text);
}

button,
select {
  padding: 3px 8px;
  border: 1px solid var(--line);
  border-radius: 3px;
  background: #3a3a3a;
  cursor: pointer;
}

button:hover:not(:disabled) {
  background: #474747;
}

button:disabled {
  opacity: 0.4;
  cursor: default;
}

button[aria-pressed='true'] {
  background: #5a4220;
  border-color: var(--accent);
}

button.is-primary:not(:disabled) {
  background: var(--accent);
  border-color: var(--accent);
  color: #1d1d1d;
  font-weight: 600;
}

button.is-danger:not(:disabled) {
  background: #6b2626;
}

button:focus-visible,
select:focus-visible,
input:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 1px;
}

.link {
  padding: 0;
  border: 0;
  background: none;
  color: var(--accent);
  text-decoration: underline;
}

.panel {
  top: 46px;
  bottom: 34px;
  overflow: auto;
  overscroll-behavior: contain;
}

.panel--left {
  left: 8px;
  width: 264px;
}

.panel--right {
  right: 8px;
  width: 304px;
}

.panel__section {
  padding: 8px 10px 12px;
  border-bottom: 1px solid var(--line);
}

h2 {
  margin: 0 0 6px;
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--muted);
}

h3 {
  margin: 12px 0 4px;
  padding-top: 8px;
  border-top: 1px solid #333;
  font-size: 11px;
  font-weight: 600;
  color: #bdbdbd;
}

.tree h3 {
  margin-top: 6px;
  padding-top: 4px;
  border: 0;
  color: var(--muted);
}

.panel__note {
  margin: 0 0 6px;
  color: var(--muted);
}

.panel__note.is-error {
  color: #ff7b7b;
}

.tree ul {
  margin: 0;
  padding: 0;
  list-style: none;
}

.tree__row {
  display: grid;
  grid-template-columns: 18px 18px 1fr auto 18px 18px;
  gap: 2px;
  align-items: center;
  padding: 1px 2px;
  border-radius: 3px;
  cursor: pointer;
}

.tree__row:hover {
  background: #333;
}

.tree__row.is-selected {
  background: #5a4220;
}

.tree__row.is-hidden .tree__name {
  color: #6f6f6f;
  text-decoration: line-through;
}

.tree__name {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.tree__rename {
  min-width: 0;
  padding: 1px 3px;
  border: 1px solid var(--accent);
  background: #1f1f1f;
}

.tree__depth {
  color: var(--muted);
  font-variant-numeric: tabular-nums;
}

.icon {
  padding: 0;
  width: 18px;
  height: 18px;
  border: 0;
  background: none;
  color: var(--muted);
  font-size: 10px;
}

.library {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 4px;
}

.library__item {
  display: grid;
  gap: 2px;
  padding: 4px;
  background: var(--panel-2);
}

.library__item img {
  width: 100%;
  height: 52px;
  object-fit: contain;
  background: repeating-conic-gradient(#2f2f2f 0% 25%, #262626 0% 50%) 0 0 / 10px 10px;
}

.library__item span {
  overflow: hidden;
  font-size: 10px;
  color: var(--muted);
  white-space: nowrap;
  text-overflow: ellipsis;
}

.props {
  display: grid;
  gap: 3px;
}

.row {
  display: grid;
  grid-template-columns: 92px 1fr;
  gap: 6px;
  align-items: center;
  margin: 0;
  color: #c8c8c8;
}

.row input:not([type='checkbox']),
.row select {
  min-width: 0;
  padding: 2px 4px;
  border: 1px solid var(--line);
  border-radius: 3px;
  background: #1f1f1f;
}

.row--buttons {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

h3 label {
  display: flex;
  gap: 6px;
  align-items: center;
}

code {
  color: #bdbdbd;
}

.status {
  left: 0;
  right: 0;
  bottom: 0;
  display: flex;
  flex-wrap: wrap;
  gap: 4px 14px;
  align-items: center;
  min-height: 26px;
  padding: 4px 10px;
  color: var(--muted);
}

.status__dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #5fb36b;
}

.status__dot.is-dirty {
  background: var(--accent);
}

.status__warn {
  color: #ffcf7a;
}

.status__message.is-ok {
  color: #7fd18b;
}

.status__message.is-error {
  color: #ff7b7b;
}

.status__errors {
  flex-basis: 100%;
  margin: 0;
  padding-left: 18px;
  color: #ff9b9b;
}

.exit-preview {
  position: fixed;
  right: 12px;
  bottom: 12px;
  z-index: 9100;
  padding: 6px 12px;
  border: 1px solid #161616;
  border-radius: 4px;
  background: rgb(42 42 42 / 85%);
  color: #dcdcdc;
  font:
    12px system-ui,
    sans-serif;
  cursor: pointer;
}
</style>
