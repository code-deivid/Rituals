<script setup lang="ts">
/**
 * DEVELOPMENT TOOL — the Scene Editor's hands inside the scene.
 *
 * Mounted (dev only) in the site loaded by the editor's viewport iframe
 * (`?scene-frame=1`). The site renders exactly as visitors see it, at the
 * logical size being edited; this agent adds:
 * - selection by click (decor by its real box, the 3D product by a ray), the
 *   outline and its handles, drags, and G / S / R from the keyboard;
 * - the product's 3D gizmo (TransformControls on a stand-in object, in the
 *   site's own Three.js scene and canvas: no second canvas, no copy of the
 *   model);
 * - navigation to the collection and zone being edited.
 *
 * It never edits data: every change goes to the editor page (HostApi), which
 * records it and sends the working copy back (setComposition). The scene then
 * draws it through its ordinary code path, so what is edited is what ships.
 * Pointer coordinates here are the scene's own logical px, whatever the zoom
 * of the viewport.
 */
import { Box3, Object3D, Vector3 } from 'three'
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js'
import { onBeforeUnmount, onMounted, useTemplateRef } from 'vue'
import { useCarouselBridge } from '@/composables/useCarouselBridge'
import { useExperienceNavigation } from '@/composables/useExperienceNavigation'
import { hasExperience } from '@/data/experiences'
import { getRitualIndex, rituals } from '@/data/rituals'
import type { CompositionZone, DecorItem, ProductTransform } from '@/experience/compositionSchema'
import { LIMITS } from '@/experience/compositionSchema'
import { devScene } from '@/experience/sceneComposition'
import { worldPerPixel } from '@/three/core/screenSpace'
import { ZONES } from '@/types/experience'
import type { RitualId } from '@/types/ritual'
import { PRODUCT_ID, type FrameApi, type FrameState, type HostApi, type Tool } from './protocol'
import { pointInBox, stagePick } from './stageHit'

const host: HostApi | undefined =
  window.parent === window ? undefined : window.parent.__sceneEditorHost

const navigation = useExperienceNavigation()
const bridge = useCarouselBridge()
const layer = useTemplateRef<HTMLElement>('layer')
const box = useTemplateRef<HTMLElement>('box')
const hover = useTemplateRef<HTMLElement>('hover')
const productBox = useTemplateRef<HTMLElement>('productBox')

let preview = false
let uiScale = 1

const round = (value: number, digits = 4) => Math.round(value * 10 ** digits) / 10 ** digits
const clamp = (value: number, [min, max]: readonly [number, number]) =>
  Math.min(Math.max(value, min), max)

// --- Where the scene is ---

function state(): FrameState {
  const carousel = bridge?.value
  if (navigation.view.value === 'collections') {
    if (navigation.phase.value !== 'idle' || !carousel) {
      return { collection: null, zone: null, ready: false }
    }
    const index = carousel.activeIndex
    return {
      collection: rituals[index]?.id ?? null,
      zone: 'carousel',
      ready: carousel.centredIndex === index,
    }
  }
  const ritual = devScene?.ritual.value
  if (!ritual?.ready()) return { collection: null, zone: null, ready: false }
  return { collection: ritual.collection, zone: ZONES[ritual.zone()] ?? null, ready: true }
}

/** The scene on screen is the one the editor edits (and it has settled). */
function onTarget(): boolean {
  if (!host) return false
  const target = host.target()
  const now = state()
  return now.ready && now.collection === target.collection && now.zone === target.zone
}

let travelTimer = 0
let travelTarget: { collection: string; zone: CompositionZone } | null = null

