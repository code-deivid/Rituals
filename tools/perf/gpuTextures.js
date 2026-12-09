// DIAGNOSTIC TOOL (not part of the app bundle): injected with addInitScript
// before the page runs (Phase 4.4). Records every texture upload to WebGL:
// compressed (format, size, bytes of each mip level) or not (texImage2D /
// texStorage2D / texSubImage2D, with an estimate of the bytes), the texture it
// went to, and deletions, so the page can report:
// - `window.__gpuTextures.uploaded()`: everything uploaded so far (cumulative);
// - `window.__gpuTextures.resident()`: textures still alive, with their size
//   (estimated resident GPU memory: the driver may pad or keep extra copies).
;(() => {
  const NAMES = {
    0x8e8c: 'BC7 (BPTC)',
    0x8e8d: 'BC7 sRGB (BPTC)',
    0x83f0: 'BC1 (S3TC DXT1)',
    0x83f1: 'BC1 RGBA (DXT1)',
    0x83f3: 'BC3 (DXT5)',
    0x8c4c: 'BC1 sRGB',
    0x8c4f: 'BC3 sRGB',
    0x93b0: 'ASTC 4x4',
    0x93d0: 'ASTC 4x4 sRGB',
    0x9274: 'ETC2 RGB',
    0x9275: 'ETC2 sRGB',
    0x9278: 'ETC2 RGBA (EAC)',
    0x9279: 'ETC2 sRGBA (EAC)',
    0x8d64: 'ETC1',
  }
  const BYTES = { 0x1908: 4, 0x1907: 3, 0x1909: 1, 0x190a: 2, 0x1903: 1, 0x8227: 2 } // RGBA, RGB, LUMINANCE…
  // texStorage2D internal formats: bytes per pixel (compressed: per pixel of a 4×4 block).
  const STORAGE = {
    0x8058: ['RGBA8', 4],
    0x8c43: ['sRGB8 A8', 4],
    0x8051: ['RGB8', 4], // drivers store RGB8 as RGBA8
    0x8c41: ['sRGB8', 4],
    0x8229: ['R8', 1],
    0x822b: ['RG8', 2],
    0x881a: ['RGBA16F', 8],
    0x8814: ['RGBA32F', 16],
    0x8e8c: ['BC7 (BPTC)', 1],
    0x8e8d: ['BC7 sRGB (BPTC)', 1],
    0x83f0: ['BC1 (S3TC DXT1)', 0.5],
    0x83f1: ['BC1 RGBA (DXT1)', 0.5],
    0x83f3: ['BC3 (DXT5)', 1],
    0x8c4c: ['BC1 sRGB', 0.5],
    0x8c4f: ['BC3 sRGB', 1],
    0x93b0: ['ASTC 4x4', 1],
    0x93d0: ['ASTC 4x4 sRGB', 1],
    0x9274: ['ETC2 RGB', 0.5],
    0x9275: ['ETC2 sRGB', 0.5],
    0x9278: ['ETC2 RGBA (EAC)', 1],
    0x9279: ['ETC2 sRGBA (EAC)', 1],
    0x8d64: ['ETC1', 0.5],
  }
  const blocks = (n, compressed) => (compressed ? Math.ceil(n / 4) * 4 : n)
  const textures = new Map() // WebGLTexture → { levels: Map<level, bytes>, format, width, height, kind }
  const bound = new WeakMap() // gl → texture bound to the active unit's TEXTURE_2D
  let uploadedBytes = 0
  let uploads = 0
  const log = []
  const entry = (gl) => {
    const texture = bound.get(gl)
    if (!texture) return null
    let e = textures.get(texture)
    if (!e) {
      e = { levels: new Map(), format: '', width: 0, height: 0, kind: '' }
      textures.set(texture, e)
    }
    return e
  }
  function wrap(proto) {
    if (!proto || proto.__gpuTexWrapped) return
    proto.__gpuTexWrapped = true
    const bindTexture = proto.bindTexture
    proto.bindTexture = function (target, texture) {
      if (target === this.TEXTURE_2D) bound.set(this, texture)
      return bindTexture.call(this, target, texture)
    }
    const deleteTexture = proto.deleteTexture
    proto.deleteTexture = function (texture) {
      textures.delete(texture)
      return deleteTexture.call(this, texture)
    }
    const compressed = proto.compressedTexImage2D
    proto.compressedTexImage2D = function (
      target,
      level,
      internalformat,
      width,
      height,
      border,
      data,
      ...rest
    ) {
      const e = entry(this)
      const bytes = data?.byteLength ?? 0
      if (e) {
        e.levels.set(level, bytes)
        e.kind = 'compressed'
        e.format = NAMES[internalformat] ?? `0x${internalformat.toString(16)}`
        if (level === 0) {
          e.width = width
          e.height = height
        }
      }
      uploadedBytes += bytes
      uploads++
      if (level === 0)
        log.push({
          t: Math.round(performance.now()),
          kind: 'compressed',
          format: e?.format,
          width,
          height,
        })
      return compressed.call(
        this,
        target,
        level,
        internalformat,
        width,
        height,
        border,
        data,
        ...rest,
      )
    }
    const texImage2D = proto.texImage2D
    proto.texImage2D = function (...args) {
      const e = entry(this)
      let width = 0
      let height = 0
      let bpp = 4
      if (args.length >= 8) {
        width = args[3]
        height = args[4]
        bpp = BYTES[args[6]] ?? 4
      } else {
        const source = args[5]
        width = source?.width ?? source?.videoWidth ?? 0
        height = source?.height ?? source?.videoHeight ?? 0
        bpp = BYTES[args[3]] ?? 4
      }
      const level = args[1]
      const bytes = width * height * bpp
      if (e && width && height) {
        e.levels.set(level, bytes)
        e.kind = 'uncompressed'
        e.format = `RGBA8-like (${bpp} B/px)`
        if (level === 0) {
          e.width = width
          e.height = height
        }
      }
      if (width && height) {
        uploadedBytes += bytes
        uploads++
        if (level === 0)
          log.push({ t: Math.round(performance.now()), kind: 'uncompressed', width, height })
      }
      return texImage2D.apply(this, args)
    }
    const texStorage2D = proto.texStorage2D
    if (texStorage2D)
      proto.texStorage2D = function (target, levels, internalformat, width, height) {
        const e = entry(this)
        const [name, bpp] = STORAGE[internalformat] ?? [`0x${internalformat.toString(16)}`, 4]
        const compressed = name.includes('(') || /BC|ASTC|ETC/.test(name)
        if (e && target === this.TEXTURE_2D) {
          e.levels.clear()
          for (
            let l = 0, w = width, h = height;
            l < levels;
            l++, w = Math.max(1, w >> 1), h = Math.max(1, h >> 1)
          )
            e.levels.set(l, Math.round(blocks(w, compressed) * blocks(h, compressed) * bpp))
          e.kind = compressed ? 'compressed' : 'uncompressed'
          e.format = name
          e.width = width
          e.height = height
          log.push({
            t: Math.round(performance.now()),
            kind: e.kind,
            format: name,
            width,
            height,
            levels,
          })
        }
        return texStorage2D.call(this, target, levels, internalformat, width, height)
      }
    for (const name of ['texSubImage2D', 'compressedTexSubImage2D']) {
      const original = proto[name]
      if (!original) continue
      proto[name] = function (...args) {
        // Bytes sent to the GPU (cumulative, all levels).
        const data = args[args.length - 1]
        let bytes = data?.byteLength ?? 0
        if (!bytes && name === 'texSubImage2D') {
          const source = args.length === 7 ? args[6] : null
          const w = source?.width ?? (args.length >= 9 ? args[4] : 0)
          const h = source?.height ?? (args.length >= 9 ? args[5] : 0)
          bytes = (w || 0) * (h || 0) * 4
        }
        uploadedBytes += bytes
        uploads++
        return original.apply(this, args)
      }
    }
    const generateMipmap = proto.generateMipmap
    proto.generateMipmap = function (target) {
      const e = entry(this)
      if (e && e.kind === 'uncompressed' && e.levels.size === 1)
        e.levels.set('mips', Math.round((e.levels.get(0) ?? 0) / 3))
      return generateMipmap.call(this, target)
    }
  }
  wrap(window.WebGL2RenderingContext?.prototype)
  wrap(window.WebGLRenderingContext?.prototype)
  const sum = (e) => [...e.levels.values()].reduce((a, b) => a + b, 0)
  window.__gpuTextures = {
    uploaded: () => ({ uploads, bytes: uploadedBytes }),
    resident: () => {
      const list = [...textures.values()].filter((e) => e.width > 16 || e.height > 16)
      return {
        count: list.length,
        bytes: list.reduce((a, e) => a + sum(e), 0),
        byFormat: list.reduce((acc, e) => {
          acc[e.format] = (acc[e.format] ?? 0) + sum(e)
          return acc
        }, {}),
        textures: list.map(
          (e) => `${e.width}x${e.height} ${e.format} ${Math.round(sum(e) / 1024)} KB`,
        ),
      }
    },
    log,
  }
})()
