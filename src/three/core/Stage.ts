import {
  ACESFilmicToneMapping,
  MeshPhysicalMaterial,
  PerspectiveCamera,
  Scene,
  SRGBColorSpace,
  WebGLRenderer,
  type Material,
} from 'three'
import { lightingConfig } from '@/config/experience'
import { CAMERA_DISTANCE, CAMERA_FOV_DEGREES, type Viewport } from './screenSpace'
import { FrameStats } from './frameStats'
import { graphicsFor, type GraphicsSettings } from './graphics'
import { AdaptiveResolution, pixelRatioFor, renderLab, type RenderLab } from './renderQuality'

/** Return `true` to request another frame (the callback is still animating). */
export type FrameCallback = (deltaSeconds: number, elapsedSeconds: number) => boolean | undefined
export type ResizeCallback = (viewport: Viewport) => void

/** A still scene for this long lets a pending resolution change apply (ms). */
const STILL_BEFORE_RESIZE_MS = 400
/** Two frames further apart than this are not one movement (ms). */
const FRAME_GAP_MS = 250

/**
 * The one persistent WebGL renderer of the experience.
 *
 * It renders on demand: nothing is drawn while the scene is still. Anything that
 * changes the picture calls `requestRender()`, and per-frame callbacks keep the
 * loop alive only while they report that they are animating.
 *
 * Resolution (Phase 4.6, three/core/graphics.ts): the canvas is always laid
 * out at the screen's CSS size; only its drawing buffer follows the pixel
 * ratio, capped per screen class. Nothing else (positions, the photographs,
 * the HTML) depends on it.
 */
export class Stage {
  readonly renderer: WebGLRenderer
  readonly scene = new Scene()
  readonly camera = new PerspectiveCamera(CAMERA_FOV_DEGREES, 1, 0.1, 100)
  viewport: Viewport = { width: 1, height: 1 }
  /** Frame times while something animates (diagnostics, adaptive resolution). */
  readonly stats = new FrameStats()
  readonly lab: RenderLab
  /** Graphics settings for the current screen. */
  graphics: GraphicsSettings
  /** Lowers the resolution when frames are too slow (null: off). */
  adaptive: AdaptiveResolution | null = null

  private readonly frameCallbacks = new Set<FrameCallback>()
  private readonly resizeCallbacks = new Set<ResizeCallback>()
  private frameHandle = 0
  private lastFrameTime = 0
  /** When the last frame was drawn, whoever asked for it (frame statistics). */
  private lastDrawn = 0
  private readonly startTime = performance.now()
  private disposed = false
  private stillTimer = 0
  private readonly liteMaterials = new WeakSet<Material>()

  readonly canvas: HTMLCanvasElement

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
    this.lab = renderLab()
    this.graphics = graphicsFor(this.screen(), this.lab)
    this.renderer = new WebGLRenderer({
      canvas,
      alpha: true,
      antialias: this.graphics.antialias,
      powerPreference: 'high-performance',
    })
    this.renderer.setClearColor(0x000000, 0)
    this.renderer.outputColorSpace = SRGBColorSpace
    this.renderer.toneMapping = ACESFilmicToneMapping
    this.renderer.toneMappingExposure = lightingConfig.exposure

    this.camera.position.set(0, 0, CAMERA_DISTANCE)
    this.camera.lookAt(0, 0, 0)