function travel() {
  window.clearTimeout(travelTimer)
  const target = travelTarget
  if (!target) return
  const retry = (ms = 300) => (travelTimer = window.setTimeout(travel, ms))
  const carousel = bridge?.value
  const view = navigation.view.value
  const idle = navigation.phase.value === 'idle'
  const index = getRitualIndex(target.collection as RitualId)

  if (target.zone === 'carousel') {
    if (view === 'ritual') {
      if (idle) navigation.closeRitual()
      retry(400)
      return
    }
    if (!carousel || !idle) return retry()
    if (carousel.activeIndex !== index) carousel.goTo(index)
    travelTarget = null
    return
  }

  const ritual = devScene?.ritual.value
  if (!ritual || ritual.collection !== target.collection) {
    if (view === 'ritual' && idle) navigation.closeRitual()
    else if (view === 'collections' && idle && carousel) {
      if (carousel.activeIndex !== index) carousel.goTo(index)
      else if (hasExperience(target.collection as RitualId)) {
        navigation.openRitual(target.collection as RitualId)
      }
    }
    return retry(400)
  }
  if (!ritual.ready()) return retry()
  ritual.goTo(ZONES.indexOf(target.zone))
  travelTarget = null
}

// --- Decor ---

function items(): readonly DecorItem[] {
  return host?.items() ?? []
}

function selectedItem(): DecorItem | null {
  const id = host?.selected()
  return items().find((item) => item.id === id) ?? null
}

function elementFor(id: string): HTMLElement | null {
  const zone = host?.target().zone
  return document.querySelector<HTMLElement>(
    `.ritual-backdrop[data-zone="${zone ?? ''}"] [data-decor="${CSS.escape(id)}"]`,
  )
}

/**
 * On-screen rectangle of the zone's photograph (decor and product offsets are fractions of it).
 *
 * Measured on the photograph's own frame (SceneBackdrop), which every zone
 * draws, never on the decor layer: that one only exists once the scene has an
 * element, so an empty composition could not receive its first one.
 */
function sceneRect(): DOMRect | null {
  if (!host) return null
  const { collection, zone } = host.target()
  const selector =
    zone === 'carousel'
      ? `.carousel-backdrop[data-collection="${CSS.escape(collection)}"] .carousel-backdrop__frame`
      : `.ritual-backdrop[data-zone="${zone}"] .backdrop__frame`
  return document.querySelector(selector)?.getBoundingClientRect() ?? null
}

/** The element's on-screen area under (x, y), or 0 (its image turns about its centre). */
function hitArea(item: DecorItem, x: number, y: number): number {
  if (!item.visible) return 0
  const rect = elementFor(item.id)?.getBoundingClientRect()
  if (!rect || !pointInBox(rect, item.rotate, x, y)) return 0
  return rect.width * rect.height
}

function decorAt(x: number, y: number): DecorItem | null {
  let best: { item: DecorItem; area: number } | null = null
  for (const item of items()) {
    const area = hitArea(item, x, y)
    if (area && (!best || area < best.area)) best = { item, area }
  }
  return best?.item ?? null
}

// --- The product ---

const scratch = new Vector3()
const bounds = new Box3()

function product() {
  const carousel = bridge?.value
  if (!carousel) return null
  const entry = carousel.productAt(carousel.activeIndex)
  if (!entry?.model) return null
  return { carousel, model: entry.model, pose: entry.pose, stage: carousel.renderStage }
}

/** Screen rectangle of the product (its projected bounding box), logical px. */
function productRect(): { left: number; top: number; right: number; bottom: number } | null {
  const current = product()
  if (!current?.model.root.visible) return null
  const { camera, viewport } = current.stage
  bounds.setFromObject(current.model.root)
  if (bounds.isEmpty()) return null
  let left = Infinity
  let top = Infinity
  let right = -Infinity
  let bottom = -Infinity
  for (let corner = 0; corner < 8; corner++) {
    scratch.set(
      corner & 1 ? bounds.max.x : bounds.min.x,
      corner & 2 ? bounds.max.y : bounds.min.y,
      corner & 4 ? bounds.max.z : bounds.min.z,
    )
    scratch.project(camera)
    const x = ((scratch.x + 1) / 2) * viewport.width
    const y = ((1 - scratch.y) / 2) * viewport.height
    left = Math.min(left, x)
    right = Math.max(right, x)
    top = Math.min(top, y)
    bottom = Math.max(bottom, y)
  }
  return { left, top, right, bottom }
}

