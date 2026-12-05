import { CylinderGeometry, LatheGeometry, Vector2, type BufferGeometry } from 'three'
import type { PackagingShape } from '@/types/ritual'
import {
  createFlaconProfiles,
  createJarProfiles,
  type ProductProfiles,
  type ProfilePoint,
} from './profiles'

const RADIAL_SEGMENTS = 128

export interface ProductGeometry {
  profiles: ProductProfiles
  body: BufferGeometry
  lid: BufferGeometry
  /** Open cylinder that carries the printed label, just outside the body. */
  label: BufferGeometry
  dispose(): void
}

function lathe(points: readonly ProfilePoint[]): LatheGeometry {
  // phiStart = π puts the texture seam at the back of the product.
  return new LatheGeometry(
    points.map((point) => new Vector2(point.x, point.y)),
    RADIAL_SEGMENTS,
    Math.PI,
    Math.PI * 2,
  )
}

/**
 * Replaces the V coordinate by normalised height, so a vertical gradient (the
 * inner glow near the base) maps evenly whatever the profile looks like.
 */
function remapVToHeight(geometry: BufferGeometry): void {
  const position = geometry.getAttribute('position')
  const uv = geometry.getAttribute('uv')
  geometry.computeBoundingBox()
  const box = geometry.boundingBox
  if (!box) return
  const height = box.max.y - box.min.y
  for (let i = 0; i < position.count; i++) {
    uv.setY(i, (position.getY(i) - box.min.y) / height)
  }
  uv.needsUpdate = true
}

function build(profiles: ProductProfiles): ProductGeometry {
  const body = lathe(profiles.body)
  remapVToHeight(body)
  const lid = lathe(profiles.lid)

  const { label: band } = profiles
  const label = new CylinderGeometry(
    band.radius,
    band.radius,
    band.top - band.bottom,
    RADIAL_SEGMENTS,
    1,
    true,
    -band.arc / 2,
    band.arc,
  )
  label.translate(0, (band.top + band.bottom) / 2, 0)

  return {
    profiles,
    body,
    lid,
    label,
    dispose() {
      body.dispose()
      lid.dispose()
      label.dispose()
    },
  }
}

const cache = new Map<PackagingShape, ProductGeometry>()

/** Geometry is shared by every product of the same shape. */
export function getProductGeometry(shape: PackagingShape): ProductGeometry {
  let geometry = cache.get(shape)
  if (!geometry) {
    geometry = build(shape === 'jar' ? createJarProfiles() : createFlaconProfiles())
    cache.set(shape, geometry)
  }
  return geometry
}

export function disposeProductGeometry(): void {
  for (const geometry of cache.values()) geometry.dispose()
  cache.clear()
}
