import { NoColorSpace, RepeatWrapping, SRGBColorSpace, TextureLoader, type Texture } from 'three'

/**
 * How a texture's pixels are interpreted:
 * - `color`: albedo / printed artwork, stored in sRGB;
 * - `data`: height, roughness and other measurements, stored linearly.
 */
export type TextureRole = 'color' | 'data'

export interface TextureRequest {
  url: string
  role: TextureRole
  /** Wraps around a lathe (lids): repeat horizontally. */
  repeatX?: boolean
}

export type TextureFetcher = (url: string) => Promise<Texture>

interface Entry {
  promise: Promise<Texture | null>
  texture: Texture | null
  users: number
}

const defaultFetcher: TextureFetcher = (url) => new TextureLoader().loadAsync(url)

/**
 * Loads the external textures declared in the collection data.
 *
 * - Only paths that are actually declared are requested; a missing (`null`)
 *   field never produces a request.
 * - Each file is requested once and shared; it is released when its last user
 *   lets it go.
 * - A file that fails to load resolves to `null` (and is not retried), so the
 *   caller falls back to the procedural texture.
 */
export class TextureLibrary {
  private readonly entries = new Map<string, Entry>()
  private readonly anisotropy: number
  private readonly fetcher: TextureFetcher

  constructor(anisotropy: number, fetcher: TextureFetcher = defaultFetcher) {
    this.anisotropy = anisotropy
    this.fetcher = fetcher
  }

  acquire(request: TextureRequest | null): Promise<Texture | null> {
    if (!request) return Promise.resolve(null)
    const key = this.key(request)
    let entry = this.entries.get(key)
    if (!entry) {
      const created: Entry = { promise: Promise.resolve(null), texture: null, users: 0 }
      created.promise = this.fetcher(request.url).then(
        (texture) => {
          this.configure(texture, request)
          created.texture = texture
          return texture
        },
        (error: unknown) => {
          console.warn(
            `[rituals] Texture "${request.url}" could not be loaded; using the fallback.`,
            error,
          )
          return null
        },
      )
      entry = created
      this.entries.set(key, entry)
    }
    entry.users++
    return entry.promise
  }

  release(request: TextureRequest | null): void {
    if (!request) return
    const key = this.key(request)
    const entry = this.entries.get(key)
    if (!entry) return
    entry.users--
    if (entry.users <= 0) {
      entry.texture?.dispose()
      this.entries.delete(key)
    }
  }

  dispose(): void {
    for (const entry of this.entries.values()) entry.texture?.dispose()
    this.entries.clear()
  }

  /** Number of files currently held (for tests and debugging). */
  get size(): number {
    return this.entries.size
  }

  private key(request: TextureRequest): string {
    return `${request.role}:${request.url}`
  }

  private configure(texture: Texture, request: TextureRequest): void {
    texture.colorSpace = request.role === 'color' ? SRGBColorSpace : NoColorSpace
    texture.anisotropy = this.anisotropy
    if (request.repeatX) texture.wrapS = RepeatWrapping
    texture.needsUpdate = true
  }
}