function productCentre(): { x: number; y: number } | null {
  const current = product()
  if (!current) return null
  current.model.root.getWorldPosition(scratch).project(current.stage.camera)
  return {
    x: ((scratch.x + 1) / 2) * current.stage.viewport.width,
    y: ((1 - scratch.y) / 2) * current.stage.viewport.height,
  }
}

function productHit(x: number, y: number): boolean {
  if (!onTarget()) return false
  const rect = productRect()
  if (!rect) return false
  // The jar's silhouette almost fills its box; a small inset avoids grabbing it by the air.
  const insetX = (rect.right - rect.left) * 0.08
  const insetY = (rect.bottom - rect.top) * 0.04
  return (
    x >= rect.left + insetX &&
    x <= rect.right - insetX &&
    y >= rect.top + insetY &&
    y <= rect.bottom - insetY
  )
}

/** Logical px per unit of the product's offsets: its photograph, or the whole screen. */
function productUnit(): { width: number; height: number } {
  const rect = sceneRect()
  return rect ?? { width: innerWidth, height: innerHeight }
}

// --- The product's 3D gizmo ---

interface GizmoState {
  controls: TransformControls
  attached: boolean
  proxy: Object3D
  remove: () => void
}
let gizmo: GizmoState | null = null
let gizmoMode: 'translate' | 'rotate' | 'scale' = 'translate'
let gizmoDrag: {
  start: ProductTransform
  position: Vector3
  unit: { width: number; height: number }
  perPixel: number
  token: string | null
} | null = null

function ensureGizmo(): GizmoState | null {
  if (gizmo) return gizmo
  const current = product()
  const element = layer.value
  if (!current || !element) return null
  const { stage } = current
  const proxy = new Object3D()
  proxy.name = 'scene-editor-proxy'
  const controls = new TransformControls(stage.camera, element)
  controls.setMode(gizmoMode)
  controls.setSpace('world')
  const helper = controls.getHelper()
  helper.name = 'scene-editor-gizmo'
  stage.scene.add(proxy, helper)

  const render = () => {
    stage.requestRender()
  }
  const down = () => {
    const now = product()
    if (!host || !now) return
    proxy.rotation.set(0, 0, 0)
    proxy.scale.set(1, 1, 1)
    gizmoDrag = {
      start: { ...host.productTransform() },
      position: proxy.position.clone(),
      unit: productUnit(),
      perPixel: worldPerPixel(now.stage.viewport.height, now.pose.depth),
      token: host.begin(),
    }
  }
  const change = () => {
    if (!host || !gizmoDrag) return
    const { start, position, unit, perPixel } = gizmoDrag
    const next = { ...start }
    if (gizmoMode === 'translate') {
      const dx = (proxy.position.x - position.x) / perPixel
      const dy = -(proxy.position.y - position.y) / perPixel
      next.x = clamp(start.x + dx / unit.width, LIMITS.productOffset)
      next.y = clamp(start.y + dy / unit.height, LIMITS.productOffset)
      next.z = clamp(start.z + (proxy.position.z - position.z), LIMITS.productDepth)
    } else if (gizmoMode === 'rotate') {
      const degrees = (radians: number) => (radians * 180) / Math.PI
      next.rotateX = clamp(
        wrapDegrees(start.rotateX + degrees(proxy.rotation.x)),
        LIMITS.productRotate,
      )
      next.rotateY = clamp(
        wrapDegrees(start.rotateY + degrees(proxy.rotation.y)),
        LIMITS.productRotate,
      )
      next.rotateZ = clamp(
        wrapDegrees(start.rotateZ + degrees(proxy.rotation.z)),
        LIMITS.productRotate,
      )
    } else {
      // Uniform scale only: the axis that moved the most decides.
      const factors = [proxy.scale.x, proxy.scale.y, proxy.scale.z]
      const factor = factors.reduce((a, b) => (Math.abs(b - 1) > Math.abs(a - 1) ? b : a), 1)
      next.scale = clamp(start.scale * factor, LIMITS.productScale)
    }
    host.setProductLive(next)
  }
  const up = () => {
    if (!gizmoDrag) return
    host?.commit(gizmoDrag.token)
    gizmoDrag = null
    proxy.rotation.set(0, 0, 0)
    proxy.scale.set(1, 1, 1)
  }
  controls.addEventListener('change', render)
  controls.addEventListener('mouseDown', down)
  controls.addEventListener('objectChange', change)
  controls.addEventListener('mouseUp', up)

  gizmo = {
    controls,
    attached: false,
    proxy,
    remove: () => {
      controls.detach()
      controls.dispose()
      stage.scene.remove(proxy, helper)
      render()
    },
  }
  return gizmo
}

