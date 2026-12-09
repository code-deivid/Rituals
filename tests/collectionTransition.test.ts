import { describe, expect, it } from 'vitest'
import {
  DEFAULT_COLLECTION_TRANSITION,
  askedTransition,
  resolveCollectionTransition,
} from '@/experience/collectionTransition'

describe('collection transition', () => {
  it('ships the optimised variant by default', () => {
    expect(DEFAULT_COLLECTION_TRANSITION).toBe('fluida')
    expect(resolveCollectionTransition(null)).toBe('fluida')
  })

  it('reads ?transicion= from the address', () => {
    expect(askedTransition('?transicion=original')).toBe('original')
    expect(askedTransition('?editor=1&transicion=fluida')).toBe('fluida')
    expect(askedTransition('')).toBeNull()
  })

  it('prefers the asked variant, then the build default', () => {
    expect(resolveCollectionTransition('original')).toBe('original')
    expect(resolveCollectionTransition('original', 'fluida')).toBe('original')
    expect(resolveCollectionTransition(null, 'original')).toBe('original')
  })

  it('ignores unknown values', () => {
    expect(resolveCollectionTransition('blur', 'original')).toBe('original')
    expect(resolveCollectionTransition('blur', 'nope')).toBe(DEFAULT_COLLECTION_TRANSITION)
  })
})
