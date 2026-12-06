import { describe, expect, it } from 'vitest'
import { isPartName } from '@/three/models/GltfProduct'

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
