import { describe, expect, it } from 'vitest'
import { getCarouselScene } from '@/data/carouselScenes'
import { rituals } from '@/data/rituals'
import { stagedAnchor, transformPose } from '@/experience/choreography'
import { IDENTITY_TRANSFORM, defaultStaging } from '@/experience/compositionSchema'
import { contactShadow } from '@/experience/contactShadow'
import { computeCarouselMetrics, computeProductPose } from '@/three/carousel/carouselLayout'
import {
  applyStage,
  carouselFraming,
  carouselStage,
  poseBase,
  stageWeight,
} from '@/three/carousel/carouselStage'

const ayurveda = getCarouselScene('ayurveda')
const look = { opacity: 0.6, size: 1.4, offsetX: 0.1, offsetZ: 0.5 }

describe('carousel settings', () => {
  it('exist for every collection, each with its own photograph and pedestal', () => {
    const staged = rituals.filter((ritual) => ritual.carouselScene)
    expect(staged).toHaveLength(rituals.length)
    const sources = new Set(staged.map((ritual) => ritual.carouselScene?.photo.source.src))
    expect(sources.size).toBe(rituals.length)
    for (const ritual of staged) {
      expect(ritual.carouselScene?.photo.source.src).toBe(`/images/carousel/${ritual.id}.webp`)
    }
    // Measured on each photograph, never copied from another one.
    const pedestals = new Set(
      staged.map((ritual) => {
        const framing = ritual.carouselScene?.framing.wide
        return `${String(framing?.contactX)}/${String(framing?.contactY)}/${String(framing?.pedestalWidth)}`
      }),
    )
    expect(pedestals.size).toBe(rituals.length)
  })

  it('describe each optimised variant as a crop of its source, inside it', () => {
    for (const ritual of rituals) {
      const photo = ritual.carouselScene?.photo
      if (!photo) throw new Error(`${ritual.id}: missing photograph`)
      for (const variant of [photo.desktop, photo.mobile]) {
        if (!variant) continue
        expect(variant.src).toMatch(new RegExp(`^/images/carousel/generated/${ritual.id}/`))
        expect(variant.crop.left).toBeGreaterThanOrEqual(0)
        expect(variant.crop.top).toBeGreaterThanOrEqual(0)
        expect(variant.crop.left + variant.crop.width).toBeLessThanOrEqual(1.0001)
        expect(variant.crop.top + variant.crop.height).toBeLessThanOrEqual(1.0001)
        // Never upscaled.
        expect(variant.width).toBeLessThanOrEqual(photo.source.width * variant.crop.width + 1)
      }
    }
  })

  it('put the active product on the measured pedestal at every size', () => {
    for (const ritual of rituals) {
      const scene = ritual.carouselScene
      if (!scene) throw new Error(`${ritual.id}: missing setting`)
      for (const viewport of [
        { width: 1920, height: 1080 },
        { width: 1440, height: 900 },
        { width: 1024, height: 768 },
        { width: 768, height: 1024 },
        { width: 390, height: 844 },
        { width: 320, height: 568 },
      ]) {
        const metrics = computeCarouselMetrics(viewport)
        const stage = carouselStage(scene, viewport, metrics.activeHeight)
        const framing = carouselFraming(scene, viewport)
        // The pedestal is on screen, with room for the product's width.
        const surface = stage.rect.top + framing.contactY * stage.rect.height
        expect(surface).toBeGreaterThan(viewport.height * 0.35)
        expect(surface).toBeLessThan(viewport.height * 0.85)
        expect(Math.abs(stage.x - viewport.width / 2)).toBeLessThan(viewport.width * 0.05)
        expect(stage.width).toBeLessThan(framing.pedestalWidth * stage.rect.width)
        // The product stays close to where the carousel draws it: the texts never move.
        expect(Math.abs(stage.y - metrics.activeBottom)).toBeLessThan(metrics.activeHeight * 0.45)
      }
    }
  })

  it('leaves the pedestal smoothly as the product glides away', () => {
    expect(stageWeight(0)).toBe(1)
    expect(stageWeight(1)).toBe(0)
    expect(stageWeight(-1)).toBe(0)
    expect(stageWeight(0.5)).toBeCloseTo(0.5)
    expect(stageWeight(0.2)).toBeGreaterThan(stageWeight(0.4))
  })

  it('stands the active pose on the stage and lifts it with the editor transform', () => {
    if (!ayurveda) throw new Error('missing setting')
    const viewport = { width: 1440, height: 900 }
    const metrics = computeCarouselMetrics(viewport)
    const base = carouselStage(ayurveda, viewport, metrics.activeHeight)
    const pose = applyStage(computeProductPose(0, 0, 8, metrics), base, 1)
    const foot = poseBase(pose, ayurveda.productAspect)
    expect(foot.y).toBeCloseTo(base.y, 0)
    expect(foot.x).toBeCloseTo(base.x, 5)

    const staging = defaultStaging()
    staging.product = { ...IDENTITY_TRANSFORM, y: -0.05, scale: 1.2, rotateY: 45 }
    const lifted = carouselStage(ayurveda, viewport, metrics.activeHeight, staging)
    expect(lifted.lift).toBeCloseTo(0.05 * lifted.rect.height)
    expect(lifted.height).toBeCloseTo(base.height * 1.2)
    expect(lifted.turn).toBeCloseTo(Math.PI / 4)
  })
})

