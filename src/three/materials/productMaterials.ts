import {
  CanvasTexture,
  Color,
  LinearFilter,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  SRGBColorSpace,
  type Texture,
} from 'three'
import type { Ritual } from '@/types/ritual'
import { createCanvas } from './canvas'
import { getLidTextures } from './lidTextures'

/**
 * Vertical gradient used as an emissive map on the body: it fakes the light that
 * the coloured pool under the product scatters into the lower part of the
 * frosted body, as in the art-direction reference.
 */
let baseGlowTexture: CanvasTexture | null = null
function getBaseGlowTexture(): CanvasTexture {
  if (baseGlowTexture) return baseGlowTexture
  const { canvas, context } = createCanvas(4, 256)
  const gradient = context.createLinearGradient(0, 256, 0, 0)
  gradient.addColorStop(0, 'rgba(255,255,255,1)')
  gradient.addColorStop(0.12, 'rgba(255,255,255,0.55)')
  gradient.addColorStop(0.45, 'rgba(255,255,255,0.08)')
  gradient.addColorStop(0.7, 'rgba(0,0,0,1)')
  context.fillStyle = '#000'
  context.fillRect(0, 0, 4, 256)
  context.fillStyle = gradient
  context.fillRect(0, 0, 4, 256)
  baseGlowTexture = new CanvasTexture(canvas)
  baseGlowTexture.colorSpace = SRGBColorSpace
  baseGlowTexture.minFilter = LinearFilter
  baseGlowTexture.generateMipmaps = false
  return baseGlowTexture
}

/** Gold print is rendered as metal; white print as ink. */
function isMetallicPrint(hex: string): boolean {
  const hsl = { h: 0, s: 0, l: 0 }
  new Color(hex).getHSL(hsl)
  return hsl.s > 0.3 && hsl.l < 0.8 && hsl.h > 0.08 && hsl.h < 0.17
}

export interface ProductMaterials {
  body: MeshPhysicalMaterial
  lid: MeshPhysicalMaterial
  label: MeshStandardMaterial
  /** Dims the product (secondary positions) without changing its hue. 0–1. */
  setPresence(value: number): void
  /** Inner glow near the base. 0–1. */
  setBaseGlow(value: number): void
  setLabelMap(texture: Texture): void
  dispose(): void
}

export function createProductMaterials(ritual: Ritual, anisotropy: number): ProductMaterials {
  const { colors, model } = ritual
  const isDark = model.lidFinish === 'matte'
  const bodyColor = new Color(colors.primary)
  const lidColor = new Color(colors.secondary)
  const labelColor = new Color('#ffffff')

  const body = new MeshPhysicalMaterial({
    color: bodyColor.clone(),
    roughness: isDark ? 0.6 : 0.5,
    metalness: 0,
    clearcoat: isDark ? 0.2 : 0.35,
    clearcoatRoughness: 0.4,
    sheen: 0.1,
    sheenRoughness: 0.7,
    sheenColor: new Color(colors.light),
    emissive: new Color(colors.light),
    emissiveMap: getBaseGlowTexture(),
    emissiveIntensity: 0,
  })

  const lidTextures = getLidTextures(model.lidFinish, anisotropy)
  const lid = new MeshPhysicalMaterial({
    color: lidColor.clone(),
    map: lidTextures.map,
    bumpMap: lidTextures.bump,
    bumpScale: model.lidFinish === 'wood' ? 0.7 : 0.3,
    roughness: model.lidFinish === 'metal' ? 0.3 : model.lidFinish === 'wood' ? 0.42 : 0.72,
    metalness: model.lidFinish === 'metal' ? 0.92 : 0,
    clearcoat: model.lidFinish === 'wood' ? 0.55 : 0,
    clearcoatRoughness: 0.3,
  })

  const metallicPrint = isMetallicPrint(colors.label)
  const label = new MeshStandardMaterial({
    color: labelColor.clone(),
    transparent: true,
    depthWrite: false,
    roughness: metallicPrint ? 0.38 : 0.55,
    metalness: metallicPrint ? 0.45 : 0.02,
    emissive: new Color(colors.label),
    emissiveIntensity: 0.32,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  })

  const baseEnvironment = { body: 1, lid: model.lidFinish === 'metal' ? 1.15 : 1, label: 1 }

  return {
    body,
    lid,
    label,
    setPresence(value) {
      body.color.copy(bodyColor).multiplyScalar(value)
      lid.color.copy(lidColor).multiplyScalar(value)
      label.color.copy(labelColor).multiplyScalar(value)
      const reflections = 0.25 + value * 0.75
      body.envMapIntensity = baseEnvironment.body * reflections
      lid.envMapIntensity = baseEnvironment.lid * reflections
      label.envMapIntensity = baseEnvironment.label * reflections
      body.clearcoat = (isDark ? 0.2 : 0.35) * reflections
      label.emissiveIntensity = 0.32 * value
    },
    setBaseGlow(value) {
      body.emissiveIntensity = value * 0.26
    },
    setLabelMap(texture) {
      label.map = texture
      label.emissiveMap = texture
      label.needsUpdate = true
    },
    dispose() {
      label.map?.dispose()
      body.dispose()
      lid.dispose()
      label.dispose()
    },
  }
}
