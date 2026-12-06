import { describe, expect, it } from 'vitest'
import { ritualFromHash } from '@/composables/useExperienceNavigation'
import { experiences, getExperience, hasExperience } from '@/data/experiences'
import { rituals } from '@/data/rituals'
import { atmosphereOpacity } from '@/three/ritual/RitualDirector'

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

      it('tells the story in order: intro, opening, ingredients, closing', () => {
        const kinds = experience.chapters.map((chapter) => chapter.kind)
        expect(kinds[0]).toBe('intro')
        expect(kinds.at(-1)).toBe('closing')
        expect(kinds).toContain('opening')
        for (const chapter of experience.chapters) expect(chapter.length).toBeGreaterThan(0)
      })

      it('references existing ingredients and marks provisional visuals', () => {
        const used = experience.chapters
          .filter((chapter) => chapter.kind === 'ingredient')
          .map((chapter) => chapter.ingredient)
        expect(used).toEqual(experience.ingredients.map((_, index) => index))
        for (const ingredient of experience.ingredients) {
          expect(ingredient.text.length).toBeGreaterThan(20)
          if (ingredient.visual.kind === 'atmosphere') expect(ingredient.provisional).toBe(true)
        }
      })

      it('pins every keyframe inside the story', () => {
        for (const set of [experience.choreography.wide, experience.choreography.narrow]) {
          expect(set[0]).toMatchObject({ chapter: 0, at: 0 })
          for (const keyframe of set) {
            expect(keyframe.chapter).toBeGreaterThanOrEqual(0)
            expect(keyframe.chapter).toBeLessThan(experience.chapters.length)
            expect(keyframe.at).toBeGreaterThanOrEqual(0)
            expect(keyframe.at).toBeLessThanOrEqual(1)
          }
        }
      })

      it('cites official sources', () => {
        expect(experience.sources.length).toBeGreaterThan(0)
        for (const source of experience.sources)
          expect(source).toMatch(/^https:\/\/www\.rituals\.com\//)
      })
    })
  }

  it('reads the route of a collection with an experience only', () => {
    expect(ritualFromHash('#ritual/ayurveda')).toBe('ayurveda')
    expect(ritualFromHash('#ritual/mehr')).toBeNull()
    expect(ritualFromHash('#ritual/unknown')).toBeNull()
    expect(ritualFromHash('')).toBeNull()
  })

  it('fades each ingredient atmosphere in and out around its chapter', () => {
    expect(atmosphereOpacity(-1)).toBe(0)
    expect(atmosphereOpacity(0.5)).toBe(1)
    expect(atmosphereOpacity(2)).toBe(0)
  })
})