function wrapDegrees(value: number) {
  return round(((((value + 180) % 360) + 360) % 360) - 180, 2)
}

/** Keeps the gizmo on the product (between drags) or hides it. */
function syncGizmo(active: boolean) {
  if (!active) {
    if (gizmo?.attached) {
      gizmo.attached = false
      gizmo.controls.detach()
      product()?.stage.requestRender()
    }
    return
  }
  const current = product()
  const state = ensureGizmo()
  if (!current || !state) return
  const { controls, proxy } = state
  if (!state.attached) {
    controls.attach(proxy)
    state.attached = true
  }
  controls.size = Math.min(Math.max(uiScale, 0.6), 3)
  if (gizmoDrag) return
  current.model.root.getWorldPosition(scratch)
  if (!proxy.position.equals(scratch)) {
    proxy.position.copy(scratch)
    current.stage.requestRender()
  }
}

// --- Gestures (drag, handles, G / S / R) ---

interface Gesture {
  tool: Tool
  /** A decor id, or PRODUCT_ID. */
  id: string
  /** Started from the keyboard: follows the pointer without a button. */
  modal: boolean
  pointer: { x: number; y: number }
  centre: { x: number; y: number }
  frame: { width: number; height: number }
  decor: Pick<DecorItem, 'x' | 'y' | 'size' | 'rotate'> | null
  product: ProductTransform | null
  axis: 'x' | 'y' | 'z'
  before: string | null
}
let gesture: Gesture | null = null
const pointer = { x: innerWidth / 2, y: innerHeight / 2 }

function start(tool: Tool, modal: boolean, event?: PointerEvent): boolean {
  if (!host || preview) return false
  const at = event ? { x: event.clientX, y: event.clientY } : { ...pointer }
  if (host.selected() === PRODUCT_ID) {
    const centre = productCentre()
    if (!centre || !onTarget()) return false
    gesture = {
      tool,
      id: PRODUCT_ID,
      modal,
      pointer: at,
      centre,
      frame: productUnit(),
      decor: null,
      product: { ...host.productTransform() },
      axis: 'z',
      before: host.begin(),
    }
  } else {
    const item = selectedItem()
    if (!item || item.locked) return false
    const element = elementFor(item.id)
    const frame = element?.closest('.parallax')?.getBoundingClientRect()
    if (!element || !frame) return false
    const rect = element.getBoundingClientRect()
    gesture = {
      tool,
      id: item.id,
      modal,
      pointer: at,
      centre: { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 },
      frame,
      decor: { x: item.x, y: item.y, size: item.size, rotate: item.rotate },
      product: null,
      axis: 'z',
      before: host.begin(),
    }
  }
  host.setTool(tool)
  layer.value?.classList.add('is-tool')
  // The cursor parallax keeps its place: the element follows the pointer 1:1.
  if (devScene) devScene.held.value = true
  return true
}

