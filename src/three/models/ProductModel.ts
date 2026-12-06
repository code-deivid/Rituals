import type { Group } from 'three'
import type { RitualId } from '@/types/ritual'

/**
 * The contract every product fulfils, whether it is built procedurally or
 * loaded from a GLB made in Blender. The rest of the application only talks to
 * this interface.
 *
 * Conventions (shared with the GLB export guide in README.md):
 * - the product is 1 unit tall, centred on X/Z, with its base at y = -0.5;
 * - the front of the label faces +Z;
 * - the lid is a separate node that can be lifted along +Y.
 */
export interface ProductModel {
  readonly id: RitualId
  /** Placed, uniformly scaled and tilted (Z) by the layout. */
  readonly root: Group
  /** Visual height relative to a cream jar (the taller foam can is > 1). */
  readonly heightFactor: number
  /** Widest radius relative to the height, for glow sizing. */
  readonly radiusRatio: number
  /** Rotation around the product's own vertical axis, in radians. */
  setTurn(radians: number): void
  /** Lifts the lid, in product heights. 0 is closed. */
  setLidLift(amount: number): void
  /** Leans the lid towards the camera around its own centre, in radians. 0 is level. */
  setLidTilt(radians: number): void
  /** 1 for the active product, lower to recede into the background. */
  setPresence(value: number): void
  /** Inner glow near the base, 0–1. */
  setBaseGlow(value: number): void
  dispose(): void
}
