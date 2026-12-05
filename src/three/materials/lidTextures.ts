import type { CanvasTexture } from 'three'
import type { LidFinish } from '@/types/ritual'
import { createSeededRandom } from '@/utils/math'
import { createCanvas, toTexture } from './canvas'

/**
 * PROVISIONAL procedural lid surfaces, generated once per finish and shared.
 *
 * The colour maps are near-white luminance maps: the lid material's colour tints
 * them, so one grain serves every wood lid. Replace them with scanned textures by
 * filling `textures.lid` / `textures.lidBump` in the collection data.
 *
 * Texture space: U runs around the lid, V runs along its profile (underside →
 * side → top). Wood grain on a turned lid reads as vertical, slightly wavy
 * streaks on the side, which is what is drawn here.
 */
export interface LidTextureSet {
  map: CanvasTexture
  bump: CanvasTexture
}

const WIDTH = 1024
const HEIGHT = 512

function drawWood(color: CanvasRenderingContext2D, bump: CanvasRenderingContext2D, seed: number) {
  const random = createSeededRandom(seed)
  color.fillStyle = '#f2f0ee'
  color.fillRect(0, 0, WIDTH, HEIGHT)
  bump.fillStyle = '#808080'
  bump.fillRect(0, 0, WIDTH, HEIGHT)

  const streaks = 320
  for (let i = 0; i < streaks; i++) {
    const baseX = random() * WIDTH
    const amplitude = 2 + random() * 9
    const frequency = 0.004 + random() * 0.012
    const phase = random() * Math.PI * 2
    const drift = (random() - 0.5) * 30
    const width = 0.5 + random() ** 3 * 3
    const dark = random() < 0.78
    const strength = 0.03 + random() * 0.12

    for (const offset of [-WIDTH, 0, WIDTH]) {
      for (const [context, tone] of [
        [color, dark ? `rgba(40,24,14,${strength * 0.55})` : `rgba(255,255,255,${strength * 0.6})`],
        [bump, dark ? `rgba(0,0,0,${strength})` : `rgba(255,255,255,${strength})`],
      ] as const) {
        context.beginPath()
        for (let y = 0; y <= HEIGHT; y += 8) {
          const x =
            baseX + offset + Math.sin(y * frequency + phase) * amplitude + (y / HEIGHT) * drift
          if (y === 0) context.moveTo(x, y)
          else context.lineTo(x, y)
        }
        context.strokeStyle = tone
        context.lineWidth = width
        context.stroke()
      }
    }
  }

  // Pores: tiny elongated flecks that catch the light in the relief.
  for (let i = 0; i < 2600; i++) {
    const x = random() * WIDTH
    const y = random() * HEIGHT
    const length = 2 + random() * 7
    bump.fillStyle = `rgba(0,0,0,${0.15 + random() * 0.25})`
    bump.fillRect(x, y, 0.9, length)
    color.fillStyle = `rgba(40,24,14,${0.04 + random() * 0.06})`
    color.fillRect(x, y, 0.9, length)
  }
}

function drawBrushedMetal(
  color: CanvasRenderingContext2D,
  bump: CanvasRenderingContext2D,
  seed: number,
) {
  const random = createSeededRandom(seed)
  color.fillStyle = '#ffffff'
  color.fillRect(0, 0, WIDTH, HEIGHT)
  bump.fillStyle = '#808080'
  bump.fillRect(0, 0, WIDTH, HEIGHT)
  // Concentric turning marks run around the lid: horizontal lines in texture space.
  for (let i = 0; i < 900; i++) {
    const y = random() * HEIGHT
    const alpha = random() * 0.07
    color.fillStyle = random() < 0.5 ? `rgba(0,0,0,${alpha})` : `rgba(255,255,255,${alpha})`
    color.fillRect(0, y, WIDTH, 0.6 + random())
    const shade = random() < 0.5 ? 0 : 255
    bump.fillStyle = `rgba(${shade},${shade},${shade},${alpha * 2})`
    bump.fillRect(0, y, WIDTH, 0.6 + random())
  }
}

function drawMatte(color: CanvasRenderingContext2D, bump: CanvasRenderingContext2D, seed: number) {
  const random = createSeededRandom(seed)
  color.fillStyle = '#ffffff'
  color.fillRect(0, 0, WIDTH, HEIGHT)
  bump.fillStyle = '#808080'
  bump.fillRect(0, 0, WIDTH, HEIGHT)
  for (let i = 0; i < 12000; i++) {
    const shade = random() < 0.5 ? 0 : 255
    bump.fillStyle = `rgba(${shade},${shade},${shade},${random() * 0.18})`
    bump.fillRect(random() * WIDTH, random() * HEIGHT, 1.2, 1.2)
  }
}

const cache = new Map<LidFinish, LidTextureSet>()

export function getLidTextures(finish: LidFinish, anisotropy: number): LidTextureSet {
  const cached = cache.get(finish)
  if (cached) return cached

  const color = createCanvas(WIDTH, HEIGHT)
  const bump = createCanvas(WIDTH, HEIGHT)
  if (finish === 'wood') drawWood(color.context, bump.context, 11)
  else if (finish === 'metal') drawBrushedMetal(color.context, bump.context, 23)
  else drawMatte(color.context, bump.context, 37)

  const set: LidTextureSet = {
    map: toTexture(color.canvas, { color: true, anisotropy, repeatX: true }),
    bump: toTexture(bump.canvas, { color: false, anisotropy, repeatX: true }),
  }
  cache.set(finish, set)
  return set
}

export function disposeLidTextures(): void {
  for (const set of cache.values()) {
    set.map.dispose()
    set.bump.dispose()
  }
  cache.clear()
}
