import { gsap } from 'gsap'
import { Color, Group, Mesh, Texture, type Material } from 'three'
import type { CarouselScene } from '@/types/carousel'
import type { Ritual } from '@/types/ritual'
import { carouselConfig, lightingConfig } from '@/config/experience'
import type { ExperienceWorld } from '@/composables/useThreeScene'
import { cubicBezier } from '@/utils/easing'
import { lerp, ringDelta, wrap } from '@/utils/math'
import type { StudioLighting } from '../lighting/studioLighting'
import { pixelToWorld, worldPerPixel, type Viewport, type WorldPoint } from '../core/screenSpace'
import type { Stage } from '../core/Stage'
import { createGlowPool, type GlowPool } from '../materials/glowMaterial'
import { applyStage, stageWeight, type CarouselStage } from './carouselStage'
import { measureSince } from '@/utils/perfMarks'
import { createProductModel, productSources } from '../models/createProductModel'
import { needsKtx2 } from '../models/modelSources'
import type { ModelContext } from '../models/modelContext'
import { ModelDownloads } from '../models/modelDownloads'
import type { ProductModel } from '../models/ProductModel'
import {
  computeCarouselMetrics,
  computeProductPose,
  createPose,
  drawnDistance,
  glideRotation,
  preloadOrder,
  type CarouselMetrics,
  type ProductPose,
} from './carouselLayout'

/**
 * Replaces the active product's pose while the carousel is focused (the ritual
 * experience). It receives the carousel's own pose and may change any field.
 */
export type ActivePoseHook = (pose: ProductPose, viewport: Viewport) => void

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
  /** Photographic setting (null: black studio) and where its pedestal is on screen. */
  scene: CarouselScene | null
  stage: CarouselStage | null
  keyTint: Color | null
  rimTint: Color | null
  /** 0 → 1 when a model arrives while it is already in view (a short fade, never a pop). */
  appear: { value: number }
}

/** Called after every rendered frame with the carousel's continuous position. */
export type MotionListener = (position: number) => void

