import { gsap } from 'gsap'
import { Color, Group } from 'three'
import type { Ritual } from '@/types/ritual'
import { easings } from '@/utils/easing'
import { ringDelta, wrap } from '@/utils/math'
import type { StudioLighting } from '../lighting/studioLighting'
import { pixelToWorld, worldPerPixel, type Viewport, type WorldPoint } from '../core/screenSpace'
import type { Stage } from '../core/Stage'
import { createGlowPool, type GlowPool } from '../materials/glowMaterial'
import { createProductModel } from '../models/createProductModel'
import type { ProductModel } from '../models/ProductModel'
import {
  computeCarouselMetrics,
  computeProductPose,
  createPose,
  type CarouselMetrics,
  type ProductPose,
} from './carouselLayout'

export interface ProductCarouselOptions {
  initialIndex: number
  reducedMotion: boolean
  onActiveChange?: (index: number) => void
  onMetricsChange?: (metrics: CarouselMetrics) => void
}

interface Slot {
  ritual: Ritual
  model: ProductModel | null
  glow: GlowPool
  pose: ProductPose
  lightColor: Color
}

/** Duration of a one-step move. Longer jumps get a little more time. */
const STEP_DURATION = 0.95
/**
 * Peak extra Y rotation while gliding between two slots. The turn is a pure
 * function of the position (zero on every slot, maximum half-way), so it can
 * never jump, and every product settles front-on.
 */
const SPIN_AMPLITUDE = Math.PI * 0.38
/** Products never get more than this many steps ahead of the motion. */
const MAX_LEAD = 2

/**
 * The 3D carousel: owns the eight product models, their glow pools and the
 * accent light, and turns one continuous `position` into poses every frame.
 *
 * Navigation is time-based (GSAP). A new request always starts from the live
 * values, so input during a move redirects it smoothly instead of queuing or
 * jumping.
 */
export class ProductCarousel {
  readonly group = new Group()
  metrics: CarouselMetrics

  private readonly slots: Slot[]
  private readonly motion = { position: 0, spinDirection: 1, reveal: 0 }
  private target: number
  private visible = false
  private disposed = false
  private readonly point: WorldPoint = { x: 0, y: 0, z: 0 }
  private readonly accentColor = new Color()
  private readonly removeFrame: () => void
  private readonly removeResize: () => void
  private readonly stage: Stage
  private readonly lighting: StudioLighting
  private readonly options: ProductCarouselOptions

  constructor(
    stage: Stage,
    lighting: StudioLighting,
    rituals: readonly Ritual[],
    options: ProductCarouselOptions,
  ) {
    this.stage = stage
    this.lighting = lighting
    this.options = options
    this.group.name = 'product-carousel'
    this.group.visible = false
    this.motion.position = options.initialIndex
    this.target = options.initialIndex

    this.slots = rituals.map((ritual) => {
      const glow = createGlowPool()
      glow.setColor(new Color(ritual.colors.light))
      this.group.add(glow.mesh)
      return {
        ritual,
        model: null,
        glow,
        pose: createPose(),
        lightColor: new Color(ritual.colors.light),
      }
    })

    this.metrics = computeCarouselMetrics(stage.viewport)
    stage.scene.add(this.group)
    this.removeResize = stage.onResize((viewport) => {
      this.handleResize(viewport)
    })
    this.removeFrame = stage.onFrame(() => {
      this.update()
      return undefined
    })
  }

  get count(): number {
    return this.slots.length
  }

  get activeIndex(): number {
    return wrap(Math.round(this.target), this.count)
  }

  /**
   * Builds the models nearest to the active product first, one per frame, so the
   * active product appears almost immediately and the main thread never stalls.
   */
  async load(): Promise<void> {
    const order = this.slots
      .map((slot, index) => ({ slot, index }))
      .sort(
        (a, b) =>
          Math.abs(ringDelta(this.target, a.index, this.count)) -
          Math.abs(ringDelta(this.target, b.index, this.count)),
      )

    for (const { slot } of order) {
      if (this.disposed) return
      const model = await createProductModel(slot.ritual, this.stage.maxAnisotropy)
      // The carousel may have been disposed while the model was being built.
      if (this.isDisposed()) {
        model.dispose()
        return
      }
      slot.model = model
      this.group.add(model.root)
      // Upload this product's textures now rather than on its first visible frame.
      this.stage.renderer.compile(model.root, this.stage.camera)
      this.stage.requestRender()
      await nextFrame()
    }
  }

  private isDisposed(): boolean {
    return this.disposed
  }

  setVisible(visible: boolean): void {
    if (visible === this.visible) return
    this.visible = visible
    this.group.visible = visible
    if (visible && this.motion.reveal === 0) {
      gsap.to(this.motion, {
        reveal: 1,
        duration: this.options.reducedMotion ? 0 : 1.4,
        ease: easings.surface,
        onUpdate: () => {
          this.stage.requestRender()
        },
      })
    }
    this.lighting.accent.visible = visible
    this.stage.requestRender()
  }

  setReducedMotion(reduced: boolean): void {
    this.options.reducedMotion = reduced
  }

  next(): void {
    this.step(1)
  }

