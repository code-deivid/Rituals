// @vitest-environment jsdom
/**
 * Regression: an empty composition is a normal state of the Scene Editor.
 *
 * The five collections integrated without decor (Amsterdam, Mehr, Hammam,
 * Jing, Karma) started with no element in any zone. Adding the first one
 * failed because the editor measured the photograph on the decor layer, which
 * is only rendered once the scene has an element. These tests drive the real
 * editor store on empty scenes of every zone and breakpoint (emptied in
 * memory: the user decorates the files meanwhile), and pin the frame the
 * editor measures to the one every zone renders.
 */
import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  itemsFor,
  serializeComposition,
  validateComposition,
  type CompositionZone,
} from '@/experience/compositionSchema'
import {
  addAsset,
  capabilities,
  currentItems,
  editor,
  importFile,
  isDirty,
  redo,
  remove,
  undo,
  writeDrafts,
} from '@/editor/store'
import {
  forgetWorkingCopies,
  libraryAsset,
  openScene,
  root,
  startEmpty,
  workingComposition,
} from './support/editorScene'

const NEW_COLLECTIONS = ['amsterdam', 'mehr', 'hammam', 'jing', 'karma'] as const
const ZONES: CompositionZone[] = ['ingredients', 'properties', 'closing']
/** One preset per breakpoint: desktop, tablet, mobile. */
const VIEWPORT_IDS = ['desktop-1440', 'tablet', 'mobile-390']
const AT = { x: 0.5, y: 0.5, size: 0.1 }

const read = (path: string) => readFileSync(`${root}${path}`, 'utf8')

/** Opens a scene and empties its working copy, as if its file had no element. */
function openEmpty(collection: string, zone: CompositionZone, viewport = 'desktop-1440') {
  openScene(collection, zone, viewport)
  return startEmpty()
}

beforeEach(() => {
  localStorage.clear()
  forgetWorkingCopies()
})

afterEach(() => {
  localStorage.clear()
})

