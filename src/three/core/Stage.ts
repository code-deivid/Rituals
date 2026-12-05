import {
  ACESFilmicToneMapping,
  PerspectiveCamera,
  Scene,
  SRGBColorSpace,
  WebGLRenderer,
} from 'three'
import { lightingConfig } from '@/config/experience'
import { CAMERA_DISTANCE, CAMERA_FOV_DEGREES, type Viewport } from './screenSpace'

/** Return `true` to request another frame (the callback is still animating). */
export type FrameCallback = (deltaSeconds: number, elapsedSeconds: number) => boolean | undefined
export type ResizeCallback = (viewport: Viewport) => void

const MAX_PIXEL_RATIO = 2
/** Above this many device pixels the ratio is lowered, so 4K screens stay fluid. */
const MAX_DEVICE_PIXELS = 5_200_000

/**
 * The one persistent WebGL renderer of the experience.
 *
 * It renders on demand: nothing is drawn while the scene is still. Anything that
 * changes the picture calls `requestRender()`, and per-frame callbacks keep the
 * loop alive only while they report that they are animating.
 */
export class Stage {
  readonly renderer: WebGLRenderer
  readonly scene = new Scene()
  readonly camera = new PerspectiveCamera(CAMERA_FOV_DEGREES, 1, 0.1, 100)
  viewport: Viewport = { width: 1, height: 1 }

  private readonly frameCallbacks = new Set<FrameCallback>()
  private readonly resizeCallbacks = new Set<ResizeCallback>()
  private frameHandle = 0
  private lastFrameTime = 0
  private readonly startTime = performance.now()
  private disposed = false

  readonly canvas: HTMLCanvasElement

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
    this.renderer = new WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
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
    this.frameHandle = requestAnimationFrame(this.renderFrame)
  }

  dispose(): void {
    this.disposed = true
    cancelAnimationFrame(this.frameHandle)
    window.removeEventListener('resize', this.handleResize)
    this.frameCallbacks.clear()
    this.resizeCallbacks.clear()
    this.renderer.dispose()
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
    this.renderer.render(this.scene, this.camera)

    if (keepAnimating) this.requestRender()
    else this.lastFrameTime = 0
  }

  private readonly handleResize = () => {
    const width = window.innerWidth
    const height = window.innerHeight
    this.viewport = { width, height }

    const budgetRatio = Math.sqrt(MAX_DEVICE_PIXELS / (width * height))
    const pixelRatio = Math.max(1, Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO, budgetRatio))
    this.renderer.setPixelRatio(pixelRatio)
    this.renderer.setSize(width, height, false)

    this.camera.aspect = width / height
    this.camera.updateProjectionMatrix()

    for (const callback of this.resizeCallbacks) callback(this.viewport)
    this.requestRender()
  }
}