    window.addEventListener('resize', this.handleResize)
    this.handleResize()
  }

  get maxAnisotropy(): number {
    return this.renderer.capabilities.getMaxAnisotropy()
  }

  /** The pixel ratio of the drawing buffer now. */
  get pixelRatio(): number {
    return this.renderer.getPixelRatio()
  }

  onFrame(callback: FrameCallback): () => void {
    this.frameCallbacks.add(callback)
    this.requestRender()
    return () => this.frameCallbacks.delete(callback)
  }

  onResize(callback: ResizeCallback): () => void {
    this.resizeCallbacks.add(callback)
    callback(this.viewport)
    return () => this.resizeCallbacks.delete(callback)
  }

  requestRender(): void {
    if (this.frameHandle || this.disposed) return
    window.clearTimeout(this.stillTimer)
    this.frameHandle = requestAnimationFrame(this.renderFrame)
  }

  dispose(): void {
    this.disposed = true
    cancelAnimationFrame(this.frameHandle)
    window.clearTimeout(this.stillTimer)
    window.removeEventListener('resize', this.handleResize)
    this.frameCallbacks.clear()
    this.resizeCallbacks.clear()
    this.renderer.dispose()
  }

  private screen() {
    return {
      width: window.innerWidth,
      height: window.innerHeight,
      devicePixelRatio: window.devicePixelRatio,
      coarsePointer: window.matchMedia('(pointer: coarse)').matches,
      reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
      editorFrame:
        import.meta.env.DEV &&
        new URLSearchParams(window.location.search).get('scene-frame') === '1',
    }
  }

  private readonly renderFrame = (now: number) => {
    this.frameHandle = 0
    const delta = this.lastFrameTime ? Math.min((now - this.lastFrameTime) / 1000, 0.1) : 0
    this.lastFrameTime = now
    const elapsed = (now - this.startTime) / 1000

    let keepAnimating = false
    for (const callback of this.frameCallbacks) {
      if (callback(delta, elapsed) === true) keepAnimating = true
    }
    if (this.lab.pbr === 'lite') this.liteMaterialsPass()
    const start = performance.now()
    this.renderer.render(this.scene, this.camera)
    const renderMs = performance.now() - start
    // Frames of one movement follow each other closely, whoever drives it
    // (a frame callback, or a GSAP tween asking for one frame at a time);
    // a longer gap is the scene having been still, not a slow frame.
    const sinceLast = this.lastDrawn ? now - this.lastDrawn : Infinity
    this.lastDrawn = now
    if (sinceLast <= FRAME_GAP_MS) {
      this.stats.add(sinceLast, renderMs)
      this.adaptive?.frame(sinceLast, now)
    }

    if (keepAnimating) this.requestRender()
    else {
      this.lastFrameTime = 0
      if (this.adaptive?.pending != null) {
        this.stillTimer = window.setTimeout(this.applyAdaptive, STILL_BEFORE_RESIZE_MS)
      }
    }
  }

  /** A lower (or higher) resolution, once the scene has been still for a moment. */
  private readonly applyAdaptive = () => {
    if (this.frameHandle || !this.adaptive?.applyPending(performance.now())) return
    this.handleResize()
  }

  /** Measurement only (`?pbr=lite`): clearcoat and sheen off, to weigh their cost. */
  private liteMaterialsPass() {
    this.scene.traverse((node) => {
      const material = (node as { material?: Material | Material[] }).material
      if (!material) return
      for (const entry of Array.isArray(material) ? material : [material]) {
        if (!(entry instanceof MeshPhysicalMaterial) || this.liteMaterials.has(entry)) continue
        entry.clearcoat = 0
        entry.sheen = 0
        entry.needsUpdate = true
        this.liteMaterials.add(entry)
      }
    })
  }

  private readonly handleResize = () => {
    const width = window.innerWidth
    const height = window.innerHeight
    this.viewport = { width, height }

    const screen = this.screen()
    const previous = this.graphics
    this.graphics = graphicsFor(screen, this.lab)
    if (this.graphics.adaptive && !this.adaptive) {
      this.adaptive = new AdaptiveResolution(
        { levels: this.graphics.adaptiveLevels },
        performance.now(),
      )
    } else if (!this.graphics.adaptive) {
      this.adaptive = null
    } else if (previous.maxPixelRatio !== this.graphics.maxPixelRatio) {
      // Another screen class (a tablet turned, a window resized): start again.
      this.adaptive = new AdaptiveResolution(
        { levels: this.graphics.adaptiveLevels },
        performance.now(),
      )
    }
    const maxPixelRatio = this.adaptive
      ? Math.min(this.graphics.maxPixelRatio, this.adaptive.cap)
      : this.graphics.maxPixelRatio
    const pixelRatio = pixelRatioFor({
      devicePixelRatio: window.devicePixelRatio,
      width,
      height,
      maxPixelRatio,
    })
    this.renderer.setPixelRatio(pixelRatio)
    this.renderer.setSize(width, height, false)

    this.camera.aspect = width / height
    this.camera.updateProjectionMatrix()

    for (const callback of this.resizeCallbacks) callback(this.viewport)
    this.requestRender()
  }
}
