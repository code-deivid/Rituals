<script setup lang="ts">
/**
 * DEVELOPMENT TOOL — makes the real scene the editor's viewport.
 *
 * A transparent layer over the page catches the pointer: clicks pick the
 * decor element under the cursor (by its real box on screen), drags move it,
 * the corner handle scales it and the top handle rotates it. G, S and R start
 * the same transforms from the keyboard (click or Enter confirms; Escape or
 * right click cancels). The outline is positioned by direct DOM writes, once
 * per frame, never through Vue state.
 */
import { onBeforeUnmount, onMounted, useTemplateRef } from 'vue'
import type { DecorItem } from '@/experience/compositionSchema'
import { LIMITS } from '@/experience/compositionSchema'
import {
  beginGesture,
  cancelGesture,
  commitGesture,
  currentItems,
  editor,
  round,
  selectedItem,
  setLive,
  type Tool,
} from './store'

const box = useTemplateRef<HTMLElement>('box')
const hover = useTemplateRef<HTMLElement>('hover')

interface Gesture {
  tool: Tool
  id: string
  /** Started from the keyboard: follows the pointer without a button. */
  modal: boolean
  pointer: { x: number; y: number }
  centre: { x: number; y: number }
  frame: DOMRect
  start: Pick<DecorItem, 'x' | 'y' | 'size' | 'rotate'>
  before: string | null
}
let gesture: Gesture | null = null
const pointer = { x: innerWidth / 2, y: innerHeight / 2 }

function elementFor(id: string): HTMLElement | null {
  return document.querySelector<HTMLElement>(
    `.ritual-backdrop[data-zone="${editor.zone}"] [data-decor="${CSS.escape(id)}"]`,
  )
}

function frameOf(element: HTMLElement): DOMRect | null {
  return element.closest('.parallax')?.getBoundingClientRect() ?? null
}

/** The element under a point: the smallest box that contains it (petals over branches). */
function hitTest(x: number, y: number): DecorItem | null {
  let best: { item: DecorItem; area: number } | null = null
  for (const item of currentItems()) {
    if (!item.visible) continue
    const element = elementFor(item.id)
    if (!element) continue
    const rect = element.getBoundingClientRect()
    // Into the element's own axes (its image is rotated around the centre).
    const angle = (-item.rotate * Math.PI) / 180
    const dx = x - (rect.left + rect.width / 2)
    const dy = y - (rect.top + rect.height / 2)
    const lx = dx * Math.cos(angle) - dy * Math.sin(angle)
    const ly = dx * Math.sin(angle) + dy * Math.cos(angle)
    if (Math.abs(lx) > rect.width / 2 || Math.abs(ly) > rect.height / 2) continue
    const area = rect.width * rect.height * (item.layer === 'front' ? 0.9 : 1)
    if (!best || area < best.area) best = { item, area }
  }
  return best?.item ?? null
}