function apply(x: number, y: number, shift: boolean) {
  if (!gesture || !host) return
  const { centre, frame } = gesture
  let dx = x - gesture.pointer.x
  let dy = y - gesture.pointer.y
  if (gesture.tool === 'move' && shift) {
    // Shift: along one axis only.
    if (Math.abs(dx) > Math.abs(dy)) dy = 0
    else dx = 0
  }
  const from = Math.hypot(gesture.pointer.x - centre.x, gesture.pointer.y - centre.y) || 1
  const ratio = Math.hypot(x - centre.x, y - centre.y) / from
  const turn =
    ((Math.atan2(y - centre.y, x - centre.x) -
      Math.atan2(gesture.pointer.y - centre.y, gesture.pointer.x - centre.x)) *
      180) /
    Math.PI
  const snap = (angle: number) => (shift ? Math.round(angle / 15) * 15 : angle)

  if (gesture.product) {
    const start = gesture.product
    const next = { ...start }
    if (gesture.tool === 'move') {
      next.x = clamp(round(start.x + dx / frame.width), LIMITS.productOffset)
      next.y = clamp(round(start.y + dy / frame.height), LIMITS.productOffset)
    } else if (gesture.tool === 'scale') {
      next.scale = clamp(round(start.scale * ratio), LIMITS.productScale)
    } else if (gesture.axis === 'z') {
      // On screen, clockwise is a negative turn about the axis facing the viewer.
      next.rotateZ = clamp(wrapDegrees(snap(start.rotateZ - turn)), LIMITS.productRotate)
    } else if (gesture.axis === 'y') {
      next.rotateY = clamp(wrapDegrees(snap(start.rotateY + dx * 0.5)), LIMITS.productRotate)
    } else {
      next.rotateX = clamp(wrapDegrees(snap(start.rotateX + dy * 0.5)), LIMITS.productRotate)
    }
    host.setProductLive(next)
    return
  }
  const start = gesture.decor
  if (!start) return
  if (gesture.tool === 'move') {
    host.setLive(gesture.id, {
      x: round(start.x + dx / frame.width),
      y: round(start.y + dy / frame.height),
    })
  } else if (gesture.tool === 'scale') {
    host.setLive(gesture.id, { size: round(clamp(start.size * ratio, LIMITS.size)) })
  } else {
    host.setLive(gesture.id, {
      rotate: Math.round(wrapDegrees(snap(start.rotate + turn)) * 10) / 10,
    })
  }
}

function finish(commit: boolean) {
  if (!gesture || !host) return
  if (commit) host.commit(gesture.before)
  else host.cancel(gesture.before)
  gesture = null
  host.setTool(null)
  layer.value?.classList.remove('is-tool')
  if (devScene) devScene.held.value = false
}

// --- Pointer ---

let panning: { x: number; y: number } | null = null
let spaceHeld = false

function handleDown(event: PointerEvent) {
  if (!host || preview) return
  event.stopPropagation()
  const target = event.currentTarget as HTMLElement
  if (event.button === 1 || (event.button === 0 && spaceHeld)) {
    event.preventDefault()
    panning = { x: event.clientX, y: event.clientY }
    target.setPointerCapture(event.pointerId)
    return
  }
  if (gesture?.modal || event.button !== 0) return
  // The gizmo takes the pointer when one of its handles is under it.
  if (gizmo?.attached && gizmo.controls.axis !== null) return
  // The selected element keeps the press when it is under the pointer (even
  // behind the product or under other elements); else the usual hit order.
  const selected = selectedItem()
  const pick = stagePick({
    selected: selected && hitArea(selected, event.clientX, event.clientY) ? selected : null,
    decor: decorAt(event.clientX, event.clientY),
    onProduct: productHit(event.clientX, event.clientY),
  })
  host.select(pick)
  if (!pick) return
  if (pick === PRODUCT_ID) {
    // Dragging the product's body moves it on screen (the gizmo does depth and rotations).
    if (start('move', false, event)) target.setPointerCapture(event.pointerId)
    return
  }
  const item = items().find((entry) => entry.id === pick)
  if (item && !item.locked && start('move', false, event)) {
    target.setPointerCapture(event.pointerId)
  }
}

function handleHandle(tool: Tool, event: PointerEvent) {
  if (event.button !== 0 || gesture || preview) return
  event.stopPropagation()
  if (start(tool, false, event)) {
    ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
  }
}

let hovered: string | null = null

