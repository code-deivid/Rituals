import type { WebGLRenderer } from 'three'
import type { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js'
import { measureSince } from '@/utils/perfMarks'

/**
 * Workers transcoding KTX2 textures. Products are prepared one at a time
 * (ProductCarousel), so two are enough for the textures of one model, and
 * each worker keeps its own copy of the transcoder.
 */
const WORKERS = 2

/** The GPU formats Basis Universal can be transcoded to without decompressing. */
const COMPRESSED_FORMATS = [
  'WEBGL_compressed_texture_astc',
  'EXT_texture_compression_bptc',
  'WEBGL_compressed_texture_etc',
  'WEBGL_compressed_texture_etc1',
  'WEBGL_compressed_texture_s3tc',
] as const

/** The compressed formats `renderer` offers, by extension name. */
export function compressedFormatsOf(renderer: WebGLRenderer): string[] {
  return COMPRESSED_FORMATS.filter((name) => renderer.extensions.has(name))
}

/**
 * The single KTX2 loader of the WebGL world (Phase 4.4).
 *
 * - Created on first use, and its code loaded then (a chunk of its own): with
 *   the original GLB files neither the loader nor the transcoder (≈ 0.6 MB,
 *   served by Vite next to three's KTX2Loader, always the matching version)
 *   is ever downloaded.
 * - One instance for every product: the transcoder is downloaded and compiled
 *   once, and its workers are shared.
 * - `usable` is false when the device has no compressed texture format: Basis
 *   would then be transcoded to uncompressed RGBA, no lighter on the GPU than
 *   the PNG textures, so the original files are loaded instead.
 * - Disposed with the world (its workers are terminated).
 */
export class Ktx2Textures {
  private instance: Promise<KTX2Loader> | null = null
  readonly formats: string[]
  private readonly renderer: WebGLRenderer
  private disposed = false
  private warming = false

  constructor(renderer: WebGLRenderer) {
    this.renderer = renderer
    this.formats = compressedFormatsOf(renderer)
  }

  get usable(): boolean {
    return this.formats.length > 0
  }

  /** The loader; its code failing to download is retried by the next product. */
  loader(): Promise<KTX2Loader> {
    if (!this.instance) {
      const pending = import('three/addons/loaders/KTX2Loader.js').then(({ KTX2Loader }) => {
        if (this.disposed) throw new Error('KTX2 textures disposed.')
        return new KTX2Loader().setWorkerLimit(WORKERS).detectSupport(this.renderer)
      })
      pending.catch(() => {
        if (this.instance === pending) this.instance = null
      })
      this.instance = pending
    }
    return this.instance
  }

  /**
   * Starts loading the loader and the transcoder now (when the download of a
   * KTX2 file starts), so they are ready when its textures are, instead of
   * after it.
   */
  warmUp(): void {
    if (!this.usable || this.warming) return
    this.warming = true
    const start = performance.now()
    this.loader()
      // Loader code and transcoder downloaded. The workers are created, and
      // compile the transcoder, with the first file they transcode.
      .then((loader) => loader.init())
      .then(() => {
        measureSince('ktx2-init', start)
      })
      .catch(() => {
        this.warming = false
      })
  }

  dispose(): void {
    this.disposed = true
    void this.instance?.then(
      (loader) => {
        loader.dispose()
      },
      () => undefined,
    )
    this.instance = null
  }
}