function place(target: HTMLElement | null, item: DecorItem | null) {
  if (!target) return
  const element = item && elementFor(item.id)
  if (!item || !element || editor.preview) {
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
}

let hovered: DecorItem | null = null
let frame = 0
function loop() {
  place(box.value, selectedItem())
  place(hover.value, hovered && hovered.id !== editor.selectedId ? hovered : null)
  frame = requestAnimationFrame(loop)
}

function start(tool: Tool, modal: boolean, event?: PointerEvent): boolean {
  const item = selectedItem()
  if (!item || item.locked) return false
  const element = elementFor(item.id)
  const frameRect = element && frameOf(element)
  if (!element || !frameRect) return false
  const rect = element.getBoundingClientRect()
  gesture = {
    tool,
    id: item.id,
    modal,
    pointer: event ? { x: event.clientX, y: event.clientY } : { ...pointer },
    centre: { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 },
    frame: frameRect,
    start: { x: item.x, y: item.y, size: item.size, rotate: item.rotate },
    before: beginGesture(),
  }
  editor.tool = tool
  return true
}

function apply(x: number, y: number, shift: boolean) {
  if (!gesture) return
  const { start, frame, centre } = gesture
  if (gesture.tool === 'move') {
    let dx = x - gesture.pointer.x
    let dy = y - gesture.pointer.y
    // Shift: along one axis only.
    if (shift) {
      if (Math.abs(dx) > Math.abs(dy)) dy = 0
      else dx = 0
    }
    setLive(gesture.id, {
      x: round(start.x + dx / frame.width),
      y: round(start.y + dy / frame.height),
    })
  } else if (gesture.tool === 'scale') {
    const from = Math.hypot(gesture.pointer.x - centre.x, gesture.pointer.y - centre.y) || 1
    const to = Math.hypot(x - centre.x, y - centre.y)
    const [min, max] = LIMITS.size
    setLive(gesture.id, { size: round(Math.min(Math.max(start.size * (to / from), min), max)) })
  } else {
    const from = Math.atan2(gesture.pointer.y - centre.y, gesture.pointer.x - centre.x)
    const to = Math.atan2(y - centre.y, x - centre.x)
    let angle = start.rotate + ((to - from) * 180) / Math.PI
    angle = ((((angle + 180) % 360) + 360) % 360) - 180
    // Shift: steps of 15°.
    if (shift) angle = Math.round(angle / 15) * 15
    setLive(gesture.id, { rotate: Math.round(angle * 10) / 10 })
  }
}

function finish(commit: boolean) {
  if (!gesture) return
  if (commit) commitGesture(gesture.before)
  else cancelGesture(gesture.before)
  gesture = null
  editor.tool = null
}

// --- Pointer on the viewport ---

function handleDown(event: PointerEvent) {
  if (gesture?.modal) return // the window handler confirms or cancels
  if (event.button !== 0) return
  const item = hitTest(event.clientX, event.clientY)
  editor.selectedId = item?.id ?? null
  if (item && !item.locked && start('move', false, event)) {
    ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
  }
}

function handleHandle(tool: Tool, event: PointerEvent) {
  if (event.button !== 0 || gesture) return
  event.stopPropagation()
  if (start(tool, false, event)) {
    ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
  }
}

function handleMove(event: PointerEvent) {
  pointer.x = event.clientX
  pointer.y = event.clientY
  if (gesture) apply(event.clientX, event.clientY, event.shiftKey)
  else if (event.target instanceof HTMLElement && event.target.closest('.viewport')) {
    hovered = hitTest(event.clientX, event.clientY)
  } else hovered = null
}

function handleUp() {
  if (gesture && !gesture.modal) finish(true)
}

/** While G/S/R is active a click anywhere confirms; a right click cancels. */
function handleWindowDown(event: PointerEvent) {
  if (!gesture?.modal) return
  event.preventDefault()
  event.stopPropagation()
  finish(event.button === 0)
}

function handleContextMenu(event: MouseEvent) {
  if (editor.tool) event.preventDefault()
}

defineExpose({
  /** G, S, R from the keyboard. */
  startModal(tool: Tool) {
    if (gesture) finish(false)
    return start(tool, true)
  },
  confirm() {
    finish(true)
  },
  cancel() {
    if (!gesture) return false
    finish(false)
    return true
  },
})

onMounted(() => {
  window.addEventListener('pointermove', handleMove, { passive: true })
  window.addEventListener('pointerdown', handleWindowDown, { capture: true })
  window.addEventListener('contextmenu', handleContextMenu)
  frame = requestAnimationFrame(loop)
})

onBeforeUnmount(() => {
  finish(false)
  cancelAnimationFrame(frame)
  window.removeEventListener('pointermove', handleMove)
  window.removeEventListener('pointerdown', handleWindowDown, { capture: true })
  window.removeEventListener('contextmenu', handleContextMenu)
})
</script>

<template>
  <div
    class="viewport"
    :class="{ 'is-tool': editor.tool }"
    data-editor="viewport"
    @pointerdown="handleDown"
    @pointerup="handleUp"
    @pointercancel="handleUp"
  >
    <div ref="hover" class="outline outline--hover" hidden />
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

<style scoped>
.viewport {
  position: fixed;
  inset: 0;
  z-index: 9000;
  cursor: default;
}

.viewport.is-tool {
  cursor: crosshair;
}

.outline {
  position: fixed;
  top: 0;
  left: 0;
  transform-origin: center;
  outline: 1.5px solid #ff9f1c;
  box-shadow: 0 0 0 1px rgb(0 0 0 / 45%);
  pointer-events: none;
}

.outline--hover {
  outline: 1px dashed rgb(255 255 255 / 55%);
  box-shadow: none;
}

.outline.is-locked {
  outline-color: #9aa0a6;
  outline-style: dashed;
}

.outline__anchor {
  position: absolute;
  left: var(--ax);
  top: var(--ay);
  width: 7px;
  height: 7px;
  margin: -3.5px 0 0 -3.5px;
  border: 1.5px solid #ff9f1c;
  border-radius: 50%;
  background: #1d1d1d;
}

.outline__handle {
  position: absolute;
  width: 11px;
  height: 11px;
  border: 1.5px solid #1d1d1d;
  background: #ff9f1c;
  pointer-events: auto;
}

.outline.is-locked .outline__handle {
  display: none;
}

.outline__handle--scale {
  right: -6px;
  bottom: -6px;
  cursor: nwse-resize;
}

.outline__handle--rotate {
  left: 50%;
  top: -26px;
  margin-left: -6px;
  border-radius: 50%;
  cursor: grab;
}

.outline__handle--rotate::after {
  position: absolute;
  left: 4px;
  top: 10px;
  width: 1px;
  height: 14px;
  background: #ff9f1c;
  content: '';
}
</style>
