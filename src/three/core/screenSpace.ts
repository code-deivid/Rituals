/**
 * Screen-space placement, adapted from the KALAPA reference: products are laid
 * out in CSS pixels and converted to world units, so the 3D layout and the HTML
 * text below it share one coordinate system.
 */
export const CAMERA_FOV_DEGREES = 18
export const CAMERA_DISTANCE = 10

export interface Viewport {
  width: number
  height: number
}

/** World units per CSS pixel for an object `depth` units in front of the origin. */
export function worldPerPixel(viewportHeight: number, depth = 0): number {
  const distance = CAMERA_DISTANCE - depth
  return (2 * distance * Math.tan((CAMERA_FOV_DEGREES * Math.PI) / 360)) / viewportHeight
}

export interface WorldPoint {
  x: number
  y: number
  z: number
}

export function pixelToWorld(
  x: number,
  y: number,
  viewport: Viewport,
  depth: number,
  out: WorldPoint,
): WorldPoint {
  const unit = worldPerPixel(viewport.height, depth)
  out.x = (x - viewport.width / 2) * unit
  out.y = (viewport.height / 2 - y) * unit
  out.z = depth
  return out
}
