import { gsap } from 'gsap'
import { Color } from 'three'
import type { ExperienceWorld } from '@/composables/useThreeScene'
import { lightingConfig } from '@/config/experience'
import {
  blendPose,
  copyPose,
  createStagePose,
  poseToPixels,
  referenceSize,
  type PixelPose,
  type SceneAmount,
  type SceneAnchor,
} from '@/experience/choreography'
import type { RitualExperience, StagePose } from '@/types/experience'
import { cubicBezier } from '@/utils/easing'
import { clamp, lerp } from '@/utils/math'
import type { ProductCarousel } from '../carousel/ProductCarousel'
import type { ProductPose } from '../carousel/carouselLayout'
import type { Viewport } from '../core/screenSpace'
import type { Stage } from '../core/Stage'
import { ScenePedestal } from './ScenePedestal'

/** Carousel → experience: the product comes forward (the HIVEN product curve). */
const ENTER = { duration: 1.6, reducedDuration: 0.35, ease: cubicBezier(0.3, 0, 0.05, 1) } as const
/**
 * Experience → carousel: one direct move from wherever the product is, with a
 * soft acceleration and deceleration. Never a replay of the zones.
 */
const EXIT = { duration: 1.8, reducedDuration: 0.35, ease: cubicBezier(0.6, 0, 0.3, 1) } as const

/**
 * Drives one ritual experience in the shared 3D world.
 *
 * It does not create a product: it borrows the carousel's active model through
 * a pose hook, so the very same object travels from the carousel into the
 * experience and back. Two inputs steer it, and nothing else writes the pose:
 * - `transition` (0–1, time-based): carousel ⇄ experience;
 * - the experience pose (`setPose`), computed from the zone choreography on
 *   every frame. The director never animates it by itself.
 *
 * On the way out, the zone navigation is frozen first, so the last pose given
 * here is the product's real pose at that instant: the exit blends from it
 * straight to the carousel.
 *
 * It also owns the final scene's 3D part (the provisional pedestal) and its
 * lighting, both scaled by `transition` so they leave with the experience.
 */
export class RitualDirector {
  private readonly stage: Stage
  private readonly world: ExperienceWorld
  private readonly carousel: ProductCarousel
  private readonly experience: RitualExperience
  private readonly index: number
  private reducedMotion: boolean

  private readonly motion = { transition: 0 }
  /** Pose given by the scroll timeline (viewport terms). */
  private readonly live: StagePose = createStagePose()
  private readonly carouselPose: StagePose = createStagePose()
  private readonly blended: StagePose = createStagePose()
  private readonly pixels: PixelPose = { x: 0, y: 0, height: 0 }

  private readonly baseExposure: number
  private readonly baseKey: number
  private readonly baseKeyColor: Color
  private readonly baseRims: { intensity: number; color: Color }[]
  private readonly rimTint: Color
  private readonly sceneKeyTint: Color
  private readonly sceneRimTint: Color
  private readonly pedestal: ScenePedestal
  private readonly scene: SceneAmount = { set: 0, contact: 0 }
  private anchor: SceneAnchor | null = null
  private viewport: Viewport

  constructor(
    world: ExperienceWorld,
    carousel: ProductCarousel,
    experience: RitualExperience,
    options: { index: number; reducedMotion: boolean; pose: StagePose },
  ) {
    this.world = world
    this.stage = world.stage
    this.carousel = carousel
    this.experience = experience
    this.index = options.index
    this.reducedMotion = options.reducedMotion
    copyPose(options.pose, this.live)

    const { lighting } = world
    this.baseExposure = this.stage.renderer.toneMappingExposure
    this.baseKey = lighting.key.intensity
    this.baseKeyColor = lighting.key.color.clone()
    this.baseRims = lighting.rims.map((light) => ({
      intensity: light.intensity,
      color: light.color.clone(),
    }))
    this.rimTint = new Color(experience.lighting.rimTint)
    this.sceneKeyTint = new Color(experience.scene.lighting.keyTint)
    this.sceneRimTint = new Color(experience.scene.lighting.rimTint)
    this.viewport = this.stage.viewport
    this.pedestal = new ScenePedestal(this.stage.scene, {
      provisional: true,
      wood: experience.scene.provisional.wood,
    })

    this.carousel.setActivePoseHook(this.applyPose)
  }

  /** Carousel → experience. Resolves when the product has settled in the first composition. */
  enter(): Promise<void> {
    const { duration, reducedDuration, ease } = ENTER
    return this.tweenTransition(1, this.reducedMotion ? reducedDuration : duration, ease)
  }

  /** Experience → carousel. Resolves when the carousel is whole again. */
  exit(): Promise<void> {
    const { duration, reducedDuration, ease } = EXIT
    return this.tweenTransition(0, this.reducedMotion ? reducedDuration : duration, ease)
  }

