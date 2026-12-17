/**
 * DEVELOPMENT TOOL — how the Scene Editor's page and the scene it edits talk.
 *
 * The editor page (EditorShell) holds the panels, the data, the history and
 * the drafts. The scene is the real site, loaded in an iframe at the logical
 * size being edited (`?scene-frame=1`); a small agent inside it (FrameAgent)
 * draws the selection, handles direct manipulation and the 3D gizmo, and
 * reports every change back. Both documents share the origin, so they call
 * each other directly through these two interfaces:
 *
 *   window.parent.__sceneEditorHost : HostApi   (the editor page)
 *   iframe.contentWindow.__sceneFrame : FrameApi (the scene)
 *
 * Data crosses as plain values or JSON text: each document keeps its own Vue,
 * Three.js and module instances.
 */
import type { CompositionZone, DecorItem, ProductTransform } from '@/experience/compositionSchema'

/** Selection id of the 3D product (decor ids never start with «@»). */
export const PRODUCT_ID = '@product'
/** The zone's photographic background (zone ingredients): its own panel, nothing to drag. */
export const BACKGROUND_ID = '@background'

export type Tool = 'move' | 'scale' | 'rotate'

/** Where the scene in the iframe is. */
export interface FrameState {
  collection: string | null
  zone: CompositionZone | null
  /** The product has arrived and nothing is travelling: it can be edited. */
  ready: boolean
}

export interface KeyInput {
  key: string
  code: string
  ctrlKey: boolean
  metaKey: boolean
  shiftKey: boolean
  altKey: boolean
}

/** Implemented by the editor page. */
export interface HostApi {
  ready(frame: FrameApi): void
  /** Decor of the zone and screen class being edited. */
  items(): readonly DecorItem[]
  /** Collection and zone being edited. */
  target(): { collection: string; zone: CompositionZone }
  selected(): string | null
  select(id: string | null): void
  setTool(tool: Tool | null): void
  /** Gestures: the state before, recorded as one step if committed. */
  begin(): string | null
  commit(token: string | null): void
  cancel(token: string | null): void
  setLive(id: string, patch: Partial<DecorItem>): void
  /** The product's transform on this screen class (identity when unedited). */
  productTransform(): ProductTransform
  setProductLive(transform: ProductTransform): void
  /** Keys pressed while the iframe has the focus. Returns true if used. */
  key(input: KeyInput): boolean
  /**
   * Zoom (wheel) and pan (middle button or Space + drag) of the viewport. In
   * the scene's own logical px: the editor page converts them to the screen.
   */
  wheel(input: { x: number; y: number; deltaY: number }): void
  pan(dx: number, dy: number): void
  notify(message: string, kind?: 'info' | 'ok' | 'error'): void
}

/** Implemented by the agent in the scene. */
export interface FrameApi {
  /** Shows a working copy instead of the saved file (JSON of a SceneComposition). */
  setComposition(key: string, json: string): void
  /** Travels to a collection's carousel setting or experience zone. */
  goTo(collection: string, zone: CompositionZone): void
  state(): FrameState
  setFrozen(frozen: boolean): void
  /** Preview: no outline, no gizmo, the page reacts to the pointer as for visitors. */
  setPreview(preview: boolean): void
  /** Inverse of the viewport zoom, so handles keep their size on screen. */
  setUiScale(scale: number): void
  /** G, S, R from the keyboard on the selection. */
  startTool(tool: Tool): boolean
  /** Axis lock during a keyboard rotation of the product (X, Y, Z). */
  setAxis(axis: 'x' | 'y' | 'z'): void
  confirm(): void
  cancel(): boolean
  /** Mode of the product's 3D gizmo. */
  setGizmo(mode: 'translate' | 'rotate' | 'scale'): void
  /** Picture rectangle and size of the current scene, for placing new decor. */
  sceneRect(): { left: number; top: number; width: number; height: number } | null
  /**
   * The file the current scene's background draws right now (the one the
   * browser chose: `desktop.webp`, `mobile.webp`…), as a public path.
   */
  photoFile(): string | null
}

declare global {
  interface Window {
    __sceneEditorHost?: HostApi
    __sceneFrame?: FrameApi
  }
}
