import type { CanvasTexture } from 'three'
import type { Ritual, RitualId } from '@/types/ritual'
import { labelTextureSize, type ProductProfiles } from '../geometry/profiles'
import { createCanvas, toTexture } from './canvas'

/**
 * PROVISIONAL label artwork, typeset at runtime on a canvas.
 *
 * The canvas is the unwrapped label band: its width covers `label.arc` radians of
 * the cylinder and its height the band height, so the aspect ratio is physical
 * and the type is not stretched when it wraps around the product.
 *
 * To replace it with official artwork, export a transparent PNG/WebP with the same
 * aspect ratio and set `textures.label` in the collection data (see ASSETS.md).
 */
export const LABEL_FONTS = {
  serif: '"Cormorant Garamond", Georgia, serif',
  sans: '"Geist Variable", "Geist", system-ui, sans-serif',
}

/** Waits for the label fonts so the first texture is not typeset in a fallback face. */
export async function loadLabelFonts(): Promise<void> {
  if (!('fonts' in document)) return
  await Promise.allSettled([
    document.fonts.load(`600 64px ${LABEL_FONTS.serif}`),
    document.fonts.load(`500 64px ${LABEL_FONTS.sans}`),
  ])
}

type Context = CanvasRenderingContext2D

function spacedText(context: Context, text: string, x: number, y: number, spacingEm: number) {
  const size = parseFloat(/(\d+(?:\.\d+)?)px/.exec(context.font)?.[1] ?? '16')
  context.letterSpacing = `${size * spacingEm}px`
  // Letter spacing adds trailing space after the last glyph; shift to recentre.
  context.fillText(text, x + (size * spacingEm) / 2, y)
  context.letterSpacing = '0px'
}

function drawBlossom(context: Context, size: number) {
  for (let i = 0; i < 5; i++) {
    context.save()
    context.rotate((i / 5) * Math.PI * 2)
    context.beginPath()
    context.moveTo(0, 0)
    context.bezierCurveTo(
      -size * 0.42,
      -size * 0.3,
      -size * 0.32,
      -size * 0.92,
      -size * 0.08,
      -size,
    )
    context.lineTo(0, -size * 0.86)
    context.lineTo(size * 0.08, -size)
    context.bezierCurveTo(size * 0.32, -size * 0.92, size * 0.42, -size * 0.3, 0, 0)
    context.fill()
    context.restore()
  }
}

function drawMandala(context: Context, size: number) {
  for (let i = 0; i < 8; i++) {
    context.save()
    context.rotate((i / 8) * Math.PI * 2)
    context.beginPath()
    context.ellipse(0, -size * 0.55, size * 0.2, size * 0.45, 0, 0, Math.PI * 2)
    context.fill()
    context.restore()
  }
  context.save()
  context.globalCompositeOperation = 'destination-out'
  context.beginPath()
  context.arc(0, 0, size * 0.22, 0, Math.PI * 2)
  context.fill()
  context.restore()
  context.beginPath()
  context.arc(0, 0, size * 0.12, 0, Math.PI * 2)
  context.fill()
}

function drawSun(context: Context, size: number) {
  context.beginPath()
  context.arc(0, 0, size * 0.34, 0, Math.PI * 2)
  context.fill()
  context.lineWidth = size * 0.07
  context.lineCap = 'round'
  for (let i = 0; i < 16; i++) {
    const angle = (i / 16) * Math.PI * 2
    const inner = size * 0.5
    const outer = size * (i % 2 === 0 ? 0.95 : 0.75)
    context.beginPath()
    context.moveTo(Math.cos(angle) * inner, Math.sin(angle) * inner)
    context.lineTo(Math.cos(angle) * outer, Math.sin(angle) * outer)
    context.stroke()
  }
}

function drawLotus(context: Context, size: number) {
  const petals = [-2, -1, 0, 1, 2]
  for (const index of petals) {
    context.save()
    context.rotate(index * 0.42)
    context.beginPath()
    context.moveTo(0, size * 0.35)
    context.bezierCurveTo(-size * 0.3, 0, -size * 0.2, -size * 0.6, 0, -size * 0.85)
    context.bezierCurveTo(size * 0.2, -size * 0.6, size * 0.3, 0, 0, size * 0.35)
    context.globalAlpha = index === 0 ? 1 : 0.8
    context.fill()
    context.restore()
  }
}

function drawRipples(context: Context, size: number) {
  context.lineWidth = size * 0.07
  for (const radius of [0.18, 0.46, 0.78]) {
    context.beginPath()
    context.arc(0, 0, size * radius, 0, Math.PI * 2)
    context.stroke()
  }
}

