import { gsap } from 'gsap'
import { Color, Group } from 'three'
import type { ExperienceWorld } from '@/composables/useThreeScene'
import { lightingConfig } from '@/config/experience'
import {
  blendPose,
  createStagePose,
  isNarrowViewport,
  poseToPixels,
  resolveKeyframes,
  samplePose,
  type PixelPose,
  type ResolvedKeyframe,
} from '@/experience/choreography'
import type { RitualExperience, StagePose } from '@/types/experience'
import { cubicBezier } from '@/utils/easing'
import { clamp, lerp } from '@/utils/math'
import type { ProductCarousel } from '../carousel/ProductCarousel'
import type { ProductPose } from '../carousel/carouselLayout'
import { worldPerPixel, type Viewport } from '../core/screenSpace'
import type { Stage } from '../core/Stage'
import { IngredientAtmosphere } from './IngredientAtmosphere'

const enterEase = cubicBezier(0.6, 0, 0.18, 1)
/** How quickly the product catches up with the scroll (per second). */
const FOLLOW_RATE = 5.5

interface Atmosphere {
  effect: IngredientAtmosphere
  /** Chapter in which this ingredient is presented. */
  chapter: number
}

/**
 * Drives one ritual experience in the shared 3D world.
 *
 * It does not create a product: it borrows the carousel's active model through
 * a pose hook, so the very same object travels from the carousel into the
 * experience and back. Two values steer everything:
 * - `transition` (0–1, time-based): carousel → experience;
 * - the chapter position (scroll-based, smoothed): where we are in the story.
 */
export class RitualDirector {
  private readonly stage: Stage
  private readonly world: ExperienceWorld
  private readonly carousel: ProductCarousel
  private readonly experience: RitualExperience
  private readonly index: number
  private reducedMotion: boolean

  private readonly keyframes: { wide: ResolvedKeyframe[]; narrow: ResolvedKeyframe[] }
  private readonly motion = { transition: 0 }
  private target = 0
  private position = 0
  private exiting = false
  private readonly sampled: StagePose = createStagePose()
  private readonly carouselPose: StagePose = createStagePose()
  private readonly blended: StagePose = createStagePose()
  private readonly pixels: PixelPose = { x: 0, y: 0, height: 0 }

  private readonly atmospheres: Atmosphere[] = []
  private readonly atmosphereGroup = new Group()
  private time = 0

  private readonly baseExposure: number
  private readonly baseKey: number
  private readonly baseRims: { intensity: number; color: Color }[]
  private readonly rimTint: Color
  private readonly removeFrame: () => void
  private readonly removeResize: () => void

  constructor(
    world: ExperienceWorld,
    carousel: ProductCarousel,
    experience: RitualExperience,
    options: { index: number; reducedMotion: boolean },
  ) {
    this.world = world
    this.stage = world.stage
    this.carousel = carousel
    this.experience = experience
    this.index = options.index
    this.reducedMotion = options.reducedMotion
    this.keyframes = {
      wide: resolveKeyframes(experience.choreography.wide),
      narrow: resolveKeyframes(experience.choreography.narrow),
    }

    const { lighting } = world
    this.baseExposure = this.stage.renderer.toneMappingExposure
    this.baseKey = lighting.key.intensity
    this.baseRims = lighting.rims.map((light) => ({
      intensity: light.intensity,
      color: light.color.clone(),
    }))
    this.rimTint = new Color(experience.lighting.rimTint)

    this.atmosphereGroup.name = `ritual-atmosphere-${experience.ritualId}`
    experience.chapters.forEach((chapter, chapterIndex) => {
      if (chapter.kind !== 'ingredient' || chapter.ingredient === undefined) return
      const ingredient = experience.ingredients[chapter.ingredient]
      if (ingredient?.visual.kind !== 'atmosphere') return
      const { colors, density, size, drift } = ingredient.visual
      const effect = new IngredientAtmosphere({
        colors,
        density,
        size,
        drift,
        seed: 97 + chapterIndex * 31,
      })
      this.atmosphereGroup.add(effect.points)
      this.atmospheres.push({ effect, chapter: chapterIndex })
    })
    this.stage.scene.add(this.atmosphereGroup)

    this.carousel.setActivePoseHook(this.applyPose)
    this.removeResize = this.stage.onResize(this.layoutAtmospheres)
    this.removeFrame = this.stage.onFrame(this.frame)
  }

  /** Carousel → experience. Resolves when the product has settled. */
  enter(): Promise<void> {
    this.exiting = false
    return this.tweenTransition(1, this.reducedMotion ? 0.35 : 2)
  }

  /** Experience → carousel. Resolves when the carousel is whole again. */
  exit(): Promise<void> {
    this.exiting = true
    return this.tweenTransition(0, this.reducedMotion ? 0.3 : 1.6)
  }

  /** Scroll position, in chapters (2.5 = half-way through the third chapter). */
  setChapterPosition(position: number): void {
    this.target = position
    if (this.reducedMotion) this.position = position
    this.stage.requestRender()
  }