function handleMove(event: PointerEvent) {
  // A pan whose release never reached the frame stops (no button held).
  if (panning && event.buttons === 0) panning = null
  if (panning) {
    host?.pan(event.clientX - panning.x, event.clientY - panning.y)
    // The frame moves with the pan: the pointer keeps its logical place.
    return
  }
  pointer.x = event.clientX
  pointer.y = event.clientY
  if (gesture) {
    // A button drag whose release never reached the frame ends where it is.
    if (!gesture.modal && (event.buttons & 1) === 0) {
      finish(true)
      return
    }
    apply(event.clientX, event.clientY, event.shiftKey)
    return
  }
  if (preview || !(event.target instanceof HTMLElement) || !layer.value?.contains(event.target)) {
    hovered = null
    return
  }
  const decor = decorAt(event.clientX, event.clientY)
  hovered = decor?.id ?? (productHit(event.clientX, event.clientY) ? PRODUCT_ID : null)
}

function handleUp() {
  panning = null
  if (gesture && !gesture.modal) finish(true)
}

/**
 * The window lost the keyboard (another window, the editor's own panels):
 * its keyup never arrives here, so Space must not stay «held» or every later
 * drag would pan the view instead of moving the element.
 */
function handleBlur() {
  spaceHeld = false
}

/** While G/S/R is active a click anywhere confirms; a right click cancels. */
function handleWindowDown(event: PointerEvent) {
  if (!gesture?.modal) return
  event.preventDefault()
  event.stopPropagation()
  finish(event.button === 0)
}

function handleContextMenu(event: MouseEvent) {
  if (!preview) event.preventDefault()
}

// --- Wheel and keys: the editor's, never the page's (except in preview) ---

function handleWheel(event: WheelEvent) {
  if (!host || preview) return
  event.preventDefault()
  event.stopImmediatePropagation()
  host.wheel({ x: event.clientX, y: event.clientY, deltaY: event.deltaY })
}

const NAVIGATION_KEYS = new Set([
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'PageUp',
  'PageDown',
  'Home',
  'End',
  ' ',
  'Escape',
  'Tab',
])

function handleKeydown(event: KeyboardEvent) {
  if (!host) return
  if (preview && event.key !== 'Escape') return
  if (event.key === ' ' && !preview) {
    spaceHeld = true
    event.preventDefault()
    event.stopImmediatePropagation()
    return
  }
  const used = host.key({
    key: event.key,
    code: event.code,
    ctrlKey: event.ctrlKey,
    metaKey: event.metaKey,
    shiftKey: event.shiftKey,
    altKey: event.altKey,
  })
  if (used || NAVIGATION_KEYS.has(event.key)) {
    event.preventDefault()
    event.stopImmediatePropagation()
  }
}

function handleKeyup(event: KeyboardEvent) {
  if (event.key === ' ') spaceHeld = false
}

// --- Outline, once per frame (direct DOM writes, no Vue state) ---

/** Below this size (logical px at 100 %) the handles would cover the element. */
const COMPACT_PX = 48

function placeDecor(target: HTMLElement | null, item: DecorItem | null) {
  if (!target) return
  const element = item && elementFor(item.id)
  if (!item || !element || preview) {
    target.hidden = true
    return
  }
  const rect = element.getBoundingClientRect()
  target.hidden = false
  target.style.width = `${rect.width}px`
  target.style.height = `${rect.height}px`
  target.style.transform = `translate(${rect.left}px, ${rect.top}px) rotate(${item.rotate}deg)`
  target.style.setProperty('--ax', `${item.anchor.x * 100}%`)
  target.style.setProperty('--ay', `${item.anchor.y * 100}%`)
  target.classList.toggle('is-locked', item.locked)
  // Small on screen: the handles go outside the box, so a press on the element
  // itself always moves it (a handle over its centre would scale it instead).
  target.classList.toggle('is-compact', Math.min(rect.width, rect.height) < COMPACT_PX * uiScale)
}