function drawTiles(context: Context, size: number) {
  const tile = size * 0.36
  for (const [x, y] of [
    [0, -1],
    [1, 0],
    [0, 1],
    [-1, 0],
  ] as const) {
    context.beginPath()
    context.moveTo(x * tile, y * tile - tile * 0.62)
    context.lineTo(x * tile + tile * 0.62, y * tile)
    context.lineTo(x * tile, y * tile + tile * 0.62)
    context.lineTo(x * tile - tile * 0.62, y * tile)
    context.closePath()
    context.fill()
  }
}

function drawRule(context: Context, size: number) {
  context.fillRect(-size * 0.04, -size, size * 0.08, size * 2)
}

const motifs: Record<RitualId, (context: Context, size: number) => void> = {
  sakura: drawBlossom,
  yozakura: drawBlossom,
  ayurveda: drawMandala,
  mehr: drawSun,
  karma: drawLotus,
  jing: drawRipples,
  hammam: drawTiles,
  homme: drawRule,
}

function drawMotif(context: Context, ritual: Ritual, x: number, y: number, size: number) {
  context.save()
  context.translate(x, y)
  context.fillStyle = ritual.colors.label
  context.strokeStyle = ritual.colors.label
  motifs[ritual.id](context, size)
  context.restore()
}

/**
 * Label for the cream jars. Line positions follow the art-direction reference:
 * wordmark, "THE", collection name, optional glyph, motif and product type.
 */
function drawJarLabel(context: Context, ritual: Ritual, width: number, height: number) {
  const centerX = width / 2
  const unit = width * 0.034
  const titleName = ritual.shortName.toUpperCase()

  context.fillStyle = ritual.colors.label
  context.textAlign = 'center'
  context.textBaseline = 'middle'

  context.font = `500 ${unit * 0.9}px ${LABEL_FONTS.sans}`
  spacedText(context, 'RITUALS...', centerX, height * 0.17, 0.36)

  context.font = `600 ${unit * 0.66}px ${LABEL_FONTS.serif}`
  spacedText(context, 'THE', centerX, height * 0.37, 0.12)

  context.font = `600 ${unit * 0.9}px ${LABEL_FONTS.serif}`
  spacedText(context, `RITUAL OF ${titleName}`, centerX, height * 0.465, 0.07)

  const productLine = ritual.product.name.replace(/^The Ritual of \w+ /, '').toLowerCase()
  if (ritual.labelGlyph) {
    context.font = `500 ${unit * 0.9}px "Hiragino Mincho ProN", "Yu Mincho", serif`
    spacedText(context, ritual.labelGlyph, centerX, height * 0.585, 0.05)
    drawMotif(context, ritual, centerX, height * 0.705, unit * 0.48)
    context.font = `500 ${unit * 0.92}px ${LABEL_FONTS.serif}`
    spacedText(context, productLine, centerX, height * 0.84, 0.01)
  } else {
    drawMotif(context, ritual, centerX, height * 0.645, unit * 0.62)
    context.font = `500 ${unit * 0.95}px ${LABEL_FONTS.serif}`
    spacedText(context, productLine, centerX, height * 0.82, 0.01)
  }
}

/**
 * Label for the Homme foam can: a tall, restrained composition printed on the
 * dark aluminium body.
 */
function drawCanLabel(context: Context, ritual: Ritual, width: number, height: number) {
  const centerX = width / 2
  const unit = width * 0.04

  context.fillStyle = ritual.colors.label
  context.textAlign = 'center'
  context.textBaseline = 'middle'

  context.font = `500 ${unit * 0.95}px ${LABEL_FONTS.sans}`
  spacedText(context, 'RITUALS...', centerX, height * 0.1, 0.36)

  context.font = `500 ${unit * 2.1}px ${LABEL_FONTS.serif}`
  spacedText(context, ritual.shortName.toUpperCase(), centerX, height * 0.24, 0.24)

  drawMotif(context, ritual, centerX, height * 0.34, unit * 0.55)

  context.font = `500 ${unit * 1.05}px ${LABEL_FONTS.serif}`
  spacedText(
    context,
    ritual.product.name.replace(/^Homme /, '').toLowerCase(),
    centerX,
    height * 0.43,
    0.01,
  )

  context.font = `500 ${unit * 0.6}px ${LABEL_FONTS.sans}`
  spacedText(context, ritual.product.volume.toUpperCase(), centerX, height * 0.93, 0.2)
}

/** Width of the generated label canvas per packaging family. */
const LABEL_WIDTHS = { 'cream-jar': 2048, 'foam-can': 1536 } as const

export function createLabelTexture(
  ritual: Ritual,
  profiles: ProductProfiles,
  anisotropy: number,
): CanvasTexture {
  const { width, height } = labelTextureSize(profiles, LABEL_WIDTHS[ritual.model.shape])
  const { canvas, context } = createCanvas(width, height)

  if (ritual.model.shape === 'foam-can') drawCanLabel(context, ritual, width, height)
  else drawJarLabel(context, ritual, width, height)

  return toTexture(canvas, { color: true, anisotropy })
}
