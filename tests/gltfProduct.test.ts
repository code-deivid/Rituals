import { describe, expect, it } from 'vitest'
import type { GLTFParser } from 'three/addons/loaders/GLTFLoader.js'
import { imageBytes, isPartName, type GltfJson } from '@/three/models/GltfProduct'

describe('GLB part names', () => {
  it('accepts the plain name and Blender duplicates, with or without the dot', () => {
    for (const name of ['lid', 'Lid', 'lid.001', 'lid001'])
      expect(isPartName(name, 'lid')).toBe(true)
    for (const name of ['label', 'label.003', 'LABEL.1'])
      expect(isPartName(name, 'label')).toBe(true)
  })

  it('rejects other names', () => {
    for (const name of ['lid_inner', 'lidded', 'body', 'Cylinder.001', 'lid.a'])
      expect(isPartName(name, 'lid')).toBe(false)
    expect(isPartName('labels', 'label')).toBe(false)
  })
})

describe('embedded image bytes', () => {
  // KTX2Loader transfers the bufferView's ArrayBuffer to its worker, leaving it
  // empty: two different KTX2 labels must never look identical (Phase 4.4).
  const body = new Uint8Array([9, 9, 1, 2, 3, 4, 5, 6, 7, 8]).buffer
  const json: GltfJson = {
    bufferViews: [
      { buffer: 0, byteOffset: 2, byteLength: 4 },
      { buffer: 0, byteOffset: 6, byteLength: 4 },
      { buffer: 0, byteOffset: 8, byteLength: 4 },
    ],
  }
  const detached = new ArrayBuffer(0)
  const parser = {
    getDependency: (type: string) => Promise.resolve(type === 'buffer' ? body : detached),
  } as unknown as GLTFParser

  it('reads them from the buffer, not from the (possibly detached) bufferView', async () => {
    expect([...new Uint8Array((await imageBytes(parser, json, 0)) ?? new ArrayBuffer(0))]).toEqual([
      1, 2, 3, 4,
    ])
    expect([...new Uint8Array((await imageBytes(parser, json, 1)) ?? new ArrayBuffer(0))]).toEqual([
      5, 6, 7, 8,
    ])
  })

  it('gives null when they cannot be read', async () => {
    expect(await imageBytes(parser, json, 2)).toBeNull()
    expect(await imageBytes(parser, json, 7)).toBeNull()
  })
})
