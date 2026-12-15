import { photoFields } from '@/experience/zoneBackground'
import type { ExperienceScene, RitualExperience, SceneFraming } from '@/types/experience'

/**
 * Builds the photographic scene of a zone with a pedestal (zones properties
 * and closing) from what was measured on the photograph. Pure data in, data
 * out: each collection keeps its own measurements, light and colours in its
 * file (src/data/experiences/<id>.ts); this only spells out the repetitive
 * parts of `ExperienceScene` (both orientations share the picture and the
 * pedestal, the portrait crop changes).
 */

/** The pedestal's top surface, measured on the source photograph (fractions of it). */
export interface PedestalMeasure {
  /** Centre of the top surface. */
  contactX: number
  contactY: number
  /** Width of the top surface. */
  pedestalWidth: number
  /** Height ÷ width of the top surface's ellipse (camera height). */
  surfaceRatio: number
  /** Forward lean of the product so it is seen from the camera's height (radians). */
  tilt: number
}

/** Crop and product size on one orientation. */
export interface PedestalCrop {
  focusX: number
  focusY: number
  zoom?: number
  /** Keep the pedestal centred on portrait screens. */
  centerPedestal?: boolean
  /** Product height ÷ pedestal top width. */
  productScale: number
}

/** Light, shadow and colours of a scene: what the photograph's light dictates. */
export type SceneLook = Pick<
  ExperienceScene,
  'lighting' | 'shadow' | 'palette' | 'decorTone' | 'provisional'
>

export interface PedestalSceneSpec {
  /** Source photograph under /public (its variants come from sceneImages.json). */
  src: string
  width: number
  height: number
  pedestal: PedestalMeasure
  look: SceneLook
  scrim: ExperienceScene['scrim']
  wide: PedestalCrop
  narrow: PedestalCrop
}

function framing(spec: PedestalSceneSpec, crop: PedestalCrop): SceneFraming {
  const { pedestal } = spec
  return {
    width: spec.width,
    height: spec.height,
    focusX: crop.focusX,
    focusY: crop.focusY,
    ...(crop.zoom === undefined ? {} : { zoom: crop.zoom }),
    ...(crop.centerPedestal ? { centerPedestal: true } : {}),
    contactX: pedestal.contactX,
    contactY: pedestal.contactY,
    pedestalWidth: pedestal.pedestalWidth,
    productScale: crop.productScale,
    surfaceRatio: pedestal.surfaceRatio,
    tilt: pedestal.tilt,
    // Only the provisional set draws it: the line just behind the pedestal.
    horizon: Math.max(0, pedestal.contactY - 0.01),
  }
}

export function pedestalScene(spec: PedestalSceneSpec): ExperienceScene {
  const image = { src: spec.src, width: spec.width, height: spec.height }
  return {
    ...spec.look,
    lighting: { ...spec.look.lighting },
    shadow: { ...spec.look.shadow },
    palette: { ...spec.look.palette },
    scrim: spec.scrim,
    image: { wide: image, narrow: image },
    ...photoFields(spec.src),
    framing: { wide: framing(spec, spec.wide), narrow: framing(spec, spec.narrow) },
  }
}

/**
 * The choreography every collection shares (as Sakura and Yozakura spell it
 * out): large under the ingredients, then on the pedestals, where only the
 * turn is used (position, size and tilt come from the scenes).
 */
export function sharedPoses(): RitualExperience['poses'] {
  const ingredients = { x: 0.5, size: 0.62, depth: 0, turn: 0, tiltX: 0.05, tiltZ: 0, glow: 0.55 }
  const properties = { y: 0.7, size: 0.4, depth: 0, turn: 0.14, tiltX: 0, tiltZ: 0, glow: 0 }
  const closing = { x: 0.5, y: 0.7, size: 0.3, depth: 0, turn: 0, tiltX: 0, tiltZ: 0, glow: 0 }
  return {
    wide: {
      ingredients: { ...ingredients, y: 0.93 },
      properties: { ...properties, x: 0.3 },
      closing: { ...closing },
    },
    narrow: {
      ingredients: { ...ingredients, y: 0.88, size: 0.98 },
      properties: { ...properties, x: 0.5 },
      closing: { ...closing },
    },
  }
}