function placeProduct(show: boolean, selected: boolean) {
  const target = productBox.value
  if (!target) return
  const rect = show ? productRect() : null
  if (!rect) {
    target.hidden = true
    return
  }
  target.hidden = false
  target.classList.toggle('is-selected', selected)
  target.style.width = `${rect.right - rect.left}px`
  target.style.height = `${rect.bottom - rect.top}px`
  target.style.transform = `translate(${rect.left}px, ${rect.top}px)`
}

let raf = 0
function loop() {
  const selected = host?.selected() ?? null
  const editable = !preview && onTarget()
  const productSelected = selected === PRODUCT_ID && editable
  placeDecor(box.value, preview ? null : selectedItem())
  placeDecor(
    hover.value,
    !preview && hovered && hovered !== selected && hovered !== PRODUCT_ID
      ? (items().find((item) => item.id === hovered) ?? null)
      : null,
  )
  placeProduct(editable && (productSelected || hovered === PRODUCT_ID), productSelected)
  syncGizmo(productSelected && !gesture)
  raf = requestAnimationFrame(loop)
}

// --- The API the editor page calls ---

const api: FrameApi = {
  setComposition(key, json) {
    devScene?.overrides.set(key, JSON.parse(json))
  },
  goTo(collection, zone) {
    travelTarget = { collection, zone }
    travel()
  },
  state,
  setFrozen(frozen) {
    document.documentElement.classList.toggle('scene-editor-frozen', frozen)
    // The decor's cursor parallax and drift (experience/sceneMotion.ts).
    if (devScene) devScene.frozen.value = frozen
  },
  setPreview(value) {
    preview = value
    if (value) finish(false)
    document.documentElement.classList.toggle('scene-editor-preview', value)
  },
  setUiScale(scale) {
    uiScale = scale
    document.documentElement.style.setProperty('--editor-ui', String(scale))
  },
  startTool(tool) {
    if (gesture) finish(false)
    return start(tool, true)
  },
  setAxis(axis) {
    if (!gesture?.product || gesture.tool !== 'rotate') return
    gesture.axis = axis
    // The new axis starts from the original rotation.
    host?.setProductLive({ ...gesture.product })
    gesture.pointer = { ...pointer }
  },
  confirm() {
    finish(true)
  },
  cancel() {
    if (!gesture) return false
    finish(false)
    return true
  },
  setGizmo(mode) {
    gizmoMode = mode
    gizmo?.controls.setMode(mode)
    product()?.stage.requestRender()
  },
  sceneRect() {
    const rect = sceneRect()
    return rect ? { left: rect.left, top: rect.top, width: rect.width, height: rect.height } : null
  },
  photoFile() {
    if (!host) return null
    const { collection, zone } = host.target()
    const selector =
      zone === 'carousel'
        ? `.carousel-backdrop[data-collection="${CSS.escape(collection)}"] img`
        : `.ritual-backdrop[data-zone="${zone}"] .backdrop__frame img`
    const image = document.querySelector<HTMLImageElement>(selector)
    if (!image) return null
    const url = image.currentSrc || image.src
    return url ? new URL(url, location.href).pathname : null
  },
}

onMounted(() => {
  window.__sceneFrame = api
  window.addEventListener('pointermove', handleMove, { passive: true })
  window.addEventListener('pointerdown', handleWindowDown, { capture: true })
  window.addEventListener('contextmenu', handleContextMenu)
  window.addEventListener('wheel', handleWheel, { capture: true, passive: false })
  window.addEventListener('keydown', handleKeydown, { capture: true })
  window.addEventListener('keyup', handleKeyup, { capture: true })
  window.addEventListener('blur', handleBlur)
  document.documentElement.classList.add('scene-editor-frame')
  raf = requestAnimationFrame(loop)
  host?.ready(api)
})

