/**
 * Ink of the words over a scene: light (ivory over the dark photographs of
 * Ayurveda or Yozakura) or dark (plum over the sunlit photographs of Sakura).
 * It decides the halo behind the words and the colour of the fixed header
 * while that scene is on screen. Pure: no DOM.
 */

/** Relative luminance (0–1) of a `#rgb`/`#rrggbb` or `rgb()` colour; `null` if unreadable. */
export function luminance(color: string): number | null {
  const value = color.trim()
  let channels: number[] | null = null
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})(?:[0-9a-f]{2})?$/i.exec(value)
  if (hex) {
    const digits = hex[1] ?? ''
    const full =
      digits.length === 3
        ? digits
            .split('')
            .map((digit) => digit + digit)
            .join('')
        : digits
    channels = [0, 2, 4].map((start) => parseInt(full.slice(start, start + 2), 16))
  } else {
    const rgb = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/i.exec(value)
    if (rgb) channels = [rgb[1], rgb[2], rgb[3]].map(Number)
  }
  if (!channels || channels.some((channel) => !Number.isFinite(channel))) return null
  const [r = 0, g = 0, b = 0] = channels.map((channel) => {
    const unit = Math.min(Math.max(channel, 0), 255) / 255
    return unit <= 0.03928 ? unit / 12.92 : ((unit + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** Dark words (a bright photograph behind them). */
export function isDarkInk(color: string): boolean {
  const value = luminance(color)
  return value !== null && value < 0.18
}

/** The halo that lifts the words off the photograph: light behind dark ink, dark behind light. */
export function inkHalo(color: string): string {
  return isDarkInk(color) ? '0 0 22px rgb(255 247 242 / 85%)' : '0 1px 18px rgb(0 0 0 / 40%)'
}
