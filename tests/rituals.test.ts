import { describe, expect, it } from 'vitest'
import { INITIAL_RITUAL_ID, getRitualAt, getRitualIndex, rituals } from '@/data/rituals'

describe('collection data', () => {
  it('has the eight collections in order', () => {
    expect(rituals.map((ritual) => ritual.id)).toEqual([
      'sakura',
      'yozakura',
      'ayurveda',
      'mehr',
      'karma',
      'jing',
      'hammam',
      'homme',
    ])
  })

  it('opens on Ayurveda', () => {
    expect(INITIAL_RITUAL_ID).toBe('ayurveda')
    expect(getRitualIndex(INITIAL_RITUAL_ID)).toBe(2)
  })

  it.each(rituals.map((ritual) => [ritual.id, ritual] as const))(
    '%s is complete',
    (_id, ritual) => {
      expect(ritual.ingredients.length).toBeGreaterThan(0)
      expect(ritual.sources.length).toBeGreaterThan(0)
      for (const color of Object.values(ritual.colors)) expect(color).toMatch(/^#[0-9A-F]{6}$/i)
      expect(ritual.officialUrl).toMatch(/^https:\/\/www\.rituals\.com\//)
      expect(ritual.fallbackImage).toMatch(/^\/images\/products\//)
    },
  )

  it('wraps indices in both directions', () => {
    expect(getRitualAt(-1).id).toBe('homme')
    expect(getRitualAt(8).id).toBe('sakura')
  })
})
