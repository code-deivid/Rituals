import { describe, expect, it } from 'vitest'
import { ritualFromHash } from '@/composables/useExperienceNavigation'
import { experiences, getExperience, hasExperience } from '@/data/experiences'
import { rituals } from '@/data/rituals'
import { ZONES } from '@/types/experience'

describe('ritual experiences', () => {
  it('only Ayurveda has an experience so far', () => {
    expect(Object.keys(experiences)).toEqual(['ayurveda'])
    expect(hasExperience('ayurveda')).toBe(true)
    expect(hasExperience('mehr')).toBe(false)
    expect(getExperience('mehr')).toBeNull()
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

      it('keeps the product closed and front-on in the presentation zone', () => {
        expect(experience.poses.wide.presentation.turn).toBe(0)
        expect(experience.poses.narrow.presentation.turn).toBe(0)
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
    expect(ritualFromHash('#ritual/mehr')).toBeNull()
    expect(ritualFromHash('#ritual/unknown')).toBeNull()
    expect(ritualFromHash('')).toBeNull()
  })
})