  /** Pose of the product along the scroll timeline. Rendered on the next frame. */
  setPose(pose: StagePose): void {
    copyPose(pose, this.live)
    if (this.motion.transition > 0) this.stage.requestRender()
  }

  /**
   * Final scene: where the pedestal is and how present the scene is.
   * `provisional`: no photograph yet, so the 3D pedestal is drawn.
   */
  setScene(anchor: SceneAnchor, amount: SceneAmount, provisional: boolean): void {
    this.anchor = anchor
    this.scene.set = amount.set
    this.scene.contact = amount.contact
    this.pedestal.setProvisional(provisional)
    this.applyLighting(this.motion.transition)
    this.updatePedestal()
    this.stage.requestRender()
  }

  setReducedMotion(reduced: boolean): void {
    this.reducedMotion = reduced
  }

  dispose(): void {
    gsap.killTweensOf(this.motion)
    this.carousel.setActivePoseHook(null)
    this.carousel.setFocus(0, null)
    this.carousel.setAccentScale(1)
    this.applyLighting(0)
    this.pedestal.dispose()
    this.stage.requestRender()
  }

  private tweenTransition(
    to: number,
    duration: number,
    ease: (t: number) => number,
  ): Promise<void> {
    return new Promise((resolve) => {
      gsap.to(this.motion, {
        transition: to,
        duration,
        ease,
        overwrite: 'auto',
        onUpdate: () => {
          this.updateTransition()
        },
        onComplete: () => {
          this.updateTransition()
          resolve()
        },
      })
    })
  }

  private updateTransition(): void {
    const t = this.motion.transition
    // The other products leave a little ahead of the active one.
    this.carousel.setFocus(clamp(t * 1.35), this.index)
    this.applyLighting(t)
    this.updatePedestal()
    this.stage.requestRender()
  }

  private updatePedestal(): void {
    if (!this.anchor) return
    const t = clamp(this.motion.transition)
    this.pedestal.update(this.anchor, this.viewport, this.scene.set * t)
  }

  /**
   * Studio lighting → the experience's look → the final scene's look. `amount`
   * is the carousel ⇄ experience transition, so everything returns to the
   * studio as the product goes back.
   */
  private applyLighting(amount: number): void {
    const { lighting } = this.world
    const look = this.experience.lighting
    const scene = this.experience.scene.lighting
    const s = this.scene.set
    const exposure = lerp(look.exposure, scene.exposure, s)
    const key = lerp(look.key, scene.key, s)
    const rim = lerp(look.rim, scene.rim, s)
    const accent = lerp(look.accentIntensity, scene.accentIntensity, s)

    this.stage.renderer.toneMappingExposure = lerp(this.baseExposure, exposure, amount)
    lighting.key.intensity = this.baseKey * lerp(1, key, amount)
    lighting.key.color.copy(this.baseKeyColor).lerp(this.sceneKeyTint, s * amount)
    lighting.rims.forEach((light, i) => {
      const base = this.baseRims[i]
      if (!base) return
      light.intensity = base.intensity * lerp(1, rim, amount)
      light.color
        .copy(base.color)
        .lerp(this.rimTint, amount)
        .lerp(this.sceneRimTint, s * amount)
    })
    this.carousel.setAccentScale(lerp(1, accent / lightingConfig.accent.intensity, amount))
  }

  /** Called by the carousel for the active product, with its own pose. */
  private readonly applyPose = (pose: ProductPose, viewport: Viewport): void => {
    const t = clamp(this.motion.transition)
    if (t <= 0) return
    this.viewport = viewport

    // Carousel pose expressed in the same terms, then blended.
    const reference = referenceSize(viewport)
    const from = this.carouselPose
    from.x = pose.x / viewport.width
    from.y = pose.y / viewport.height
    from.size = pose.height / reference
    from.depth = pose.depth
    from.turn = pose.turnY
    from.tiltX = pose.tiltX
    from.tiltZ = pose.tiltZ
    from.glow = pose.glow
    const blended = blendPose(from, this.live, t, this.blended)
    poseToPixels(blended, viewport, this.pixels)

    pose.x = this.pixels.x
    pose.y = this.pixels.y
    pose.height = this.pixels.height
    pose.depth = blended.depth
    pose.turnY = blended.turn
    pose.tiltX = blended.tiltX
    pose.tiltZ = blended.tiltZ
    // The jar stays closed throughout the experience.
    pose.lidLift = 0
    pose.glow = blended.glow
    // The product never fades: it is the thread of the whole story.
    pose.presence = lerp(pose.presence, 1, t)
  }
}
