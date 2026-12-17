import { isNeutralLook, type BackdropLook } from './compositionSchema'

/**
 * How a background photograph's look (Scene Editor, «Ajustes visuales del
 * fondo»: `staging[…].look`) is drawn: a static CSS filter on the photograph's
 * <img> only, plus at most two flat overlays inside its frame (temperature and
 * veil). Nothing else is touched: the 3D product, the decor, the texts and the
 * buttons are other elements. Nothing animates: the filter is rasterised once
 * with the picture, like the picture itself.
 *
 * A neutral look draws nothing at all (no filter, no overlay): scenes that
 * never set one stay exactly as they were.
 */
export interface LookLayers {
  /** CSS `filter` of the photograph, or undefined. */
  filter?: string
  /** Warm/cool tint, blended `soft-light` over the photograph. */
  temperature?: { color: string; opacity: number }
  /** Plain veil over the photograph. */
  veil?: { color: string; opacity: number }
}

/** Amber and blue of the temperature overlay (soft-light keeps the shadows). */
export const WARM = '#ff9233'
export const COOL = '#3d7bff'
/** Strongest temperature overlay (|temperature| = 1). */
export const MAX_TEMPERATURE = 0.55

const fixed = (value: number) => Number(value.toFixed(3))

export function lookLayers(look: BackdropLook | null | undefined): LookLayers {
  if (!look || isNeutralLook(look)) return {}
  const layers: LookLayers = {}
  const filters: string[] = []
  if (look.brightness !== 1) filters.push(`brightness(${fixed(look.brightness)})`)
  if (look.contrast !== 1) filters.push(`contrast(${fixed(look.contrast)})`)
  if (look.saturation !== 1) filters.push(`saturate(${fixed(look.saturation)})`)
  if (filters.length) layers.filter = filters.join(' ')
  if (look.temperature !== 0) {
    layers.temperature = {
      color: look.temperature > 0 ? WARM : COOL,
      opacity: fixed(Math.min(Math.abs(look.temperature), 1) * MAX_TEMPERATURE),
    }
  }
  if (look.veil > 0) layers.veil = { color: look.veilColor, opacity: fixed(Math.min(look.veil, 1)) }
  return layers
}
