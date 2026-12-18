// @vitest-environment jsdom
/**
 * Decor shadows shift on both axes: `offsetX` (+ right, fraction of the
 * element's width) and `offsetY` (+ down, fraction of its height).
 *
 * Files written before `offsetY` existed have no such field: they are read as
 * a vertical shift of 0 (how they were always drawn) and written back byte for
 * byte, so the user's compositions keep exactly their look.
 */
import { readdirSync, readFileSync } from 'node:fs'
import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it } from 'vitest'
import ParallaxScene from '@/components/experience/ParallaxScene.vue'
import DecorProperties from '@/editor/DecorProperties.vue'
import {
  addAsset,
  copyBreakpointFrom,
  currentItems,
  defaultShadow,
  duplicate,
  editor,
  importFile,
  redo,
  undo,
  update,
  writeDrafts,
} from '@/editor/store'
import {
  BREAKPOINTS,
  itemsFor,
  serializeComposition,
  shadowOffsets,
  validateComposition,
  type DecorItem,
  type SceneComposition,
} from '@/experience/compositionSchema'
import { resolveItems } from '@/experience/parallax'
import {
  forgetWorkingCopies,
  libraryAsset,
  openScene,
  root,
  startEmpty,
  workingComposition,
} from './support/editorScene'

const read = (path: string) => readFileSync(`${root}${path}`, 'utf8')

/** Every composition file of the project, with its text. */
function projectFiles(): { path: string; text: string }[] {
  const files: { path: string; text: string }[] = []
  for (const collection of readdirSync(`${root}src/data/scenes`)) {
    for (const name of readdirSync(`${root}src/data/scenes/${collection}`)) {
      if (!name.endsWith('.json')) continue
      const path = `src/data/scenes/${collection}/${name}`
      files.push({ path, text: read(path) })
    }
  }
  return files
}

function shadowedItems(composition: SceneComposition): DecorItem[] {
  return BREAKPOINTS.flatMap((breakpoint) => composition.breakpoints[breakpoint] ?? []).filter(
    (item) => item.shadow,
  )
}

/** Opens a scene with its working copy emptied (the files are never touched). */
function open(
  collection: string,
  zone: 'ingredients' | 'properties' | 'closing',
  viewport: string,
) {
  openScene(collection, zone, viewport)
  if (viewport === 'desktop-1440') startEmpty()
}

const composition = workingComposition

/** A new element with a contact shadow, selected. */
function shadowedElement(): DecorItem {
  addAsset(libraryAsset(editor.collection), { x: 0.5, y: 0.6, size: 0.12 })
  const id = editor.selectedId ?? ''
  update(id, { shadow: defaultShadow() })
  const item = currentItems().find((entry) => entry.id === id)
  if (!item?.shadow) throw new Error('no shadow')
  return item
}

beforeEach(() => {
  localStorage.clear()
  forgetWorkingCopies()
})

describe('decor shadows: backwards compatibility', () => {
  const files = projectFiles()

  it('a file written before offsetY existed keeps having shadows without it', () => {
    // The user has since added vertical shifts to their own files (an artistic
    // choice), so the older format is rebuilt from them: every `offsetY`
    // removed, as files were written before it existed.
    const sources = files.filter(({ text }) => text.includes('"offsetY"'))
    expect(sources.length).toBeGreaterThan(0)
    for (const { path, text } of sources) {
      const legacyText = text.replace(/,\s*"offsetY": -?[\d.e-]+/g, '')
      expect(legacyText, path).not.toContain('offsetY')
      const result = validateComposition(JSON.parse(legacyText))
      expect(result.ok, path).toBe(true)
      if (!result.ok) continue
      const items = shadowedItems(result.value)
      expect(items.length, path).toBeGreaterThan(0)
      for (const item of items) expect(item.shadow).not.toHaveProperty('offsetY')
      // Written back byte for byte, still without the field.
      expect(serializeComposition(result.value), path).toBe(legacyText)
      // Drawn with a vertical shift of 0, as it always was.
      for (const breakpoint of BREAKPOINTS) {
        for (const layer of ['back', 'front'] as const) {
          for (const resolved of resolveItems(itemsFor(result.value, breakpoint), layer)) {
            if (resolved.shadow) expect(resolved.shadow.offsetY).toBe(0)
          }
        }
      }
    }
  })

  it('every composition file is read and written back byte for byte', () => {
    for (const { path, text } of files) {
      const result = validateComposition(JSON.parse(text))
      expect(result.ok, path).toBe(true)
      if (result.ok) expect(serializeComposition(result.value), path).toBe(text)
    }
  })

  it('a shadow keeps its shifts: the vertical one is 0 when the file has none', () => {
    for (const { path, text } of files) {
      const raw = JSON.parse(text) as SceneComposition
      for (const breakpoint of BREAKPOINTS) {
        const items = itemsFor(raw, breakpoint)
        for (const item of items) {
          if (!item.shadow) continue
          expect(shadowOffsets(item.shadow)).toEqual({
            x: item.shadow.offsetX,
            y: item.shadow.offsetY ?? 0,
          })
        }
        // The site draws the raw files: the resolved shadow carries both shifts.
        for (const layer of ['back', 'front'] as const) {
          for (const resolved of resolveItems(items, layer)) {
            const own = items.find((item) => item.id === resolved.id)?.shadow
            if (!resolved.shadow || !own) continue
            expect(resolved.shadow.offsetX, `${path}/${resolved.id}`).toBe(own.offsetX)
            expect(resolved.shadow.offsetY, `${path}/${resolved.id}`).toBe(own.offsetY ?? 0)
          }
        }
      }
    }
  })
})

