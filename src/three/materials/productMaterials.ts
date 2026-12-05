import {
  CanvasTexture,
  Color,
  LinearFilter,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  SRGBColorSpace,
  type Texture,
} from 'three'
import { carouselConfig } from '@/config/experience'
import type { LidFinish, Ritual } from '@/types/ritual'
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
  gradient.addColorStop(0.1, 'rgba(255,255,255,0.5)')
  gradient.addColorStop(0.4, 'rgba(255,255,255,0.06)')
  gradient.addColorStop(0.65, 'rgba(0,0,0,1)')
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

/** Surface response per lid finish, tuned against studio packshots. */
const lidSurfaces: Record<
  LidFinish,
  { roughness: number; metalness: number; clearcoat: number; bumpScale: number }
> = {
  // Lacquered wood-grain: satin, with a thin clear coat catching the soft boxes.
  wood: { roughness: 0.46, metalness: 0, clearcoat: 0.45, bumpScale: 0.6 },
  // Brushed, anodised metal (Mehr).
  metal: { roughness: 0.28, metalness: 0.95, clearcoat: 0, bumpScale: 0.25 },
  // Soft-touch plastic cap (Homme).
  matte: { roughness: 0.62, metalness: 0, clearcoat: 0.1, bumpScale: 0.15 },
}

export interface ExternalSurfaceTextures {
  lid: Texture | null
  lidBump: Texture | null
}

export interface ProductMaterials {
  body: MeshPhysicalMaterial
  lid: MeshPhysicalMaterial
  label: MeshStandardMaterial
  /** Dims the product (secondary positions) without changing its hue. 0–1. */
  setPresence(value: number): void
  /** Inner glow near the base. 0–1. */
  setBaseGlow(value: number): void
  /** `owned` textures (generated canvases) are disposed with the materials. */
  setLabelMap(texture: Texture, owned: boolean): void
  dispose(): void
}

/**
 * PBR materials of one product. External lid textures replace the procedural
 * grain; when only a colour map is supplied the relief is disabled rather than
 * mixing a procedural relief with a photographed grain that would not match.
 */
export function createProductMaterials(
  ritual: Ritual,
  anisotropy: number,
  external: ExternalSurfaceTextures = { lid: null, lidBump: null },
): ProductMaterials {
  const { colors, model } = ritual
  const isCan = model.shape === 'foam-can'
  const bodyColor = new Color(colors.primary)
  // An external lid map carries its own colour, so it is not tinted again.
  const lidColor = new Color(external.lid ? '#ffffff' : colors.secondary)
  const labelColor = new Color('#ffffff')
  const surface = lidSurfaces[model.lidFinish]

  const body = new MeshPhysicalMaterial({
    color: bodyColor.clone(),
    vertexColors: true,
    // Frosted, slightly soft-touch body (jars) or satin-lacquered aluminium (can).
    roughness: isCan ? 0.42 : 0.52,
    metalness: isCan ? 0.35 : 0,
    clearcoat: isCan ? 0.6 : 0.3,
    clearcoatRoughness: isCan ? 0.25 : 0.42,
    sheen: isCan ? 0 : 0.18,
    sheenRoughness: 0.8,
    sheenColor: bodyColor.clone().lerp(new Color('#ffffff'), 0.35),
    emissive: new Color(colors.light),
    emissiveMap: getBaseGlowTexture(),
    emissiveIntensity: 0,
  })

  const procedural = getLidTextures(model.lidFinish, anisotropy)
  const lidMap = external.lid ?? procedural.map
  const lidBump = external.lid ? external.lidBump : (external.lidBump ?? procedural.bump)
  const lid = new MeshPhysicalMaterial({
    color: lidColor.clone(),
    map: lidMap,
    bumpMap: lidBump,
    bumpScale: lidBump ? surface.bumpScale : 0,
    roughness: surface.roughness,
    metalness: surface.metalness,
    clearcoat: surface.clearcoat,
    clearcoatRoughness: 0.28,
  })

  const metallicPrint = isMetallicPrint(colors.label)
  const label = new MeshStandardMaterial({
    color: labelColor.clone(),
    transparent: true,
    depthWrite: false,
    roughness: metallicPrint ? 0.36 : 0.55,
    metalness: metallicPrint ? 0.5 : 0.02,
    emissive: new Color(colors.label),
    emissiveIntensity: 0.3,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  })

  let ownedLabel: Texture | null = null
  const baseClearcoat = body.clearcoat
  const lidClearcoat = lid.clearcoat

  return {
    body,
    lid,
    label,
    setPresence(value) {
      body.color.copy(bodyColor).multiplyScalar(value)
      lid.color.copy(lidColor).multiplyScalar(value)
      label.color.copy(labelColor).multiplyScalar(value)
      const reflections = 0.25 + value * 0.75
      body.envMapIntensity = reflections
      lid.envMapIntensity = reflections
      label.envMapIntensity = reflections
      body.clearcoat = baseClearcoat * reflections
      lid.clearcoat = lidClearcoat * reflections
      label.emissiveIntensity = 0.3 * value
    },
    setBaseGlow(value) {
      body.emissiveIntensity = value * carouselConfig.glow.baseGlow
    },
    setLabelMap(texture, owned) {
      if (ownedLabel && ownedLabel !== texture) ownedLabel.dispose()
      ownedLabel = owned ? texture : null
      label.map = texture
      label.emissiveMap = texture
      label.needsUpdate = true
    },
    dispose() {
      ownedLabel?.dispose()
      body.dispose()
      lid.dispose()
      label.dispose()
    },
  }
}
