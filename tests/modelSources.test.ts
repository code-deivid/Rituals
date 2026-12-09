/// <reference types="node" />
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { rituals } from '@/data/rituals'
import {
  DEFAULT_TEXTURE_VARIANT,
  OPTIMIZED_MODELS,
  askedKtx2Models,
  askedTextureVariant,
  modelSources,
  needsKtx2,
  optimizedVersionOf,
  resolveTextureVariant,
  restrictModels,
} from '@/three/models/modelSources'

const ROOT = process.cwd()
const publicFile = (url: string) => path.join(ROOT, 'public', url)
const sha256 = (file: string) => createHash('sha256').update(readFileSync(file)).digest('hex')

const MODELS = {
  ayurveda: {
    url: '/models/optimized/ayurveda-final.glb',
    source: '/models/ayurveda-final.glb',
    sourceSha256: 'x',
    ktx2: true,
  },
  amsterdam: {
    url: '/models/optimized/amsterdam-final.glb',
    source: '/models/amsterdam-final.glb',
    sourceSha256: 'x',
    ktx2: false,
  },
}

describe('texture variant', () => {
  it('keeps the original GLB files in production until approved', () => {
    expect(DEFAULT_TEXTURE_VARIANT).toBe('original')
    expect(resolveTextureVariant(null)).toBe('original')
  })

  it('reads ?texturas= and prefers it to the build default', () => {
    expect(askedTextureVariant('?texturas=ktx2')).toBe('ktx2')
    expect(askedTextureVariant('?editor=1&texturas=original')).toBe('original')
    expect(resolveTextureVariant('ktx2', 'original')).toBe('ktx2')
    expect(resolveTextureVariant(null, 'ktx2')).toBe('ktx2')
    expect(resolveTextureVariant('png', 'nope')).toBe(DEFAULT_TEXTURE_VARIANT)
  })
})

describe('modelSources', () => {
  it('tries the optimised file first, then the original', () => {
    expect(modelSources('/models/ayurveda-final.glb', 'ktx2', true, MODELS)).toEqual([
      '/models/optimized/ayurveda-final.glb',
      '/models/ayurveda-final.glb',
    ])
  })

  it('uses the original only, without KTX2 support or with the original variant', () => {
    expect(modelSources('/models/ayurveda-final.glb', 'ktx2', false, MODELS)).toEqual([
      '/models/ayurveda-final.glb',
    ])
    expect(modelSources('/models/ayurveda-final.glb', 'original', true, MODELS)).toEqual([
      '/models/ayurveda-final.glb',
    ])
  })

  it('keeps the original for collections without an optimised file', () => {
    expect(modelSources('/models/mehr-final.glb', 'ktx2', true, MODELS)).toEqual([
      '/models/mehr-final.glb',
    ])
    expect(optimizedVersionOf('/models/mehr-final.glb', MODELS)).toBeNull()
  })

  it('uses an optimised file without KTX2 textures on any device', () => {
    expect(modelSources('/models/amsterdam-final.glb', 'ktx2', false, MODELS)).toEqual([
      '/models/optimized/amsterdam-final.glb',
      '/models/amsterdam-final.glb',
    ])
  })

  it('tells the files needing the KTX2 loader apart', () => {
    expect(needsKtx2('/models/optimized/ayurveda-final.glb', MODELS)).toBe(true)
    expect(needsKtx2('/models/optimized/amsterdam-final.glb', MODELS)).toBe(false)
    expect(needsKtx2('/models/ayurveda-final.glb', MODELS)).toBe(false)
  })
})

describe('hybrid comparison', () => {
  it('reads ?ktx2= and restricts the optimised files to those collections', () => {
    expect(askedKtx2Models('?texturas=ktx2&ktx2=amsterdam')).toBe('amsterdam')
    expect(Object.keys(restrictModels(MODELS, 'amsterdam'))).toEqual(['amsterdam'])
    expect(Object.keys(restrictModels(MODELS, ' ayurveda , amsterdam '))).toEqual([
      'ayurveda',
      'amsterdam',
    ])
    expect(restrictModels(MODELS, null)).toBe(MODELS)
    expect(restrictModels(MODELS, '')).toBe(MODELS)
    const hybrid = restrictModels(MODELS, 'amsterdam')
    expect(modelSources('/models/ayurveda-final.glb', 'ktx2', true, hybrid)).toEqual([
      '/models/ayurveda-final.glb',
    ])
  })
})

describe('optimised GLB files', () => {
  const entries = Object.entries(OPTIMIZED_MODELS)

  it('exist for the pilot collections only (Ayurveda, Amsterdam)', () => {
    expect(entries.map(([id]) => id).sort()).toEqual(['amsterdam', 'ayurveda'])
  })

  it.each(entries)('%s is made from a GLB the page uses', (_, model) => {
    expect(rituals.some((ritual) => ritual.model.glbUrl === model.source)).toBe(true)
    expect(model.url.startsWith('/models/optimized/')).toBe(true)
  })

  it.each(entries)('%s is up to date with its original (npm run optimize:models)', (id, model) => {
    expect(
      sha256(publicFile(model.source)),
      `${model.source} changed: run npm run optimize:models -- ${id}`,
    ).toBe(model.sourceSha256)
  })

  it.each(entries)('%s is a GLB whose KTX2 textures match the manifest', (_, model) => {
    const bytes = readFileSync(publicFile(model.url))
    expect(bytes.readUInt32LE(0)).toBe(0x46546c67) // 'glTF'
    const json = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString()) as {
      extensionsRequired?: string[]
      images: { mimeType?: string }[]
    }
    const ktx2 = json.images.some((image) => image.mimeType === 'image/ktx2')
    expect(ktx2).toBe(model.ktx2)
    expect(json.extensionsRequired?.includes('KHR_texture_basisu') ?? false).toBe(ktx2)
  })
})