describe('decor shadows: validation', () => {
  const base = JSON.parse(read('src/data/scenes/karma/closing.json')) as SceneComposition
  const withShadow = (shadow: unknown) => ({
    ...base,
    breakpoints: {
      desktop: [
        {
          id: 'prueba',
          name: 'prueba',
          asset: libraryAsset('karma'),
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
          shadow,
          drift: null,
          visible: true,
          locked: false,
        },
      ],
      tablet: null,
      mobile: null,
    },
  })

  it.each([
    [0.2, 0.15],
    [-0.2, -0.15],
    [0, 0],
    [0.3, -0.3],
  ])('accepts offsetX %s with offsetY %s', (x, y) => {
    const shadow = { width: 1, height: 0.2, opacity: 0.4, offsetX: x, offsetY: y }
    const result = validateComposition(withShadow(shadow))
    expect(result.ok).toBe(true)
    if (result.ok) expect(result.value.breakpoints.desktop[0]?.shadow).toEqual(shadow)
  })

  it('rejects a vertical shift that is out of range or not a number', () => {
    for (const offsetY of [3, -3, 'abajo', Number.NaN]) {
      const shadow = { width: 1, height: 0.2, opacity: 0.4, offsetX: 0, offsetY }
      expect(validateComposition(withShadow(shadow)).ok, String(offsetY)).toBe(false)
    }
  })
})

describe('decor shadows: drawing', () => {
  it('ParallaxScene shifts the shadow on both axes (and 0 when the file has none)', () => {
    const item = itemsFor(
      JSON.parse(read('src/data/scenes/sakura/properties.json')) as SceneComposition,
      'desktop',
    ).find((entry) => entry.shadow && entry.layer === 'back' && entry.visible)
    if (!item?.shadow) throw new Error('sakura/properties has no shadow')
    const draw = (shadow: DecorItem['shadow']) =>
      mount(ParallaxScene, {
        props: {
          items: resolveItems([{ ...item, shadow }], 'back'),
          rect: { left: 0, top: 0, width: 1000, height: 600 },
          zone: 0,
        },
      })
        .get('[data-decor]')
        .attributes('style')

    const legacy = draw(item.shadow)
    expect(legacy).toContain(`--sx: ${item.shadow.offsetX}`)
    expect(legacy).toContain('--sy: 0')
    const diagonal = draw({ ...item.shadow, offsetX: -0.2, offsetY: 0.12 })
    expect(diagonal).toContain('--sx: -0.2')
    expect(diagonal).toContain('--sy: 0.12')
  })
})

