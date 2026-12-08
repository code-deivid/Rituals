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
      'amsterdam',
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
      expect(ritual.officialUrl).toMatch(/^https:\/\/www\.rituals\.com\/es-es\/collection\//)
      expect(ritual.product.url).toMatch(/^https:\/\/www\.rituals\.com\/es-es\/.+\.html$/)
      expect(ritual.sources).toContain(ritual.product.url)
      // Files that do not exist yet stay null: no request is ever made for them.
      for (const path of [ritual.fallbackImage, ...Object.values(ritual.textures)]) {
        if (path !== null) expect(path).toMatch(/^\/(images|textures)\//)
      }
    },
  )

  it('represents Amsterdam Collection by its body cream, with white light', () => {
    const amsterdam = rituals.find((ritual) => ritual.id === 'amsterdam')
    expect(amsterdam?.name).toBe('Amsterdam Collection')
    expect(amsterdam?.product.name).toBe('Amsterdam Collection Body Cream')
    expect(amsterdam?.product.volume).toBe('220 ml')
    expect(amsterdam?.ingredients.map((i) => i.name)).toEqual(['Tulipán holandés', 'Yuzu'])
    expect(amsterdam?.colors.light).toBe('#FFFFFF')
    expect(amsterdam?.model.glbUrl).toBe('/models/amsterdam-final.glb')
  })

  it('no longer includes Homme', () => {
    expect(rituals.some((ritual) => (ritual.id as string) === 'homme')).toBe(false)
  })

  it('keeps Hammam product ingredients apart from the collection (rosemary)', () => {
    const hammam = rituals.find((ritual) => ritual.id === 'hammam')
    expect(hammam?.ingredients.map((i) => i.name)).toEqual(['Aceite de argán', 'Eucalipto'])
    expect(hammam?.collectionIngredients).toContain('Romero')
  })

  it('wraps indices in both directions', () => {
    expect(getRitualAt(-1).id).toBe('amsterdam')
    expect(getRitualAt(8).id).toBe('sakura')
  })
  it('uses a final GLB for every collection', () => {
    const procedural = rituals.filter((ritual) => !ritual.model.glbUrl).map((ritual) => ritual.id)
    expect(procedural).toEqual([])
  })

  it('never points two collections to the same GLB', () => {
    const urls = rituals.flatMap((ritual) => (ritual.model.glbUrl ? [ritual.model.glbUrl] : []))
    expect(new Set(urls).size).toBe(urls.length)
  })

  it('leaves the embedded GLB labels untouched (no external label textures)', () => {
    for (const ritual of rituals) if (ritual.model.glbUrl) expect(ritual.textures.label).toBeNull()
  })

  it('points every GLB to a file in public/ with the exact same case', () => {
    // Vercel builds on Linux, where paths are case-sensitive.
    const files = Object.keys(import.meta.glob('../public/models/*.glb')).map((path) =>
      path.replace('../public/models/', ''),
    )
    for (const ritual of rituals) {
      const url = ritual.model.glbUrl
      if (!url) continue
      expect(url).toMatch(/^\/models\/[a-z0-9-]+\.glb$/)
      expect(files).toContain(url.slice('/models/'.length))
    }
  })
})
