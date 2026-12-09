import { NoColorSpace, RepeatWrapping, SRGBColorSpace, Texture } from 'three'
import { describe, expect, it, vi } from 'vitest'
import { SharedTextureCache, digestBytes, textureKey } from '@/three/materials/sharedTextures'

function texture(configure?: (texture: Texture) => void): Texture {
  const created = new Texture({ width: 1024, height: 512 })
  created.colorSpace = SRGBColorSpace
  created.flipY = false
  created.anisotropy = 8
  configure?.(created)
  return created
}

describe('textureKey', () => {
  it('is the same for identical images and parameters', () => {
    expect(textureKey(texture(), 'abc', 'image/png')).toBe(
      textureKey(texture(), 'abc', 'image/png'),
    )
  })

  it('tells apart any difference that changes how the texture is sampled', () => {
    const base = textureKey(texture(), 'abc', 'image/png')
    const variants: ((t: Texture) => void)[] = [
      (t) => (t.colorSpace = NoColorSpace),
      (t) => (t.wrapS = RepeatWrapping),
      (t) => (t.anisotropy = 4),
      (t) => (t.channel = 1),
      (t) => (t.flipY = true),
      (t) => (t.generateMipmaps = false),
      (t) => t.repeat.set(2, 1),
      (t) => t.offset.set(0.5, 0),
      (t) => (t.rotation = 0.1),
      (t) => (t.image = { width: 512, height: 512 }),
    ]
    for (const change of variants) {
      expect(textureKey(texture(change), 'abc', 'image/png')).not.toBe(base)
    }
    expect(textureKey(texture(), 'abd', 'image/png')).not.toBe(base)
    expect(textureKey(texture(), 'abc', 'image/jpeg')).not.toBe(base)
  })
})

describe('SharedTextureCache', () => {
  it('returns the first texture to every identical user and counts them', () => {
    const cache = new SharedTextureCache()
    const first = texture()
    const second = texture()
    expect(cache.share('k', first)).toBe(first)
    expect(cache.share('k', second)).toBe(first)
    expect(cache.usersOf(first)).toBe(2)
    expect(cache.has(first)).toBe(true)
    expect(cache.has(second)).toBe(false)
    expect(cache.size).toBe(1)
  })

  it('disposes a shared texture only when its last user releases it', () => {
    const cache = new SharedTextureCache()
    const shared = texture()
    const dispose = vi.spyOn(shared, 'dispose')
    cache.share('k', shared)
    cache.share('k', texture())
    cache.release(shared)
    expect(dispose).not.toHaveBeenCalled()
    expect(cache.usersOf(shared)).toBe(1)
    cache.release(shared)
    expect(dispose).toHaveBeenCalledOnce()
    expect(cache.size).toBe(0)
    // A release too many, or of a texture never shared, changes nothing.
    cache.release(shared)
    cache.release(texture())
    expect(dispose).toHaveBeenCalledOnce()
  })

  it('keeps different keys apart and frees everything on dispose', () => {
    const cache = new SharedTextureCache()
    const a = texture()
    const b = texture()
    const disposeA = vi.spyOn(a, 'dispose')
    const disposeB = vi.spyOn(b, 'dispose')
    expect(cache.share('a', a)).toBe(a)
    expect(cache.share('b', b)).toBe(b)
    cache.dispose()
    expect(disposeA).toHaveBeenCalledOnce()
    expect(disposeB).toHaveBeenCalledOnce()
    expect(cache.size).toBe(0)
  })
})

describe('digestBytes', () => {
  it('hashes contents, not identity', async () => {
    const one = new Uint8Array([1, 2, 3]).buffer
    const same = new Uint8Array([1, 2, 3]).buffer
    const other = new Uint8Array([1, 2, 4]).buffer
    const digest = await digestBytes(one)
    expect(digest).toMatch(/^[0-9a-f]{64}$/)
    expect(await digestBytes(same)).toBe(digest)
    expect(await digestBytes(other)).not.toBe(digest)
  })
})