  previous(): void {
    this.step(-1)
  }

  /** Goes to a collection by index along the shortest way round the ring. */
  goTo(index: number): void {
    const delta = ringDelta(this.target, index, this.count)
    if (delta !== 0) this.moveTo(this.target + delta, delta)
  }

  step(direction: number): void {
    const next = this.target + Math.sign(direction)
    // Clamp how far the target may run ahead of the motion when keys repeat.
    if (Math.abs(next - this.motion.position) > MAX_LEAD) return
    this.moveTo(next, Math.sign(direction))
  }

  private moveTo(target: number, steps: number): void {
    this.target = target
    this.options.onActiveChange?.(this.activeIndex)

    const distance = Math.abs(target - this.motion.position)
    const duration = this.options.reducedMotion
      ? 0
      : STEP_DURATION + Math.max(0, distance - 1) * 0.18
    const onUpdate = () => {
      this.stage.requestRender()
    }

    gsap.to(this.motion, {
      position: target,
      duration,
      ease: easings.product,
      overwrite: 'auto',
      onUpdate,
    })

    // Products turn the way they travel. Easing the sign avoids a flip when a
    // move is reversed half-way.
    gsap.to(this.motion, {
      spinDirection: Math.sign(steps),
      duration: this.options.reducedMotion ? 0 : 0.35,
      ease: easings.fade,
      overwrite: 'auto',
    })
  }

  private handleResize(viewport: Viewport): void {
    this.metrics = computeCarouselMetrics(viewport)
    this.options.onMetricsChange?.(this.metrics)
  }

  private update(): void {
    if (!this.visible) return

    const { viewport } = this.stage
    const { position, spinDirection, reveal } = this.motion
    const glide = position - Math.floor(position)
    const spin = this.options.reducedMotion
      ? 0
      : -SPIN_AMPLITUDE * Math.sin(Math.PI * glide) * spinDirection
    const rise = (1 - reveal) * this.metrics.activeHeight * 0.06

    for (let index = 0; index < this.slots.length; index++) {
      const slot = this.slots[index]
      if (!slot) continue
      const pose = computeProductPose(index, position, this.count, this.metrics, slot.pose)
      const model = slot.model
      const unit = worldPerPixel(viewport.height, pose.depth)
      const presence = pose.presence * reveal
      const glow = pose.glow * reveal

      // Products far outside the screen are skipped entirely.
      const onScreen = Math.abs(pose.distance) < this.count / 2 - 0.25

      if (model) {
        model.root.visible = onScreen
        pixelToWorld(pose.x, pose.y + rise, viewport, pose.depth, this.point)
        model.root.position.set(this.point.x, this.point.y, this.point.z)
        model.root.scale.setScalar(pose.height * unit * model.heightFactor)
        model.root.rotation.z = pose.tiltZ
        model.setTurn(pose.turnY + spin)
        model.setPresence(presence)
        model.setBaseGlow(glow)
      }

      // The light pool sits on the "floor" at the product's base, behind it.
      const glowDepth = pose.depth - 0.45
      const glowUnit = worldPerPixel(viewport.height, glowDepth)
      const width = model ? pose.height * model.heightFactor * model.radiusRatio * 2 : pose.height
      pixelToWorld(pose.x, pose.y + rise + pose.height * 0.5, viewport, glowDepth, this.point)
      slot.glow.mesh.position.set(this.point.x, this.point.y, this.point.z)
      slot.glow.mesh.scale.set(width * 1.6 * glowUnit, pose.height * 0.34 * glowUnit, 1)
      slot.glow.setIntensity(onScreen && model ? glow * 0.85 : 0)
    }

    this.updateAccentLight(position, reveal)
  }

  /** Colour blends between the two collections the carousel is travelling between. */
  private updateAccentLight(position: number, reveal: number): void {
    const from = this.slots[wrap(Math.floor(position), this.count)]
    const to = this.slots[wrap(Math.ceil(position), this.count)]
    if (!from || !to) return
    const mix = position - Math.floor(position)
    this.accentColor.copy(from.lightColor).lerp(to.lightColor, mix)

    const { viewport } = this.stage
    const metrics = this.metrics
    const depth = 1.4
    const unit = worldPerPixel(viewport.height, depth)
    pixelToWorld(
      metrics.centerX,
      metrics.activeBottom - metrics.activeHeight * 0.02,
      viewport,
      depth,
      this.point,
    )

    const accent = this.lighting.accent
    accent.color.copy(this.accentColor)
    accent.position.set(this.point.x, this.point.y, this.point.z)
    accent.distance = metrics.activeHeight * unit * 2.4
    accent.intensity = 1.6 * reveal * (metrics.activeHeight * unit) ** 2
  }

  dispose(): void {
    this.disposed = true
    gsap.killTweensOf(this.motion)
    this.removeFrame()
    this.removeResize()
    for (const slot of this.slots) {
      slot.model?.dispose()
      slot.glow.dispose()
    }
    this.group.removeFromParent()
  }
}

function nextFrame(): Promise<void> {
  return new Promise((resolve) =>
    requestAnimationFrame(() => {
      resolve()
    }),
  )
}
