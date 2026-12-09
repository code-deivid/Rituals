import type { Texture } from 'three'

/**
 * Textures shared between products, by content.
 *
 * Several GLB files embed the same image (the lids of Mehr, Karma and
 * Amsterdam; Sakura, Yozakura and Jing). Each file is still loaded on its own,
 * but its textures are looked up here first: a texture whose image bytes
 * (SHA-256) and every sampling parameter are identical to one already in use is
 * replaced by it, so the image is decoded, uploaded and kept on the GPU once.
 *
 * Safety:
 * - only exact matches are shared: same bytes, same colour space, wrapping,
 *   filters, mipmaps, anisotropy, UV channel, transform, format… (`textureKey`);
 * - every user counts: `share` adds one, `release` removes one, and the texture
 *   is disposed only when the last user has released it;
 * - the textures themselves are never modified after they are shared.
 */
export class SharedTextureCache {
  private readonly entries = new Map<string, { texture: Texture; users: number }>()
  private readonly keys = new Map<Texture, string>()

  /**
   * The texture to use for `key`: the one already shared, or `texture`, which
   * becomes the shared one. Either way the caller is one more user.
   */
  share(key: string, texture: Texture): Texture {
    const entry = this.entries.get(key)
    if (entry) {
      entry.users++
      return entry.texture
    }
    this.entries.set(key, { texture, users: 1 })
    this.keys.set(texture, key)
    return texture
  }

  /** True when `texture` is managed here (and must be released, never disposed). */
  has(texture: Texture): boolean {
    return this.keys.has(texture)
  }

  /** Users of the shared texture (0 when it is not shared). */
  usersOf(texture: Texture): number {
    const key = this.keys.get(texture)
    return key === undefined ? 0 : (this.entries.get(key)?.users ?? 0)
  }

  /** One user less; the last one disposes the texture. */
  release(texture: Texture): void {
    const key = this.keys.get(texture)
    if (key === undefined) return
    const entry = this.entries.get(key)
    if (!entry) return
    entry.users--
    if (entry.users > 0) return
    this.entries.delete(key)
    this.keys.delete(texture)
    disposeTexture(texture)
  }

  get size(): number {
    return this.entries.size
  }

  dispose(): void {
    for (const { texture } of this.entries.values()) disposeTexture(texture)
    this.entries.clear()
    this.keys.clear()
  }
}

/** Frees the GPU copy and, for decoded bitmaps, the decoded pixels too. */
export function disposeTexture(texture: Texture): void {
  texture.dispose()
  closeBitmap(texture.image)
}

export function closeBitmap(image: unknown): void {
  if (typeof ImageBitmap !== 'undefined' && image instanceof ImageBitmap) image.close()
}

/**
 * Everything that makes two textures look the same once sampled: the image
 * (its digest, type and size) and every sampling and upload parameter.
 */
export function textureKey(texture: Texture, digest: string, mimeType: string): string {
  const image = texture.image as { width?: number; height?: number } | null
  return JSON.stringify([
    digest,
    mimeType,
    image?.width ?? 0,
    image?.height ?? 0,
    texture.colorSpace,
    texture.flipY,
    texture.wrapS,
    texture.wrapT,
    texture.magFilter,
    texture.minFilter,
    texture.generateMipmaps,
    texture.anisotropy,
    texture.channel,
    texture.format,
    texture.type,
    texture.internalFormat,
    texture.premultiplyAlpha,
    texture.unpackAlignment,
    texture.mapping,
    texture.offset.toArray(),
    texture.repeat.toArray(),
    texture.center.toArray(),
    texture.rotation,
    texture.matrixAutoUpdate,
    texture.matrixAutoUpdate ? null : texture.matrix.toArray(),
  ])
}

/** Hex SHA-256 of some bytes, or `null` where Web Crypto is unavailable (insecure origin). */
export async function digestBytes(bytes: ArrayBuffer): Promise<string | null> {
  const subtle = (globalThis.crypto as Crypto | undefined)?.subtle
  if (!subtle) return null
  try {
    const hash = new Uint8Array(await subtle.digest('SHA-256', bytes))
    return Array.from(hash, (byte) => byte.toString(16).padStart(2, '0')).join('')
  } catch {
    return null
  }
}
