/**
 * Contact shadow of a product standing on a surface of a photograph: an
 * occlusion line where the base meets the surface and a soft cast shadow away
 * from the light, both flattened with the perspective of the surface. Shared
 * by the experience scenes (SceneBackdrop) and the home carousel
 * (CarouselBackdrop). Pure: it only returns boxes in px.
 *
 * When the product is lifted off the surface (Scene Editor), the shadow stays
 * on the surface, grows and softens, and the occlusion line disappears first:
 * the product is no longer touching anything.
 */

export interface ShadowBox {
  left: number
  top: number
  width: number
  height: number
  /** Darkness, 0–1. */
  strength: number
  /** Blur, in px. */
  blur: number
}

export interface ContactShadowInput {
  /** Where the front of the product's base is (or would be, when lifted), in px. */
  x: number
  y: number
  /** Product width on screen, in px. */
  width: number
  /** Height ÷ width of the surface ellipse (perspective). */
  surfaceRatio: number
  /** Lift above the surface, in px (0 = standing on it). */
  lift?: number
  /** Sideways lean, in radians: a leaning product casts a wider shadow. */
  lean?: number
  /** Multiplier of the darkness (Scene Editor). */
  amount?: number
}

export interface ShadowLook {
  /** Darkness (0–1). */
  opacity: number
  /** Size of the cast shadow (× product width). */
  size: number
  /** Shift away from the light (× product width): x to the right, z towards the viewer. */
  offsetX: number
  offsetZ: number
}

export function contactShadow(
  input: ContactShadowInput,
  look: ShadowLook,
): { occlusion: ShadowBox; cast: ShadowBox } {
  const { x, y, width, surfaceRatio: ratio } = input
  const lift = Math.max(input.lift ?? 0, 0)
  const amount = input.amount ?? 1
  // Centre of the footprint on the surface (the shadow stays on it when lifted).
  const footY = y + lift - (width / 2) * ratio
  const soften = Math.exp(-lift / Math.max(width * 0.6, 1))
  const spread = 1 + (lift / Math.max(width, 1)) * 0.8 + Math.abs(Math.sin(input.lean ?? 0)) * 0.4
  const box = (cx: number, cy: number, w: number, h: number) => ({
    left: cx - w / 2,
    top: cy - h / 2,
    width: w,
    height: h,
  })
  const castWidth = width * look.size * spread
  return {
    occlusion: {
      ...box(x, footY, width * 1.04, Math.max(width * ratio * 1.25, 6)),
      strength: Math.min(look.opacity * 1.2, 1) * amount * soften * soften,
      blur: 1.5,
    },
    cast: {
      ...box(
        x + look.offsetX * width,
        footY + look.offsetZ * width * ratio,
        castWidth,
        Math.max(castWidth * ratio * 1.2, 10),
      ),
      strength: Math.min(look.opacity * amount * soften, 1),
      blur: 6 + lift * 0.06,
    },
  }
}