describe('contact shadow', () => {
  it('softens, widens and fades when the product is lifted', () => {
    const input = { x: 500, y: 600, width: 200, surfaceRatio: 0.07 }
    const standing = contactShadow(input, look)
    // `y` is where the base is: 80 px above the surface.
    const lifted = contactShadow({ ...input, y: input.y - 80, lift: 80 }, look)
    expect(lifted.cast.width).toBeGreaterThan(standing.cast.width)
    expect(lifted.cast.blur).toBeGreaterThan(standing.cast.blur)
    expect(lifted.cast.strength).toBeLessThan(standing.cast.strength)
    expect(lifted.occlusion.strength).toBeLessThan(standing.occlusion.strength)
    // It stays on the surface: the product rises, its shadow does not.
    expect(lifted.cast.top + lifted.cast.height / 2).toBeCloseTo(
      standing.cast.top + standing.cast.height / 2,
      0,
    )
  })

  it('scales with the product and follows its position', () => {
    const small = contactShadow({ x: 300, y: 500, width: 100, surfaceRatio: 0.07 }, look)
    const big = contactShadow({ x: 400, y: 500, width: 200, surfaceRatio: 0.07 }, look)
    expect(big.cast.width).toBeCloseTo(small.cast.width * 2)
    expect(
      big.cast.left + big.cast.width / 2 - (small.cast.left + small.cast.width / 2),
    ).toBeCloseTo(100 + (200 - 100) * look.offsetX, 0)
    const none = contactShadow({ x: 300, y: 500, width: 100, surfaceRatio: 0.07, amount: 0 }, look)
    expect(none.cast.strength).toBe(0)
  })
})

describe('zone staging', () => {
  const anchor = {
    x: 700,
    y: 600,
    surfaceY: 590,
    surfaceRatio: 0.07,
    productHeight: 300,
    productWidth: 340,
  }
  const rect = { left: 0, top: 0, width: 1400, height: 900 }

  it('is the identity without edits', () => {
    expect(stagedAnchor(anchor as never, rect as never, null)).toBe(anchor)
    const pose = { x: 0.5, y: 0.5, size: 1, depth: 0, turn: 0, tiltX: 0, tiltZ: 0, glow: 0 }
    expect(transformPose(pose, null)).toBe(pose)
  })

  it('moves, lifts and scales the product in picture fractions', () => {
    const staging = defaultStaging()
    staging.product = { ...IDENTITY_TRANSFORM, x: 0.1, y: -0.02, scale: 1.5, rotateZ: 10 }
    const staged = stagedAnchor(anchor as never, rect, staging)
    expect(staged.x).toBeCloseTo(700 + 140)
    expect(staged.productHeight).toBeCloseTo(450)
    expect(staged.lift).toBeCloseTo(18)
    expect(staged.lean).toBeCloseTo((10 * Math.PI) / 180)
    // Lifted: the surface (and its shadow) stays where it was.
    expect(staged.surfaceY).toBe(590)
  })
})
