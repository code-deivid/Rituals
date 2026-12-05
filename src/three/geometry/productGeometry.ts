import {
  BufferAttribute,
  CylinderGeometry,
  LatheGeometry,
  Vector2,
  type BufferGeometry,
} from 'three'
import type { PackagingModel } from '@/types/packaging'
import {
  createFoamCanProfiles,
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

/**
 * Baked ambient occlusion in vertex colours: the neck under the lid and the
 * underside of the base receive almost no light in a real packshot. This gives
 * the dark seam between lid and body seen in studio photography.
 */
function bakeOcclusion(geometry: BufferGeometry, bodyTop: number): void {
  const position = geometry.getAttribute('position')
  const colors = new Float32Array(position.count * 3)
  for (let i = 0; i < position.count; i++) {
    const y = position.getY(i)
    const radius = Math.hypot(position.getX(i), position.getZ(i))
    let light = 1
    if (y > bodyTop - 0.004) light = 0.18
    else if (y > bodyTop - 0.02) light = 0.18 + ((bodyTop - 0.004 - y) / 0.016) * 0.82
    if (y < -0.499 && radius < 0.4) light = Math.min(light, 0.45)
    colors[i * 3] = light
    colors[i * 3 + 1] = light
    colors[i * 3 + 2] = light
  }
  geometry.setAttribute('color', new BufferAttribute(colors, 3))
}

function build(profiles: ProductProfiles): ProductGeometry {
  const body = lathe(profiles.body)
  remapVToHeight(body)
  bakeOcclusion(body, profiles.bodyTop)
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

  return { profiles, body, lid, label }
}

export function createProfiles(model: PackagingModel): ProductProfiles {
  return model.shape === 'cream-jar'
    ? createJarProfiles(model.dimensions)
    : createFoamCanProfiles(model.dimensions)
}

const cache = new Map<string, ProductGeometry>()

/**
 * Geometry is shared by every product with the same shape and dimensions; a
 * collection that overrides its dimensions gets its own.
 */
export function getProductGeometry(model: PackagingModel): ProductGeometry {
  const key = `${model.shape}:${JSON.stringify(model.dimensions ?? {})}`
  let geometry = cache.get(key)
  if (!geometry) {
    geometry = build(createProfiles(model))
    cache.set(key, geometry)
  }
  return geometry
}

export function disposeProductGeometry(): void {
  for (const geometry of cache.values()) {
    geometry.body.dispose()
    geometry.lid.dispose()
    geometry.label.dispose()
  }
  cache.clear()
}