  setReducedMotion(reduced: boolean): void {
    this.reducedMotion = reduced
  }

  dispose(): void {
    gsap.killTweensOf(this.motion)
    this.removeFrame()
    this.removeResize()
    this.carousel.setActivePoseHook(null)
    this.carousel.setFocus(0, null)
    this.carousel.setAccentScale(1)
    this.applyLighting(0)
    for (const { effect } of this.atmospheres) effect.dispose()
    this.atmosphereGroup.removeFromParent()
    this.stage.requestRender()
  }

  private tweenTransition(to: number, duration: number): Promise<void> {
    return new Promise((resolve) => {
      gsap.to(this.motion, {
        transition: to,
        duration,
        ease: enterEase,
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
    // The other products leave a little ahead of the camera move.
    this.carousel.setFocus(clamp(t * 1.35), this.index)
    this.applyLighting(t)
    this.stage.requestRender()
  }

  private applyLighting(amount: number): void {
    const { lighting } = this.world
    const look = this.experience.lighting
    this.stage.renderer.toneMappingExposure = lerp(this.baseExposure, look.exposure, amount)
    lighting.key.intensity = this.baseKey * lerp(1, look.key, amount)
    lighting.rims.forEach((light, i) => {
      const base = this.baseRims[i]
      if (!base) return
      light.intensity = base.intensity * lerp(1, look.rim, amount)
      light.color.copy(base.color).lerp(this.rimTint, amount)
    })
    this.carousel.setAccentScale(
      lerp(1, look.accentIntensity / lightingConfig.accent.intensity, amount),
    )
  }

  /** Called by the carousel for the active product, with its own pose. */
  private readonly applyPose = (pose: ProductPose, viewport: Viewport): void => {
    const t = enterEase(clamp(this.motion.transition))
    if (t <= 0) return
    const narrow = isNarrowViewport(viewport)
    samplePose(narrow ? this.keyframes.narrow : this.keyframes.wide, this.position, this.sampled)
    if (this.reducedMotion) {
      // No spinning or leaning: the story is told by position and the lid only.
      this.sampled.turn = 0
      this.sampled.tiltX = 0
      this.sampled.tiltZ = 0
      this.sampled.lidTilt = 0
    }
    if (this.exiting) {
      // Return by the shortest way round, not by unwinding every turn.
      this.sampled.turn = Math.atan2(Math.sin(this.sampled.turn), Math.cos(this.sampled.turn))
    }

    // Carousel pose expressed in the same terms, then blended.
    const reference = Math.min(viewport.height, viewport.width / 0.72)
    const from = this.carouselPose
    from.x = pose.x / viewport.width
    from.y = pose.y / viewport.height
    from.size = pose.height / reference
    from.turn = pose.turnY
    from.tiltX = pose.tiltX
    from.tiltZ = pose.tiltZ
    from.lidLift = pose.lidLift
    from.lidTilt = pose.lidTilt
    from.glow = pose.glow
    const blended = blendPose(from, this.sampled, t, this.blended)
    poseToPixels(blended, viewport, this.pixels)

    pose.x = this.pixels.x
    pose.y = this.pixels.y
    pose.height = this.pixels.height
    pose.depth = lerp(pose.depth, 0, t)
    pose.turnY = blended.turn
    pose.tiltX = blended.tiltX
    pose.tiltZ = blended.tiltZ
    pose.lidLift = blended.lidLift
    pose.lidTilt = blended.lidTilt
    pose.glow = blended.glow
    pose.presence = lerp(pose.presence, 1, t)
  }

  private readonly layoutAtmospheres = (viewport: Viewport): void => {
    const unit = worldPerPixel(viewport.height, 0)
    const pixelRatio = this.stage.renderer.getPixelRatio()
    for (const { effect } of this.atmospheres) {
      effect.layout(viewport.width * unit, viewport.height * unit, pixelRatio, viewport.height)
    }
  }

  private readonly frame = (delta: number): boolean => {
    // Ease the product towards the scroll position: smooth on wheels that step.
    const gap = this.target - this.position
    if (Math.abs(gap) > 0.0005) {
      this.position += gap * (1 - Math.exp(-delta * FOLLOW_RATE))
    } else {
      this.position = this.target
    }

    const presence = clamp(this.motion.transition)
    let animating = Math.abs(this.target - this.position) > 0.0005
    if (!this.reducedMotion) this.time += delta
    for (const { effect, chapter } of this.atmospheres) {
      const opacity = atmosphereOpacity(this.position - chapter) * presence
      effect.update(this.time, opacity * (this.reducedMotion ? 0.45 : 0.95))
      if (opacity > 0.002 && !this.reducedMotion) animating = true
    }
    return animating
  }
}

/** Fades an ingredient's atmosphere in as its chapter arrives and out as it leaves. */
export function atmosphereOpacity(local: number): number {
  const rise = clamp((local + 0.35) / 0.55)
  const fall = 1 - clamp((local - 0.85) / 0.4)
  const value = Math.min(rise, fall)
  return value * value * (3 - 2 * value)
}