describe('Scene Editor: empty compositions', () => {
  for (const collection of NEW_COLLECTIONS) {
    for (const zone of ZONES) {
      for (const viewport of VIEWPORT_IDS) {
        it(`${collection}/${zone} on ${viewport}: first element, delete, add again, undo and redo`, () => {
          openEmpty(collection, zone, viewport)
          const asset = libraryAsset(collection)
          expect(capabilities().decor).toBe(true)
          expect(currentItems()).toEqual([])

          // The first element: added, selected, with a valid id and order.
          addAsset(asset, AT)
          const [first] = currentItems()
          expect(currentItems()).toHaveLength(1)
          expect(editor.selectedId).toBe(first?.id)
          expect(first?.id).toMatch(/^[a-z0-9-]+$/)
          expect(first?.order).toBe(1)
          expect(first?.asset.src).toBe(asset.src)

          // Undo and redo of the first element.
          undo()
          expect(currentItems()).toEqual([])
          expect(editor.selectedId).toBeNull()
          redo()
          expect(currentItems().map((item) => item.id)).toEqual([first?.id])

          // Deleting the only element leaves a valid empty scene...
          remove(first?.id)
          expect(currentItems()).toEqual([])
          expect(editor.selectedId).toBeNull()
          expect(validateComposition(workingComposition()).ok).toBe(true)

          // ...that accepts elements again, with the same id (it is free).
          addAsset(asset, AT)
          addAsset(asset, AT)
          const ids = currentItems().map((item) => item.id)
          expect(ids).toHaveLength(2)
          expect(new Set(ids).size).toBe(2)
          expect(ids[0]).toBe(first?.id)
          expect(currentItems().map((item) => item.order)).toEqual([1, 2])
        })
      }
    }
  }

  it('a scene emptied again is empty on every screen, and undo leaves no draft', () => {
    openEmpty('karma', 'properties')
    addAsset(libraryAsset('karma'), AT)
    remove()
    // The other screen classes got their own (empty) list when desktop changed:
    // nothing reaches them, nothing is inherited.
    const scene = workingComposition()
    for (const target of ['desktop', 'tablet', 'mobile'] as const) {
      expect(itemsFor(scene, target)).toEqual([])
    }
    expect(validateComposition(scene).ok).toBe(true)
    undo()
    undo()
    writeDrafts()
    expect(isDirty()).toBe(false)
    expect(localStorage.getItem('rituals.sceneEditor.v1.draft.karma/properties')).toBeNull()
  })

  it('a draft that started empty is recovered with its first element after a reload', () => {
    openEmpty('hammam', 'closing')
    addAsset(libraryAsset('hammam'), AT)
    const id = currentItems()[0]?.id
    writeDrafts()
    expect(localStorage.getItem('rituals.sceneEditor.v1.draft.hammam/closing')).toContain(id)

    // A reload: the working copies are gone, the draft is read again.
    forgetWorkingCopies()
    openScene('hammam', 'closing')
    expect(currentItems().map((item) => item.id)).toEqual([id])
  })

  it('an empty composition is valid to save and reads back as it was written', () => {
    for (const collection of NEW_COLLECTIONS) {
      for (const zone of ZONES) {
        const empty = openEmpty(collection, zone)
        const text = serializeComposition(empty)
        const result = validateComposition(JSON.parse(text))
        expect(result.ok, `${collection}/${zone}`).toBe(true)
        if (result.ok) expect(serializeComposition(result.value)).toBe(text)
      }
    }
  })

  it('imports a JSON with zero elements, keeping its background', async () => {
    openScene('mehr', 'ingredients')
    const file = JSON.parse(read('src/data/scenes/mehr/ingredients.json')) as Record<
      string,
      unknown
    >
    const empty = serializeComposition({
      ...(file as unknown as ReturnType<typeof workingComposition>),
      breakpoints: { desktop: [], tablet: null, mobile: null },
    })
    addAsset(libraryAsset('mehr'), AT)
    await importFile(new File([empty], 'mehr-ingredients.json', { type: 'application/json' }))
    expect(currentItems()).toEqual([])
    expect(workingComposition().background).toEqual(file.background)
    expect(serializeComposition(workingComposition())).toBe(empty)
    // And it can be decorated straight away.
    addAsset(libraryAsset('mehr'), AT)
    expect(currentItems()).toHaveLength(1)
  })

  it('switching between a decorated and an empty scene keeps each one its own', () => {
    openScene('sakura', 'properties')
    const decorated = currentItems().length
    expect(decorated).toBeGreaterThan(0)
    openEmpty('karma', 'properties')
    expect(currentItems()).toEqual([])
    addAsset(libraryAsset('karma'), AT)
    openScene('sakura', 'properties')
    expect(currentItems()).toHaveLength(decorated)
    openScene('karma', 'properties')
    expect(currentItems()).toHaveLength(1)
    openEmpty('karma', 'closing')
    expect(currentItems()).toEqual([])
  })

  it('an element added on mobile gives mobile its own list; desktop stays empty', () => {
    openEmpty('karma', 'closing', 'mobile-390')
    addAsset(libraryAsset('karma'), AT)
    const scene = workingComposition()
    expect(itemsFor(scene, 'mobile')).toHaveLength(1)
    expect(itemsFor(scene, 'desktop')).toEqual([])
    // Deleting it leaves an own empty list, not the desktop one inherited.
    remove()
    expect(scene.breakpoints.mobile).toEqual([])
    expect(itemsFor(scene, 'mobile')).toEqual([])
  })
})

describe('Scene Editor: the photograph is measured on a frame every zone renders', () => {
  it('the editor measures SceneBackdrop’s frame, not the decor layer', () => {
    const agent = read('src/editor/FrameAgent.vue')
    const body = agent.slice(agent.indexOf('function sceneRect'), agent.indexOf('function decorAt'))
    expect(body).toContain('.ritual-backdrop[data-zone="${zone}"] .backdrop__frame')
    // The decor layer only exists when the scene has elements.
    expect(body).not.toContain('.parallax')
  })

  it('SceneBackdrop is drawn in every zone, with or without decor', () => {
    const scene = read('src/scenes/RitualScene.vue')
    const backdrop = scene.slice(
      scene.indexOf('class="ritual-backdrop"'),
      scene.indexOf('<ParallaxScene'),
    )
    expect(backdrop).toContain('<SceneBackdrop')
    expect(backdrop).not.toContain('v-if')
    expect(scene).toMatch(/<ParallaxScene\s+v-if="entry\.decorBack\.length"/)
    expect(read('src/components/experience/SceneBackdrop.vue')).toMatch(
      /<template>\s*<div class="backdrop__frame" :style="frameStyle">/,
    )
  })
})
