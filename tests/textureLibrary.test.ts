import { NoColorSpace, SRGBColorSpace, Texture } from 'three'
import { describe, expect, it, vi } from 'vitest'
import { rituals } from '@/data/rituals'
import { externalTextureRequests } from '@/three/models/modelContext'
import { TextureLibrary } from '@/three/materials/textureLibrary'

describe('TextureLibrary', () => {
  it('makes no request for null texture fields', async () => {
    const fetcher = vi.fn(() => Promise.resolve(new Texture()))
    const library = new TextureLibrary(8, fetcher)
    for (const ritual of rituals) {
      const requests = externalTextureRequests(ritual)
      await Promise.all(Object.values(requests).map((r) => library.acquire(r)))
    }
    expect(fetcher).not.toHaveBeenCalled()
    expect(library.size).toBe(0)
  })

  it('requests each file once, sets colour space and anisotropy, frees on last release', async () => {
    const texture = new Texture()
    const dispose = vi.spyOn(texture, 'dispose')
    const fetcher = vi.fn(() => Promise.resolve(texture))
    const library = new TextureLibrary(8, fetcher)
    const request = { url: '/textures/x/label.webp', role: 'color' as const }

    const [a, b] = await Promise.all([library.acquire(request), library.acquire(request)])
    expect(fetcher).toHaveBeenCalledTimes(1)
    expect(a).toBe(b)
    expect(texture.colorSpace).toBe(SRGBColorSpace)
    expect(texture.anisotropy).toBe(8)

    library.release(request)
    expect(dispose).not.toHaveBeenCalled()
    library.release(request)
    expect(dispose).toHaveBeenCalledTimes(1)
    expect(library.size).toBe(0)
  })

  it('stores height maps linearly', async () => {
    const texture = new Texture()
    const library = new TextureLibrary(4, () => Promise.resolve(texture))
    await library.acquire({ url: '/textures/x/lid-bump.webp', role: 'data' })
    expect(texture.colorSpace).toBe(NoColorSpace)
  })

  it('resolves to null when a file fails, so the fallback is used', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const library = new TextureLibrary(4, () => Promise.reject(new Error('404')))
    await expect(
      library.acquire({ url: '/textures/missing.webp', role: 'color' }),
    ).resolves.toBeNull()
    expect(warn).toHaveBeenCalled()
    warn.mockRestore()
  })
})
