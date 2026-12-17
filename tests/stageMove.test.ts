// @vitest-environment jsdom
/**
 * Regression tests: moving elements directly on the Scene Editor's stage.
 *
 * The stage once refused to move elements that were not locked:
 * - the 3D product took the press of an element behind it even when that
 *   element was the selection (a new element is placed at the centre of the
 *   screen, on the product, behind it: it could not be dragged at all);
 * - Space released while the frame had lost the focus stayed «held», so every
 *   later drag panned the view instead of moving the element;
 * - a release outside the frame left the drag running without a button;
 * - with the parallax running the element did not follow the pointer 1:1.
 *
 * FrameAgent is mounted for real (with a stand-in editor page) and driven with
 * pointer events; the hit rules are checked as pure functions. Nothing is saved.
 */
import { mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { provideExperienceNavigation } from '@/composables/useExperienceNavigation'
import type { DecorItem } from '@/experience/compositionSchema'
import { devScene } from '@/experience/sceneComposition'
import FrameAgent from '@/editor/FrameAgent.vue'
import { PRODUCT_ID, type HostApi } from '@/editor/protocol'
import { addAsset, currentItems, editor, setLive, update } from '@/editor/store'
import mobilePictures from '@/data/mobilePictures.json'
import { libraryAsset, openScene, startEmpty, workingComposition } from './support/editorScene'
import { pointInBox, stagePick } from '@/editor/stageHit'

describe('stage hit rules', () => {
  const back = { id: 'back', layer: 'back' as const }
  const front = { id: 'front', layer: 'front' as const }

  it('the selected element keeps the press over the product and over other elements', () => {
    expect(stagePick({ selected: back, decor: back, onProduct: true })).toBe('back')
    // A smaller element on top of the selection does not steal its drag either.
    expect(stagePick({ selected: back, decor: front, onProduct: true })).toBe('back')
    expect(stagePick({ selected: back, decor: null, onProduct: false })).toBe('back')
  })

  it('without a selection under the pointer the usual order holds', () => {
    expect(stagePick({ selected: null, decor: back, onProduct: true })).toBe(PRODUCT_ID)
    expect(stagePick({ selected: null, decor: front, onProduct: true })).toBe('front')
    expect(stagePick({ selected: null, decor: back, onProduct: false })).toBe('back')
    expect(stagePick({ selected: null, decor: null, onProduct: true })).toBe(PRODUCT_ID)
    expect(stagePick({ selected: null, decor: null, onProduct: false })).toBeNull()
  })

  it('hit-tests a turned element in its own axes', () => {
    const box = { left: 0, top: 0, width: 200, height: 20 }
    expect(pointInBox(box, 0, 190, 10)).toBe(true)
    expect(pointInBox(box, 0, 100, 40)).toBe(false)
    // Turned 90°: the long side is now vertical.
    expect(pointInBox(box, 90, 100, 90)).toBe(true)
    expect(pointInBox(box, 90, 190, 10)).toBe(false)
  })
})

// --- FrameAgent, mounted with a stand-in editor page ---

function decor(id: string, patch: Partial<DecorItem> = {}): DecorItem {
  return {
    id,
    name: id,
    asset: { src: `/scenes/x/${id}.webp`, width: 100, height: 100 },
    x: 0.5,
    y: 0.5,
    size: 0.1,
    rotate: 0,
    flip: false,
    anchor: { x: 0.5, y: 0.5 },
    depth: 0,
    parallax: { x: 1, y: 1 },
    layer: 'back',
    order: 1,
    opacity: 1,
    blur: 0,
    light: 1,
    shadow: null,
    drift: null,
    visible: true,
    locked: false,
    ...patch,
  }
}

interface Stage {
  wrapper: VueWrapper
  items: DecorItem[]
  host: HostApi & { selection: string | null; panned: number; commits: number }
  layer: HTMLElement
}

const FRAME = { left: 0, top: 0, width: 1000, height: 500 }

// jsdom has no CSS.escape (the agent's selectors use it); plain ids need none.
const css = globalThis as { CSS?: { escape?: unknown } }
if (!css.CSS?.escape) css.CSS = { escape: (value: string) => value.replace(/["\\]/g, '\\$&') }

/** Places a decor element's DOM box (the scene draws it; jsdom has no layout). */
function placeBox(
  element: Element,
  box: { left: number; top: number; width: number; height: number },
) {
  element.getBoundingClientRect = () =>
    ({
      ...box,
      x: box.left,
      y: box.top,
      right: box.left + box.width,
      bottom: box.top + box.height,
      toJSON: () => box,
    }) satisfies DOMRect
}

function mountStage(items: DecorItem[]): Stage {
  // The zone's decor, as ParallaxScene draws it.
  const zone = document.createElement('div')
  zone.className = 'ritual-backdrop'
  zone.dataset.zone = 'closing'
  const parallax = document.createElement('div')
  parallax.className = 'parallax'
  placeBox(parallax, FRAME)
  zone.append(parallax)
  for (const item of items) {
    const element = document.createElement('div')
    element.dataset.decor = item.id
    parallax.append(element)
  }
  document.body.append(zone)
  const host = {
    selection: null as string | null,
    panned: 0,
    commits: 0,
    ready: vi.fn(),
    items: () => items,
    target: () => ({ collection: 'mehr', zone: 'closing' as const }),
    selected: () => host.selection,
    select: (id: string | null) => {
      host.selection = id
    },
    setTool: vi.fn(),
    begin: () => 'before',
    commit: () => {
      host.commits++
    },
    cancel: vi.fn(),
    setLive: (id: string, patch: Partial<DecorItem>) => {
      const item = items.find((entry) => entry.id === id)
      if (item && !item.locked) Object.assign(item, patch)
    },
    productTransform: () => ({ x: 0, y: 0, z: 0, scale: 1, rotateX: 0, rotateY: 0, rotateZ: 0 }),
    setProductLive: vi.fn(),
    key: () => false,
    wheel: vi.fn(),
    pan: () => {
      host.panned++
    },
    notify: vi.fn(),
  }
  ;(window as unknown as { __sceneEditorHost: HostApi }).__sceneEditorHost = host
  // The site provides its navigation; the agent reads it.
  const Site = defineComponent({
    setup() {
      provideExperienceNavigation()
      return () => h(FrameAgent)
    },
  })
  const wrapper = mount(Site, { attachTo: document.body })
  const layer = wrapper.find<HTMLElement>('[data-editor="viewport"]').element
  return { wrapper, items, host, layer }
}

/** The stage's element `index` (fails the test if it is missing). */
function at(stage: Stage, index: number): DecorItem {
  const item = stage.items[index]
  if (!item) throw new Error(`no element ${index}`)
  return item
}

function pointer(type: string, x: number, y: number, init: MouseEventInit = {}) {
  const event = new MouseEvent(type, {
    bubbles: true,
    cancelable: true,
    clientX: x,
    clientY: y,
    ...init,
  })
  Object.defineProperty(event, 'pointerId', { value: 1 })
  return event
}

/** Press at (x, y), move by (dx, dy) in steps, release (unless `release` is false). */
function drag(stage: Stage, x: number, y: number, dx: number, dy: number, release = true) {
  stage.layer.dispatchEvent(pointer('pointerdown', x, y, { button: 0, buttons: 1 }))
  for (let step = 1; step <= 4; step++) {
    window.dispatchEvent(
      pointer('pointermove', x + (dx * step) / 4, y + (dy * step) / 4, { buttons: 1 }),
    )
  }
  if (release)
    stage.layer.dispatchEvent(pointer('pointerup', x + dx, y + dy, { button: 0, buttons: 0 }))
}

describe('moving elements on the stage (FrameAgent)', () => {
  let parent: PropertyDescriptor | undefined
  let stage: Stage | null = null

  beforeEach(() => {
    // The agent runs inside the editor's iframe: its parent is the editor page.
    parent = Object.getOwnPropertyDescriptor(window, 'parent')
    Object.defineProperty(window, 'parent', {
      configurable: true,
      value: { __sceneEditorHost: undefined },
    })
    HTMLElement.prototype.setPointerCapture = () => {}
    // The stand-in host is read from the parent when the agent is set up.
    Object.defineProperty(window.parent, '__sceneEditorHost', {
      configurable: true,
      get: () => (window as unknown as { __sceneEditorHost: HostApi }).__sceneEditorHost,
    })
  })

  afterEach(() => {
    stage?.wrapper.unmount()
    stage = null
    document.body.innerHTML = ''
    if (parent) Object.defineProperty(window, 'parent', parent)
    if (devScene) devScene.held.value = false
  })

  function setup(
    items: DecorItem[],
    boxes: Record<string, { left: number; top: number; width: number; height: number }>,
  ) {
    stage = mountStage(items)
    for (const [id, box] of Object.entries(boxes)) {
      const element = document.querySelector(`[data-decor="${id}"]`)
      if (element) placeBox(element, box)
    }
    return stage
  }

  it('drags an element horizontally and vertically, following the pointer', () => {
    const s = setup([decor('vase', { x: 0.3, y: 0.6 })], {
      vase: { left: 250, top: 250, width: 100, height: 100 },
    })
    drag(s, 300, 300, 100, 0)
    expect(s.host.selection).toBe('vase')
    expect(s.items[0]).toMatchObject({ x: 0.4, y: 0.6 })
    drag(s, 300, 300, 0, 50)
    expect(s.items[0]).toMatchObject({ x: 0.4, y: 0.7 })
    expect(s.host.commits).toBe(2)
  })

  it('a selected element (depth 0, any parallax) is dragged even under a smaller element on top', () => {
    const s = setup(
      [decor('tray', { depth: 0, parallax: { x: 0, y: 0 } }), decor('petal', { layer: 'front' })],
      {
        tray: { left: 200, top: 200, width: 200, height: 200 },
        petal: { left: 290, top: 290, width: 20, height: 20 },
      },
    )
    s.host.select('tray') // chosen in the layer list
    drag(s, 300, 300, 50, 0)
    expect(s.host.selection).toBe('tray')
    expect(at(s, 0).x).toBeCloseTo(0.55)
    expect(at(s, 1).x).toBe(0.5)
  })

  it('without a selection the smallest element under the pointer is taken', () => {
    const s = setup([decor('tray'), decor('petal', { layer: 'front' })], {
      tray: { left: 200, top: 200, width: 200, height: 200 },
      petal: { left: 290, top: 290, width: 20, height: 20 },
    })
    drag(s, 300, 300, 50, 0)
    expect(s.host.selection).toBe('petal')
    expect(at(s, 1).x).toBeCloseTo(0.55)
    expect(at(s, 0).x).toBe(0.5)
  })

  it('a locked element is selected but does not move until it is unlocked', () => {
    const s = setup([decor('vase', { locked: true })], {
      vase: { left: 450, top: 200, width: 100, height: 100 },
    })
    drag(s, 500, 250, 80, 0)
    expect(s.host.selection).toBe('vase')
    expect(at(s, 0).x).toBe(0.5)
    at(s, 0).locked = false
    drag(s, 500, 250, 80, 0)
    expect(at(s, 0).x).toBeCloseTo(0.58)
  })

  it('Space released outside the frame does not stay held (drags move, they do not pan)', () => {
    const s = setup([decor('vase')], { vase: { left: 450, top: 200, width: 100, height: 100 } })
    window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }))
    drag(s, 500, 250, 40, 0) // Space held: this one pans
    expect(s.host.panned).toBeGreaterThan(0)
    expect(at(s, 0).x).toBe(0.5)
    // The focus goes to the editor's panels; the keyup never reaches the frame.
    window.dispatchEvent(new Event('blur'))
    const panned = s.host.panned
    drag(s, 500, 250, 40, 0)
    expect(s.host.panned).toBe(panned)
    expect(at(s, 0).x).toBeCloseTo(0.54)
  })

  it('a drag whose release was missed ends at the next move without a button', () => {
    const s = setup([decor('vase')], { vase: { left: 450, top: 200, width: 100, height: 100 } })
    drag(s, 500, 250, 100, 0, false)
    expect(at(s, 0).x).toBeCloseTo(0.6)
    window.dispatchEvent(pointer('pointermove', 800, 250, { buttons: 0 }))
    expect(at(s, 0).x).toBeCloseTo(0.6)
    expect(s.host.commits).toBe(1)
    window.dispatchEvent(pointer('pointermove', 900, 250, { buttons: 0 }))
    expect(at(s, 0).x).toBeCloseTo(0.6)
  })

  it('holds the cursor parallax while an element is moved (1:1), and releases it after', () => {
    const s = setup([decor('vase', { depth: 40 })], {
      vase: { left: 450, top: 200, width: 100, height: 100 },
    })
    drag(s, 500, 250, 30, 0, false)
    expect(devScene?.held.value).toBe(true)
    s.layer.dispatchEvent(pointer('pointerup', 530, 250, { button: 0, buttons: 0 }))
    expect(devScene?.held.value).toBe(false)
  })
})

describe('the first move on a phone that inherits its elements (store)', () => {
  // Scenes whose phone draws its own calibrated mobile.webp: the inherited list
  // is converted to the picture's coordinates when the phone gets its own copy.
  const scenes = [
    ['amsterdam', 'properties'],
    ['karma', 'properties'],
    ['mehr', 'properties'],
  ] as const

  it('the calibrated pictures are the ones these cases exercise', () => {
    expect(Object.keys(mobilePictures.pictures).length).toBeGreaterThanOrEqual(3)
  })

  for (const [collection, zone] of scenes) {
    it(`moves an element on the phone in ${collection} · ${zone} (no clone error, other screens kept)`, () => {
      openScene(collection, zone, 'desktop-1440')
      startEmpty()
      addAsset(libraryAsset(collection), { x: 0.4, y: 0.6, size: 0.1 })
      const id = editor.selectedId
      if (!id) throw new Error('not added')
      // As in a saved file where tablet and phone inherit from desktop.
      workingComposition().breakpoints.tablet = null
      workingComposition().breakpoints.mobile = null
      const desktop = JSON.stringify(workingComposition().breakpoints.desktop)
      openScene(collection, zone, 'mobile-390')
      expect(workingComposition().breakpoints.mobile).toBeNull()
      const start = currentItems().find((item) => item.id === id)
      if (!start) throw new Error('not inherited')
      const { x, y } = start
      // A stage drag: live changes, then the same through the properties panel.
      expect(() => {
        setLive(id, { x: x + 0.05 })
      }).not.toThrow()
      expect(currentItems().find((item) => item.id === id)?.x).toBeCloseTo(x + 0.05)
      update(id, { y: y + 0.05 })
      expect(currentItems().find((item) => item.id === id)?.y).toBeCloseTo(y + 0.05)
      expect(workingComposition().breakpoints.mobile).not.toBeNull()
      expect(JSON.stringify(workingComposition().breakpoints.desktop)).toBe(desktop)
      expect(workingComposition().breakpoints.tablet).toBeNull()
    })
  }
})