onBeforeUnmount(() => {
  finish(false)
  cancelAnimationFrame(raf)
  window.clearTimeout(travelTimer)
  gizmo?.remove()
  gizmo = null
  window.removeEventListener('pointermove', handleMove)
  window.removeEventListener('pointerdown', handleWindowDown, { capture: true })
  window.removeEventListener('contextmenu', handleContextMenu)
  window.removeEventListener('wheel', handleWheel, { capture: true })
  window.removeEventListener('keydown', handleKeydown, { capture: true })
  window.removeEventListener('keyup', handleKeyup, { capture: true })
  window.removeEventListener('blur', handleBlur)
  delete window.__sceneFrame
})
</script>

<template>
  <div
    ref="layer"
    class="frame-agent"
    data-editor="viewport"
    @pointerdown="handleDown"
    @pointerup="handleUp"
    @pointercancel="handleUp"
  >
    <div ref="hover" class="outline outline--hover" hidden />
    <div ref="productBox" class="outline outline--product" data-editor="product-outline" hidden />
    <div ref="box" class="outline" data-editor="selection" hidden>
      <span class="outline__anchor" />
      <span
        class="outline__handle outline__handle--rotate"
        data-editor="rotate"
        title="Rotar (R)"
        @pointerdown="handleHandle('rotate', $event)"
        @pointerup="handleUp"
      />
      <span
        class="outline__handle outline__handle--scale"
        data-editor="scale"
        title="Escalar (S)"
        @pointerdown="handleHandle('scale', $event)"
        @pointerup="handleUp"
      />
    </div>
  </div>
</template>

<style>
/* Global on purpose: this agent only exists in the editor's viewport (dev). */
html.scene-editor-frame {
  --editor-ui: 1;
}

html.scene-editor-preview .frame-agent {
  display: none;
}
</style>

<style scoped>
.frame-agent {
  position: fixed;
  inset: 0;
  z-index: 9000;
  cursor: default;
  touch-action: none;
}

.frame-agent.is-tool {
  cursor: crosshair;
}

.outline {
  position: fixed;
  top: 0;
  left: 0;
  transform-origin: center;
  outline: calc(1.5px * var(--editor-ui)) solid #ff9f1c;
  box-shadow: 0 0 0 calc(1px * var(--editor-ui)) rgb(0 0 0 / 45%);
  pointer-events: none;
}

.outline--hover {
  outline: calc(1px * var(--editor-ui)) dashed rgb(255 255 255 / 55%);
  box-shadow: none;
}

.outline--product {
  transform-origin: 0 0;
  outline: calc(1px * var(--editor-ui)) dashed rgb(255 255 255 / 60%);
  box-shadow: none;
}

.outline--product.is-selected {
  outline: calc(1.5px * var(--editor-ui)) dashed #4fc3f7;
}

.outline.is-locked {
  outline-color: #9aa0a6;
  outline-style: dashed;
}

.outline__anchor {
  position: absolute;
  left: var(--ax);
  top: var(--ay);
  width: calc(7px * var(--editor-ui));
  height: calc(7px * var(--editor-ui));
  translate: -50% -50%;
  border: calc(1.5px * var(--editor-ui)) solid #ff9f1c;
  border-radius: 50%;
  background: #1d1d1d;
}

.outline__handle {
  position: absolute;
  width: calc(11px * var(--editor-ui));
  height: calc(11px * var(--editor-ui));
  border: calc(1.5px * var(--editor-ui)) solid #1d1d1d;
  background: #ff9f1c;
  pointer-events: auto;
}

.outline.is-locked .outline__handle {
  display: none;
}

.outline__handle--scale {
  right: 0;
  bottom: 0;
  translate: 50% 50%;
  cursor: nwse-resize;
}

.outline.is-compact .outline__handle--scale {
  translate: calc(100% + 4px * var(--editor-ui)) calc(100% + 4px * var(--editor-ui));
}

.outline__handle--rotate {
  left: 50%;
  top: calc(-26px * var(--editor-ui));
  translate: -50% 0;
  border-radius: 50%;
  cursor: grab;
}

.outline__handle--rotate::after {
  position: absolute;
  left: 50%;
  top: 100%;
  width: 1px;
  height: calc(14px * var(--editor-ui));
  background: #ff9f1c;
  content: '';
}
</style>
