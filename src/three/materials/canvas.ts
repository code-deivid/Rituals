import { CanvasTexture, LinearSRGBColorSpace, RepeatWrapping, SRGBColorSpace } from 'three'

export function createCanvas(
  width: number,
  height: number,
): {
  canvas: HTMLCanvasElement
  context: CanvasRenderingContext2D
} {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  if (!context) throw new Error('2D canvas is not available')
  return { canvas, context }
}

export function toTexture(
  canvas: HTMLCanvasElement,
  options: { color: boolean; anisotropy: number; repeatX?: boolean },
): CanvasTexture {
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = options.color ? SRGBColorSpace : LinearSRGBColorSpace
  texture.anisotropy = options.anisotropy
  if (options.repeatX) texture.wrapS = RepeatWrapping
  texture.needsUpdate = true
  return texture
}
