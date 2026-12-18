import { describe, expect, it } from 'vitest'
import { ritualFromHash } from '@/composables/useExperienceNavigation'
import { experiences, getExperience, hasExperience } from '@/data/experiences'
import { rituals } from '@/data/rituals'
import sceneImages from '@/data/sceneImages.json'
import { ZONES } from '@/types/experience'

describe('ritual experiences', () => {
  it('registers the eight collections, one experience each', () => {
    expect(Object.keys(experiences).sort()).toEqual(rituals.map((ritual) => ritual.id).sort())
    for (const ritual of rituals) {
      expect(hasExperience(ritual.id)).toBe(true)
      expect(getExperience(ritual.id)?.ritualId).toBe(ritual.id)
    }
  })

  for (const experience of Object.values(experiences)) {
    describe(experience.ritualId, () => {
      const ritual = rituals.find((entry) => entry.id === experience.ritualId)

      it('belongs to a collection with a GLB and an official link', () => {
        expect(ritual).toBeDefined()
        expect(ritual?.model.glbUrl).toMatch(/^\/models\/.+\.glb$/)
        expect(ritual?.officialUrl).toMatch(/^https:\/\/www\.rituals\.com\//)
      })

      it('has ingredients with text, and images under /images/ingredients or none yet', () => {
        expect(experience.ingredients.length).toBeGreaterThan(0)
        for (const ingredient of experience.ingredients) {
          expect(ingredient.text.length).toBeGreaterThan(20)
          if (ingredient.image) {
            expect(ingredient.image.src).toMatch(/^\/images\/ingredients\/.+\.(webp|avif|jpg|png)$/)
            expect(ingredient.image.alt.length).toBeGreaterThan(0)
          }
        }
      })

      it('has properties to show beside the product', () => {
        expect(experience.properties.items.length).toBeGreaterThan(0)
        expect(experience.closing.quote.length).toBeGreaterThan(10)
      })

      it('defines a pose for every zone, on wide and narrow screens, always on screen', () => {
        for (const set of [experience.poses.wide, experience.poses.narrow]) {
          for (const kind of ZONES) {
            const pose = set[kind]
            expect(pose.x).toBeGreaterThan(0.1)
            expect(pose.x).toBeLessThan(0.9)
            // The product may be cropped by the bottom edge, never pushed out of view.
            expect(pose.y - pose.size / 2).toBeLessThan(0.75)
            expect(pose.size).toBeGreaterThan(0.2)
          }
        }
      })

      it('has no presentation zone: the carousel presents the product', () => {
        expect(Object.keys(experience.poses.wide).sort()).toEqual([...ZONES].sort())
        expect(Object.keys(experience.poses.narrow).sort()).toEqual([...ZONES].sort())
        expect('presentation' in experience).toBe(false)
      })

      it('describes its scenes with valid framing, lighting and images or none yet', () => {
        const scenes = Object.values(experience.scenes)
        expect(scenes.length).toBeGreaterThan(0)
        for (const scene of scenes) {
          for (const key of ['wide', 'narrow'] as const) {
            const framing = scene.framing[key]
            for (const value of [
              framing.focusX,
              framing.focusY,
              framing.contactX,
              framing.contactY,
            ]) {
              expect(value).toBeGreaterThanOrEqual(0)
              expect(value).toBeLessThanOrEqual(1)
            }
            expect(framing.pedestalWidth).toBeGreaterThan(0.1)
            expect(framing.productScale).toBeGreaterThan(0.2)
            expect(framing.productScale).toBeLessThan(1)
            expect(framing.surfaceRatio).toBeGreaterThan(0)
            expect(framing.surfaceRatio).toBeLessThan(0.3)
            expect(Math.abs(framing.tilt)).toBeLessThan(0.2)
            // Room for the words above the pedestal.
            expect(framing.contactY).toBeGreaterThan(0.6)
            const image = scene.image[key]
            if (image) {
              expect(image.src).toMatch(/^\/images\/scenes\//)
              expect(image.width).toBe(framing.width)
              expect(image.height).toBe(framing.height)
            }
          }
          // A dedicated portrait picture must be vertical.
          const { wide, narrow } = scene.image
          if (narrow && narrow.src !== wide?.src) {
            expect(scene.framing.narrow.height).toBeGreaterThan(scene.framing.narrow.width)
          }
          // Optimised variants (npm run optimize:images) of the same photograph
          // (a PNG master is drawn through its full-size WebP, never itself).
          if (scene.photo && scene.pedestal !== false) {
            const wide = scene.image.wide?.src ?? ''
            if (wide.endsWith('.png')) {
              // Its full-size WebP, or (master deleted by the user) its desktop variant.
              expect(scene.photo.source.src).toMatch(
                /\/generated\/scene-wide(-2)?\/(?:full|desktop)\.webp$/,
              )
            } else {
              // A master the user deleted after its variants were made (manifest
              // `missing`) is never requested: its desktop variant stands in for it.
              const manifest = (
                sceneImages as {
                  photos: Record<string, { source: { missing?: boolean } } | undefined>
                }
              ).photos[wide]
              expect(scene.photo.source.src).toBe(
                manifest?.source.missing ? scene.photo.desktop?.src : wide,
              )
            }
            expect(scene.photo.source.width / scene.photo.source.height).toBeCloseTo(
              scene.framing.wide.width / scene.framing.wide.height,
              2,
            )
            expect(scene.photo.desktop?.src).toMatch(/\/generated\/scene-wide(-2)?\/desktop\.webp$/)
          }
          expect(scene.shadow.opacity).toBeGreaterThan(0)
          expect(scene.shadow.opacity).toBeLessThanOrEqual(1)
          expect(scene.lighting.exposure).toBeGreaterThan(0)
        }
      })

      it('cites official sources', () => {
        expect(experience.sources.length).toBeGreaterThan(0)
        for (const source of experience.sources) {
          expect(source).toMatch(/^https:\/\/www\.rituals\.com\//)
        }
      })
    })
  }

  it('reads the route of a collection with an experience only', () => {
    expect(ritualFromHash('#ritual/ayurveda')).toBe('ayurveda')
    expect(ritualFromHash('#ritual/sakura')).toBe('sakura')
    expect(ritualFromHash('#ritual/yozakura')).toBe('yozakura')
    expect(ritualFromHash('#ritual/mehr')).toBe('mehr')
    expect(ritualFromHash('#ritual/karma')).toBe('karma')
    expect(ritualFromHash('#ritual/unknown')).toBeNull()
    expect(ritualFromHash('')).toBeNull()
  })
})
