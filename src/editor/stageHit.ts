/**
 * Who takes a press on the Scene Editor's stage (pure: FrameAgent measures,
 * this decides; the tests check the rules).
 */

import { PRODUCT_ID } from './protocol'

export interface Box {
  left: number
  top: number
  width: number
  height: number
}

/**
 * True when (x, y) falls on an element drawn in `box` and turned `rotate`
 * degrees about its centre (the point is taken into the element's own axes).
 */
export function pointInBox(box: Box, rotate: number, x: number, y: number): boolean {
  const angle = (-rotate * Math.PI) / 180
  const dx = x - (box.left + box.width / 2)
  const dy = y - (box.top + box.height / 2)
  const lx = dx * Math.cos(angle) - dy * Math.sin(angle)
  const ly = dx * Math.sin(angle) + dy * Math.cos(angle)
  return Math.abs(lx) <= box.width / 2 && Math.abs(ly) <= box.height / 2
}

export interface StageHit {
  /** The selection when the press falls on it (a decor element), else null. */
  selected: { id: string } | null
  /** The smallest visible element under the press. */
  decor: { id: string; layer: 'back' | 'front' } | null
  /** The press falls on the product's body. */
  onProduct: boolean
}

/**
 * The element a press picks (a decor id, PRODUCT_ID or null).
 *
 * 1. The element already selected (from the layer list or a previous click)
 *    keeps the press wherever it is under the pointer: neither the product nor
 *    another element overlapping it takes its drag.
 * 2. Otherwise decor in front of the product wins; the product wins over
 *    decor behind it; then any decor.
 */
export function stagePick(hit: StageHit): string | null {
  if (hit.selected) return hit.selected.id
  const { decor, onProduct } = hit
  if (decor && (decor.layer === 'front' || !onProduct)) return decor.id
  return onProduct ? PRODUCT_ID : null
}