const ease = cubicBezier(...carouselConfig.transition.ease)
const fadeEase = cubicBezier(0.25, 0.1, 0.25, 1)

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
  /** 0 = carousel; 1 = only the active product remains (ritual experience). */
  private focus = 0
  /** Product kept on stage while focused (by index), whatever is centred. */
  private focusIndex: number | null = null
  private activePoseHook: ActivePoseHook | null = null
  private accentScale = 1
  private target: number
  private visible = false
  private disposed = false
  private readonly point: WorldPoint = { x: 0, y: 0, z: 0 }
  private readonly accentColor = new Color()
  private readonly motionListeners = new Set<MotionListener>()
  /** Studio values, before any photographic setting changes them. */
  private readonly studio: {
    exposure: number
    key: number
    keyColor: Color
    rims: { intensity: number; color: Color }[]
  }
  /** Lighting of the settings on this frame (weight 0 = the black studio). */
  private readonly look = {
    weight: 0,
    exposure: 0,
    key: 0,
    rim: 0,
    accent: 0,
    keyTint: new Color(),
    rimTint: new Color(),
  }
  private readonly scratch = new Color()
  /** Progressive loading: started, running, and who waits for which model. */
  private loadingStarted = false
  private loading = false
  private readonly modelWaiters = new Map<number, (() => void)[]>()
  /** Ends the loader's wait for stillness early (new work came up). */
  private wake: (() => void) | null = null
  /** Collections the page is waiting for (a held step): prepared first. */
  private readonly requested = new Set<number>()
  private readonly downloads = new ModelDownloads()
  private readonly removeFrame: () => void
  private readonly removeResize: () => void
  private readonly stage: Stage
  private readonly lighting: StudioLighting
  private readonly modelContext: ModelContext
  private readonly options: ProductCarouselOptions

  constructor(world: ExperienceWorld, rituals: readonly Ritual[], options: ProductCarouselOptions) {
    const { stage } = world
    this.stage = stage
    this.lighting = world.lighting
    this.modelContext = {
      anisotropy: stage.maxAnisotropy,
      textures: world.textures,
      sharedTextures: world.sharedTextures,
      ktx2: world.ktx2,
    }
    this.options = options
    this.group.name = 'product-carousel'
    this.group.visible = false
    this.motion.position = options.initialIndex
    this.target = options.initialIndex

    this.slots = rituals.map((ritual) => {
      const glow = createGlowPool()
      glow.setColor(new Color(ritual.colors.light))
      this.group.add(glow.mesh)
      const scene = ritual.carouselScene
      return {
        ritual,
        model: null,
        glow,
        pose: createPose(),
        lightColor: new Color(ritual.colors.light),
        scene,
        stage: null,
        keyTint: scene ? new Color(scene.lighting.keyTint) : null,
        rimTint: scene ? new Color(scene.lighting.rimTint) : null,
        appear: { value: 1 },
      }
    })
    this.studio = {
      exposure: stage.renderer.toneMappingExposure,
      key: world.lighting.key.intensity,
      keyColor: world.lighting.key.color.clone(),
      rims: world.lighting.rims.map((light) => ({
        intensity: light.intensity,
        color: light.color.clone(),
      })),
    }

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
   * Progressive loading. Only the models that can come into view are built:
   * the active product first, then its neighbours, then one more on each side
   * (`neighbours + 1`), around the navigation target and the current position.
   * Each new target extends the set; the rest of the ring is never requested.
   *
   * Download, decoding and GPU preparation are separate steps:
   * - the files are downloaded in the background (ModelDownloads): those on
   *   screen first, the others afterwards at low priority;
   * - one model at a time is decoded and prepared off stage: shaders compiled
   *   in parallel when the driver allows it, then its textures uploaded one
   *   per idle slice. It joins the scene only when all of that is done, so no
   *   frame ever compiles or uploads it;
   * - the models not on screen (the extra one on each side) are prepared only
   *   while the carousel is still: never during its reveal, a move or the
   *   ritual experience.
   */
  load(): Promise<void> {
    this.loadingStarted = true
    return this.pump()
  }

  /** True once the model of a collection is ready to draw (or has fallen back). */
  isModelReady(index: number): boolean {
    return Boolean(this.slots[wrap(index, this.count)]?.model)
  }

  /** Resolves once the model is ready to draw, or after `timeout` ms. */
  whenModelReady(index: number, timeout = 1500): Promise<void> {
    const i = wrap(index, this.count)
    if (this.isModelReady(i)) return Promise.resolve()
    this.requested.add(i)
    void this.pump()
    return new Promise((resolve) => {
      const timer = window.setTimeout(resolve, timeout)
      const list = this.modelWaiters.get(i) ?? []
      list.push(() => {
        window.clearTimeout(timer)
        resolve()
      })
      this.modelWaiters.set(i, list)
    })
  }

  private wantedModels(): number[] {
    const order = preloadOrder(
      [this.target, this.motion.position],
      this.metrics.neighbours,
      this.count,
    )
    return [...[...this.requested].filter((index) => !order.includes(index)), ...order]
  }

  /** On screen now or at the destination, or awaited by the page. */
  private isUrgent(index: number): boolean {
    if (this.requested.has(index)) return true
    const reach = this.metrics.neighbours
    return [this.target, this.motion.position].some(
      (centre) => Math.abs(ringDelta(centre, index, this.count)) <= reach + 0.5,
    )
  }

  /** Nothing moving: no reveal, no carousel move, not in the experience. */
  private isQuiet(): boolean {
    return this.focus === 0 && !gsap.isTweening(this.motion)
  }

  private async pump(): Promise<void> {
    // Already running: if it is waiting for stillness, re-evaluate now.
    if (this.loading) this.wake?.()
    if (!this.loadingStarted || this.loading) return
    this.loading = true
    try {
      for (;;) {
        if (this.isDisposed()) return
        const pending = this.wantedModels().filter((i) => !this.slots[i]?.model)
        for (const index of pending) this.download(index, this.isUrgent(index))
        const index = pending[0]
        if (index === undefined) return
        // Not on screen: wait until the carousel is still, checking a few
        // times a second (anything urgent that comes up meanwhile goes first).
        // A timer, not a frame request: waiting never keeps the page awake.
        if (!this.isUrgent(index) && !this.isQuiet()) {
          await new Promise<void>((resolve) => {
            const timer = window.setTimeout(resolve, QUIET_CHECK_MS)
            this.wake = () => {
              window.clearTimeout(timer)
              resolve()
            }
          })
          this.wake = null
          continue
        }
        await this.build(index)
        await idle()
      }
    } finally {
      this.loading = false
    }
  }

  /**
   * Starts (or raises the priority of) the download of a collection's GLB: the
   * first of its sources (an optimised file falls back to its original only if
   * it fails, see createProductModel).
   */
  private download(index: number, urgent: boolean): void {
    const slot = this.slots[index]
    const url = slot ? productSources(slot.ritual, this.modelContext)[0] : undefined
    if (!url) return
    this.downloads.request(url, urgent)
    // KTX2 textures: the transcoder downloads alongside the file.
    if (needsKtx2(url)) this.modelContext.ktx2?.warmUp()
  }

  private async build(index: number): Promise<void> {
    const slot = this.slots[index]
    if (!slot || slot.model) return
    const building = performance.now()
    const model = await createProductModel(slot.ritual, this.modelContext, (url) =>
      this.downloads.take(url),
    )
    try {
      if (this.isDisposed()) return
      // Decoding and GPU preparation never share a task.
      await idle()
      if (this.isDisposed()) return
      const preparing = performance.now()
      await this.prepare(model)
      measureSince(`prepare:${slot.ritual.id}`, preparing)
      if (this.isDisposed()) return
    } finally {
      // Disposed meanwhile: the model never joined the scene, it is freed here.
      if (this.isDisposed()) model.dispose()
    }
    // Arriving while in view (late network): it fades in instead of popping.
    const inView =
      this.visible && Math.abs(ringDelta(this.motion.position, index, this.count)) < this.drawn
    slot.appear.value = inView && !this.options.reducedMotion ? 0 : 1
    model.root.visible = false
    slot.model = model
    this.requested.delete(index)
    this.group.add(model.root)
    if (slot.appear.value < 1) {
      gsap.to(slot.appear, {
        value: 1,
        duration: 0.45,
        ease: fadeEase,
        onUpdate: () => {
          this.stage.requestRender()
        },
      })
    }
    // From the request to build it (bytes awaited) to its arrival on stage.
    measureSince(`ready:${slot.ritual.id}`, building)
    for (const resolve of this.modelWaiters.get(index) ?? []) resolve()
    this.modelWaiters.delete(index)
    this.stage.requestRender()
  }

  /**
   * Off stage (the model is not in the scene yet, so no frame can draw it
   * half-prepared): shaders compiled against the scene's lights and
   * environment, in parallel when the driver allows it, then textures uploaded
   * one per idle slice. Textures shared with a product already on stage are
   * on the GPU already and cost nothing.
   */
  private async prepare(model: ProductModel): Promise<void> {
    const { renderer, camera, scene } = this.stage
    try {
      await renderer.compileAsync(model.root, camera, scene)
    } catch {
      renderer.compile(model.root, camera, scene)
    }
    const textures = new Set<Texture>()
    model.root.traverse((node) => {
      if (!(node instanceof Mesh)) return
      const materials = (
        Array.isArray(node.material) ? node.material : [node.material]
      ) as Material[]
      for (const material of materials) {
        for (const value of Object.values(material))
          if (value instanceof Texture) textures.add(value)
      }
    })
    for (const texture of textures) {
      if (this.isDisposed()) return
      // Already on the GPU (shared with a product on stage): a no-op, no slice.
      if (!renderer.properties.has(texture)) await idle()
      if (this.isDisposed()) return
      renderer.initTexture(texture)
    }
  }

  /** Ring distance below which products are drawn on this layout. */
  private get drawn(): number {
    return drawnDistance(this.metrics, this.count)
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
        ease: cubicBezier(0.3, 0, 0.15, 1),
        onUpdate: () => {
          this.stage.requestRender()
        },
      })
    }
    this.lighting.accent.visible = visible
    this.stage.requestRender()
  }

  /**
   * Fades the carousel towards its active product: the others slide outwards
   * and dim away. Driven continuously (0–1) by the ritual transition.
   */
  setFocus(amount: number, index: number | null): void {
    this.focus = Math.min(1, Math.max(0, amount))
    this.focusIndex = index
    this.stage.requestRender()
  }

  setActivePoseHook(hook: ActivePoseHook | null): void {
    this.activePoseHook = hook
    this.stage.requestRender()
  }

  /**
   * Where each collection's pedestal is on screen (by ring index; `null`: no
   * photographic setting). Recomputed by the page on resize.
   */
  setStages(stages: readonly (CarouselStage | null)[]): void {
    this.slots.forEach((slot, index) => {
      slot.stage = slot.scene ? (stages[index] ?? null) : null
    })
    this.stage.requestRender()
  }

  /** Follows the continuous position on every rendered frame (the HTML backdrop). */
  onMotion(listener: MotionListener): () => void {
    this.motionListeners.add(listener)
    listener(this.motion.position)
    return () => this.motionListeners.delete(listener)
  }

  /** The product of a collection and its pose on the last frame (Scene Editor). */
  productAt(index: number): { model: ProductModel | null; pose: ProductPose } | null {
    const slot = this.slots[wrap(index, this.count)]
    return slot ? { model: slot.model, pose: slot.pose } : null
  }

  /** The renderer it draws in (the Scene Editor's 3D gizmo shares it). */
  get renderStage(): Stage {
    return this.stage
  }

  /** Multiplies the accent light, for per-ritual lighting. */
  setAccentScale(scale: number): void {
    this.accentScale = scale
    this.stage.requestRender()
  }

  /** Index of the product at the centre right now (not the navigation target). */
  get centredIndex(): number {
    return wrap(Math.round(this.motion.position), this.count)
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
    if (Math.abs(next - this.motion.position) > carouselConfig.transition.maxLead) return
    this.moveTo(next, Math.sign(direction))
  }

  private moveTo(target: number, steps: number): void {
    this.target = target
    this.options.onActiveChange?.(this.activeIndex)
    // The models that may come into view next are requested as the move starts.
    void this.pump()

    const distance = Math.abs(target - this.motion.position)
    const duration = this.options.reducedMotion
      ? 0
      : carouselConfig.transition.stepDuration +
        Math.max(0, distance - 1) * carouselConfig.transition.extraPerStep
    const onUpdate = () => {
      this.stage.requestRender()
    }

    gsap.to(this.motion, {
      position: target,
      duration,
      ease,
      overwrite: 'auto',
      onUpdate,
      // Land exactly on the slot: the active product ends centred and front-on.
      onComplete: () => {
        this.motion.position = target
        this.stage.requestRender()
      },
    })

    // Products turn the way they travel. Easing the sign avoids a flip when a
    // move is reversed half-way.
    gsap.to(this.motion, {
      spinDirection: Math.sign(steps),
      duration: this.options.reducedMotion ? 0 : 0.35,
      ease: fadeEase,
      overwrite: 'auto',
    })
  }

  private handleResize(viewport: Viewport): void {
    this.metrics = computeCarouselMetrics(viewport)
    this.options.onMetricsChange?.(this.metrics)
    // A wider layout shows more neighbours: they load now.
    void this.pump()
  }

  private update(): void {
    if (!this.visible) return

    const { viewport } = this.stage
    const { position, spinDirection, reveal } = this.motion
    const spin = this.options.reducedMotion ? 0 : glideRotation(position, spinDirection)
    const rise = (1 - reveal) * this.metrics.activeHeight * 0.06
    const centred = this.focusIndex ?? this.centredIndex
    const focus = this.focus * this.focus * (3 - 2 * this.focus)
    let activePose: ProductPose | null = null
    this.beginLook()

    for (let index = 0; index < this.slots.length; index++) {
      const slot = this.slots[index]
      if (!slot) continue
      const pose = computeProductPose(index, position, this.count, this.metrics, slot.pose)
      // At the centre, the product stands on its setting's pedestal.
      const standing = slot.stage ? stageWeight(pose.distance) : 0
      if (slot.stage && standing > 0) {
        applyStage(pose, slot.stage, standing)
        this.addLook(slot, standing)
      }
      if (index === centred) {
        this.activePoseHook?.(pose, viewport)
        activePose = pose
      } else if (focus > 0) {
        // The other products drift outwards, shrink a little and dim away.
        pose.x += Math.sign(pose.distance || 1) * focus * viewport.width * 0.34
        pose.height *= 1 - 0.14 * focus
        pose.presence *= 1 - focus
      }
      const model = slot.model
      const unit = worldPerPixel(viewport.height, pose.depth)
      const appear = slot.appear.value
      const presence = pose.presence * reveal * appear
      const glow = pose.glow * reveal * appear

      // Only the visible neighbours (and those sliding in or out) are drawn.
      const onScreen = Math.abs(pose.distance) < this.drawn && (index === centred || focus < 0.999)

      if (model) {
        model.root.visible = onScreen
        // Taller packaging stands on the same base line as the jars.
        const baseShift = ((model.heightFactor - 1) * pose.height) / 2
        pixelToWorld(pose.x, pose.y + rise - baseShift, viewport, pose.depth, this.point)
        model.root.position.set(this.point.x, this.point.y, this.point.z)
        model.root.scale.setScalar(pose.height * unit * model.heightFactor)
        model.root.rotation.set(pose.tiltX, 0, pose.tiltZ)
        model.setTurn(pose.turnY + spin)
        model.setLidLift(pose.lidLift)
        model.setPresence(presence)
        model.setBaseGlow(glow)
      }

      // The light pool sits on the "floor" at the product's base, behind it.
      const glowDepth = pose.depth - 0.45
      const glowUnit = worldPerPixel(viewport.height, glowDepth)
      const width = model ? pose.height * model.heightFactor * model.radiusRatio * 2 : pose.height
      pixelToWorld(pose.x, pose.y + rise + pose.height * 0.5, viewport, glowDepth, this.point)
      slot.glow.mesh.position.set(this.point.x, this.point.y, this.point.z)
      const { glow: glowConfig } = carouselConfig
      slot.glow.mesh.scale.set(
        width * glowConfig.width * glowUnit,
        pose.height * glowConfig.height * glowUnit,
        1,
      )
      // On a photograph the coloured pool would read as neon on stone: it
      // becomes a faint warmth at the base.
      const pool = standing > 0 && slot.scene ? lerp(1, slot.scene.lighting.glow, standing) : 1
      const glowing = onScreen && model ? glow * glowConfig.intensity * pool : 0
      slot.glow.setIntensity(glowing)
      // An unlit pool is not drawn at all.
      slot.glow.mesh.visible = glowing > 0
    }

    this.endLook()
    this.updateAccentLight(position, reveal, activePose, focus)
    for (const listener of this.motionListeners) listener(position)
  }

  private beginLook(): void {
    const look = this.look
    look.weight = look.exposure = look.key = look.rim = look.accent = 0
    look.keyTint.setRGB(0, 0, 0)
    look.rimTint.setRGB(0, 0, 0)
  }

  private addLook(slot: Slot, weight: number): void {
    const light = slot.scene?.lighting
    if (!light || !slot.keyTint || !slot.rimTint) return
    const look = this.look
    look.weight += weight
    look.exposure += light.exposure * weight
    look.key += light.key * weight
    look.rim += light.rim * weight
    look.accent += light.accent * weight
    look.keyTint.add(this.scratch.copy(slot.keyTint).multiplyScalar(weight))
    look.rimTint.add(this.scratch.copy(slot.rimTint).multiplyScalar(weight))
  }

  /**
   * Studio lighting → the settings' lighting, by how much each setting holds
   * the centre. While a ritual experience is open, it owns these lights.
   */
  private endLook(): void {
    const look = this.look
    if (look.weight > 0) {
      const inverse = 1 / look.weight
      look.exposure *= inverse
      look.key *= inverse
      look.rim *= inverse
      look.accent *= inverse
      look.keyTint.multiplyScalar(inverse)
      look.rimTint.multiplyScalar(inverse)
    }
    const w = Math.min(look.weight, 1)
    if (this.activePoseHook) return
    const { studio } = this
    const lighting = this.lighting
    this.stage.renderer.toneMappingExposure = lerp(studio.exposure, look.exposure, w)
    lighting.key.intensity = studio.key * lerp(1, look.key, w)
    lighting.key.color.copy(studio.keyColor).lerp(look.keyTint, w)
    lighting.rims.forEach((light, i) => {
      const base = studio.rims[i]
      if (!base) return
      light.intensity = base.intensity * lerp(1, look.rim, w)
      light.color.copy(base.color).lerp(look.rimTint, w)
    })
  }

  /** Colour blends between the two collections the carousel is travelling between. */
  private updateAccentLight(
    position: number,
    reveal: number,
    activePose: ProductPose | null,
    focus: number,
  ): void {
    const from = this.slots[wrap(Math.floor(position), this.count)]
    const to = this.slots[wrap(Math.ceil(position), this.count)]
    if (!from || !to) return
    const mix = position - Math.floor(position)
    this.accentColor.copy(from.lightColor).lerp(to.lightColor, mix)

    const { viewport } = this.stage
    const metrics = this.metrics
    // In the experience the light follows the product wherever it travels,
    // including towards the viewer, so it always stays in front of it.
    const follow = activePose ? focus : 0
    const depth = 1.4 + (activePose?.depth ?? 0) * follow
    const unit = worldPerPixel(viewport.height, depth)
    const x = metrics.centerX + ((activePose?.x ?? metrics.centerX) - metrics.centerX) * follow
    const height =
      metrics.activeHeight + ((activePose?.height ?? 0) - metrics.activeHeight) * follow
    const bottom =
      metrics.activeBottom +
      ((activePose ? activePose.y + activePose.height / 2 : 0) - metrics.activeBottom) * follow
    pixelToWorld(x, bottom - height * 0.02, viewport, depth, this.point)

    const accent = this.lighting.accent
    accent.color.copy(this.accentColor)
    accent.position.set(this.point.x, this.point.y, this.point.z)
    accent.distance = height * unit * lightingConfig.accent.reach
    const setting = lerp(1, this.look.accent, Math.min(this.look.weight, 1))
    accent.intensity =
      lightingConfig.accent.intensity * this.accentScale * setting * reveal * (height * unit) ** 2
  }

  dispose(): void {
    this.disposed = true
    gsap.killTweensOf(this.motion)
    for (const slot of this.slots) gsap.killTweensOf(slot.appear)
    for (const waiters of this.modelWaiters.values()) for (const resolve of waiters) resolve()
    this.modelWaiters.clear()
    this.motionListeners.clear()
    this.removeFrame()
    this.removeResize()
    this.downloads.dispose()
    for (const slot of this.slots) {
      slot.model?.dispose()
      slot.glow.dispose()
    }
    this.group.removeFromParent()
  }
}

const QUIET_CHECK_MS = 250

/** Next idle moment of the main thread (at most ~120 ms away), after a frame. */
function idle(): Promise<void> {
  return new Promise((resolve) =>
    requestAnimationFrame(() => {
      // Safari has no requestIdleCallback.
      const requestIdle = (window as Partial<Window>).requestIdleCallback?.bind(window)
      if (requestIdle) {
        requestIdle(
          () => {
            resolve()
          },
          { timeout: 120 },
        )
      } else {
        setTimeout(resolve, 16)
      }
    }),
  )
}