describe('decor shadows: Scene Editor', () => {
  it('two independent controls, X and Y, change the shadow', async () => {
    open('karma', 'closing', 'desktop-1440')
    const item = shadowedElement()
    const wrapper = mount(DecorProperties, { props: { item } })
    const x = wrapper.get('input[aria-label="Desplazamiento X (valor)"]')
    const y = wrapper.get('input[aria-label="Desplazamiento Y (valor)"]')
    expect(wrapper.find('input[aria-label="Desplazamiento (valor)"]').exists()).toBe(false)

    for (const [dx, dy] of [
      [0, -0.2], // up
      [0, 0.2], // down
      [-0.25, 0], // left
      [0.25, 0], // right
      [0.15, 0.1], // diagonal
    ]) {
      await x.setValue(String(dx))
      await y.setValue(String(dy))
      const shadow = currentItems().find((entry) => entry.id === item.id)?.shadow
      expect(shadow && shadowOffsets(shadow)).toEqual({ x: dx, y: dy })
      // The element itself does not move.
      expect(currentItems().find((entry) => entry.id === item.id)?.x).toBe(item.x)
    }
  })

  it('an old shadow edited on X keeps no offsetY; editing Y adds it', () => {
    open('karma', 'closing', 'desktop-1440')
    const item = shadowedElement()
    const legacy = { width: 0.9, height: 0.2, opacity: 0.35, offsetX: 0 }
    update(item.id, { shadow: legacy })
    update(item.id, { shadow: { ...legacy, offsetX: 0.1 } })
    expect(currentItems()[0]?.shadow).not.toHaveProperty('offsetY')
    update(item.id, { shadow: { ...legacy, offsetX: 0.1, offsetY: -0.05 } })
    expect(currentItems()[0]?.shadow).toEqual({ ...legacy, offsetX: 0.1, offsetY: -0.05 })
  })

  it('undo and redo restore the vertical shift', () => {
    open('mehr', 'properties', 'desktop-1440')
    const item = shadowedElement()
    const shadow = item.shadow ?? defaultShadow()
    update(item.id, { shadow: { ...shadow, offsetY: 0.2 } }, 'sy-a')
    update(item.id, { shadow: { ...shadow, offsetY: 0.2, offsetX: -0.3 } }, 'sx-b')
    undo()
    expect(currentItems()[0]?.shadow).toMatchObject({ offsetX: shadow.offsetX, offsetY: 0.2 })
    undo()
    expect(currentItems()[0]?.shadow?.offsetY).toBe(0)
    redo()
    redo()
    expect(currentItems()[0]?.shadow).toMatchObject({ offsetX: -0.3, offsetY: 0.2 })
  })

  it('a duplicate keeps both shifts', () => {
    open('hammam', 'closing', 'desktop-1440')
    const item = shadowedElement()
    update(item.id, { shadow: { ...defaultShadow(), offsetX: 0.12, offsetY: -0.08 } })
    duplicate(item.id)
    const [first, copy] = currentItems()
    expect(copy?.id).not.toBe(first?.id)
    expect(copy?.shadow).toEqual(first?.shadow)
  })

  it('desktop, tablet and mobile keep their own shifts', () => {
    open('jing', 'closing', 'desktop-1440')
    const item = shadowedElement()
    update(item.id, { shadow: { ...defaultShadow(), offsetY: 0.1 } })
    // Screen classes are independent: the element reaches tablet and mobile
    // only through an explicit copy, never by inheritance.
    open('jing', 'closing', 'tablet')
    expect(currentItems().some((entry) => entry.id === item.id)).toBe(false)
    copyBreakpointFrom('desktop')
    update(item.id, { shadow: { ...defaultShadow(), offsetY: -0.1 } })
    open('jing', 'closing', 'mobile-390')
    copyBreakpointFrom('desktop')
    update(item.id, { shadow: { ...defaultShadow(), offsetX: 0.2, offsetY: 0.3 } })
    const scene = composition()
    expect(itemsFor(scene, 'desktop')[0]?.shadow?.offsetY).toBe(0.1)
    expect(itemsFor(scene, 'tablet')[0]?.shadow?.offsetY).toBe(-0.1)
    expect(itemsFor(scene, 'mobile')[0]?.shadow).toMatchObject({ offsetX: 0.2, offsetY: 0.3 })
  })

  it('drafts and export/import keep both shifts', async () => {
    open('amsterdam', 'properties', 'desktop-1440')
    const item = shadowedElement()
    update(item.id, { shadow: { ...defaultShadow(), offsetX: -0.14, offsetY: 0.22 } })
    writeDrafts()
    const exported = serializeComposition(composition())

    // Reload: the draft is read again.
    forgetWorkingCopies()
    openScene('amsterdam', 'properties', 'desktop-1440')
    expect(currentItems()[0]?.shadow).toMatchObject({ offsetX: -0.14, offsetY: 0.22 })

    // Import the exported file over a changed working copy.
    update(item.id, { shadow: { ...defaultShadow(), offsetY: 0 } })
    await importFile(new File([exported], 'amsterdam-properties.json'))
    expect(currentItems()[0]?.shadow).toMatchObject({ offsetX: -0.14, offsetY: 0.22 })
    expect(serializeComposition(composition())).toBe(exported)
  })
})
