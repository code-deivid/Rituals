/**
 * Helpers for tests that drive the Scene Editor's store.
 *
 * The user decorates the scenes while the project evolves, so a test never
 * relies on a composition file being empty: it empties the editor's working
 * copy in memory instead, as if the saved file had no element. Files on disk
 * are never written.
 */
import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import { currentDocument, editor, VIEWPORTS, type LibraryAsset } from '@/editor/store'
import {
  serializeComposition,
  type CompositionZone,
  type SceneComposition,
} from '@/experience/compositionSchema'

export const root = join(process.cwd(), '/')

/** A real image of the collection's own library (never an invented path). */
export function libraryAsset(collection: string, index = 0): LibraryAsset {
  const folder = `public/images/scenes/${collection}/parallax`
  const files = readdirSync(`${root}${folder}`).filter((name) => /\.(webp|png)$/i.test(name))
  const file = files[index]
  if (!file) throw new Error(`${folder} has no image #${index}`)
  return { src: `/images/scenes/${collection}/parallax/${file}`, width: 400, height: 300 }
}

/** Opens a scene in the editor at a viewport preset (`desktop-1440`, `tablet`, `mobile-390`…). */
export function openScene(collection: string, zone: CompositionZone, viewport = 'desktop-1440') {
  const preset = VIEWPORTS.find((entry) => entry.id === viewport)
  if (!preset) throw new Error(`unknown viewport ${viewport}`)
  editor.collection = collection
  editor.zone = zone
  editor.viewport = { id: preset.id, width: preset.width, height: preset.height }
  editor.selectedId = null
}

/** The working copy of the scene being edited. */
export function workingComposition(): SceneComposition {
  const document = currentDocument()
  if (!document) throw new Error(`${editor.collection}/${editor.zone} has no working copy`)
  return document.composition
}

/**
 * Empties the working copy of the open scene and takes that as its saved
 * state: the editor behaves as with an empty file (no history, not dirty).
 */
export function startEmpty(): SceneComposition {
  const document = currentDocument()
  if (!document) throw new Error(`${editor.collection}/${editor.zone} has no working copy`)
  document.composition.breakpoints = { desktop: [], tablet: null, mobile: null }
  document.savedText = serializeComposition(document.composition)
  document.past = []
  document.future = []
  document.lastRecord = null
  return document.composition
}

/** As after a reload: the working copies are gone, drafts and files are read again. */
export function forgetWorkingCopies() {
  for (const key of Object.keys(editor.documents)) Reflect.deleteProperty(editor.documents, key)
}
