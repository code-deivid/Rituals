import calibration from '../data/mobilePictures.json'
import type { CarouselPhoto, PhotoSize } from '../types/carousel'
import { coverRect, type ViewportSize } from './choreography'
import {
  itemsFor,
  stagingFor,
  type Breakpoint,
  type DecorItem,
  type MobileFrame,
  type SceneComposition,
  type Staging,
} from './compositionSchema'

/**
 * The scene's own mobile picture: a custom `mobile.webp` (an independent
 * vertical composition made by the user, recorded as `custom` in the image
 * manifests by `npm run optimize:images`).
 *
 * - On the mobile screen class (`breakpointOf` → 'mobile', the same function
 *   on the site and in the Scene Editor's iframe) the scene draws that
 *   picture, whole, never stretched and never a crop of the desktop picture.
 *   Desktop and tablet keep the main photograph (`desktop.webp`).
 * - A generated `mobile.webp` (a crop of the main photograph) is not a picture
 *   of its own: it keeps being drawn over its crop, exactly as before.
 * - The custom picture stands in for a crop of the main photograph: that is
 *   how what was measured on the main photograph (pedestal, decor of older
 *   compositions) finds its place on the new picture. When the picture is
 *   calibrated (src/data/mobilePictures.json: where its pedestal is), that
 *   crop is the one that puts the main photograph's pedestal on the
 *   picture's pedestal; otherwise it is the manifest's (the crop the
 *   generated file it replaced had, or a centred one). Positions follow the
 *   picture's content; sizes follow the picture's scale.
 * - The picture is always drawn whole, covering the screen (times the
 *   framing's zoom): never cropped to the main photograph's scale.
 *
 * Coordinates of the mobile composition: fractions of the custom picture when
 * the composition says so (`mobileFrame`, written by the Scene Editor);
 * otherwise (every file written before) fractions of the main photograph,
 * converted here when drawn. If the custom picture goes missing, a
 * composition measured on it is converted back to the main photograph. The
 * files are never rewritten for this: only «Guardar» in the editor writes.
 */

export interface Crop {
  left: number
  top: number
  width: number
  height: number
}

export interface DevicePicture extends PhotoSize {
  /** The crop of the main photograph it stands in for (fractions of it). */
  crop: Crop
}

/** How positions and sizes move between the main photograph and the picture. */
export interface PictureMap {
  crop: Crop
  /** Size factor for widths measured as fractions of the picture width (decor, pedestal). */
  size: number
}

/** Where the pedestal is on the main photograph (a scene's framing). */
export interface SourcePedestal {
  width: number
  height: number
  contactX: number
  contactY: number
  pedestalWidth: number
}

/** A custom picture's calibration: its pedestal, measured on it (fractions of it). */
export interface PictureCalibration {
  width: number
  height: number
  pedestal: { x: number; y: number; width: number }
}

const CALIBRATIONS = (calibration as { pictures: Record<string, PictureCalibration> }).pictures

/** The calibration of a picture, if it was measured on a file of its size. */
export function pictureCalibration(picture: PhotoSize): PictureCalibration | null {
  const entry: PictureCalibration | undefined = CALIBRATIONS[picture.src]
  if (!entry || entry.width !== picture.width || entry.height !== picture.height) return null
  return entry
}

/**
 * The crop of the main photograph a calibrated picture stands in for: the
 * one that lays the photograph's pedestal (`source`) over the picture's,
 * centre on centre and width on width, at the same scale both ways (the
 * picture is never stretched).
 */
export function calibratedCrop(picture: PhotoSize, source: SourcePedestal): Crop | null {
  const entry = pictureCalibration(picture)
  if (!entry || source.pedestalWidth <= 0) return null
  const { pedestal } = entry
  const width = source.pedestalWidth / pedestal.width
  const height = (width * (source.width / source.height)) / (picture.width / picture.height)
  return {
    left: round(source.contactX - pedestal.x * width),
    top: round(source.contactY - pedestal.y * height),
    width: round(width),
    height: round(height),
  }
}

/**
 * The custom mobile picture of a photograph, if the user made one. With the
 * scene's pedestal (`source`) a calibrated picture gets its own crop.
 */
export function customMobilePicture(
  photo: CarouselPhoto | null | undefined,
  source?: SourcePedestal | null,
): DevicePicture | null {
  const mobile = photo?.mobile
  if (!mobile?.custom) return null
  const crop = (source ? calibratedCrop(mobile, source) : null) ?? { ...mobile.crop }
  return { src: mobile.src, width: mobile.width, height: mobile.height, crop }
}

/**
 * The picture a screen class draws instead of the main photograph (mobile
 * only). With the composition's `mobileFrame`, the crop is the one it was
 * composed on (`pictureForFrame`).
 */
export function devicePicture(
  photo: CarouselPhoto | null | undefined,
  breakpoint: Breakpoint,
  source?: SourcePedestal | null,
  frame?: MobileFrame | null,
): DevicePicture | null {
  return breakpoint === 'mobile' ? pictureForFrame(customMobilePicture(photo, source), frame) : null
}

/**
 * The picture with the crop its composition was made on (Phase 4.5.1).
 *
 * A composition's mobile staging is measured from where the scene's pedestal
 * point fell on the picture when it was saved, and `mobileFrame.crop`
 * records that crop (calibrated, or the manifest's centred one). Drawing it
 * with another crop, because a calibration was added, updated or stopped
 * applying, would move the product away from the pedestal the user put it
 * on. So the frame's crop is used whenever the frame describes a picture of
 * the same shape (a picture only re-exported at another resolution keeps its
 * fractions); a picture of another shape keeps its own crop.
 */
export function pictureForFrame(
  picture: DevicePicture | null,
  frame: MobileFrame | null | undefined,
): DevicePicture | null {
  if (!picture || !frame) return picture
  const shape = picture.width / picture.height
  const framed = frame.width / frame.height
  if (Math.abs(framed - shape) > shape * 0.01) return picture
  return { ...picture, crop: { ...frame.crop } }
}

/**
 * The map between the main photograph (aspect `sourceAspect`) and a picture
 * that stands in for `crop` of it. Sizes keep their size on screen when both
 * fill the screen's height (phones): the picture is drawn as tall as its crop.
 */
export function pictureMap(
  picture: { width: number; height: number; crop: Crop },
  sourceAspect: number,
): PictureMap {
  const pictureAspect = picture.width / picture.height
  return {
    crop: { ...picture.crop },
    size: sourceAspect / (picture.crop.height * pictureAspect),
  }
}

/** The map recorded in a composition (`mobileFrame`). */
export function frameMap(frame: MobileFrame, sourceAspect: number): PictureMap {
  return pictureMap(frame, sourceAspect)
}

const round = (value: number, digits = 4) => {
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

export function pointToPicture(map: PictureMap, x: number, y: number) {
  return { x: (x - map.crop.left) / map.crop.width, y: (y - map.crop.top) / map.crop.height }
}

export function pointFromPicture(map: PictureMap, x: number, y: number) {
  return { x: map.crop.left + x * map.crop.width, y: map.crop.top + y * map.crop.height }
}

/** Fields of a framing (experience scene or carousel) that depend on the picture. */
interface FramingFields {
  width: number
  height: number
  focusX: number
  focusY: number
  zoom?: number
  centerPedestal?: boolean
  contactX: number
  contactY: number
  pedestalWidth: number
  horizon?: number
}

/**
 * A framing measured on the main photograph, moved onto the picture: the
 * pedestal where it is on the picture's content, the same product size on
 * screen, and the picture placed where the legacy crop was on this viewport
 * (so an older composition keeps its look). Its focus can then be changed
 * like any other picture's (no `centerPedestal`, which would override it).
 */
export function framingOnPicture<F extends FramingFields>(
  framing: F,
  picture: DevicePicture,
  viewport: ViewportSize,
): F {
  const map = pictureMap(picture, framing.width / framing.height)
  const contact = pointToPicture(map, framing.contactX, framing.contactY)
  // Drawn whole: covering the screen, times the framing's zoom.
  const zoom = Math.max(1, framing.zoom ?? 1)
  // Where the crop was drawn on this viewport, and where the picture goes.
  const legacy = coverRect(framing, viewport)
  const box = {
    cx: legacy.left + (picture.crop.left + picture.crop.width / 2) * legacy.width,
    cy: legacy.top + (picture.crop.top + picture.crop.height / 2) * legacy.height,
  }
  const scale = Math.max(viewport.width / picture.width, viewport.height / picture.height) * zoom
  const width = picture.width * scale
  const height = picture.height * scale
  const focus = (spare: number, start: number) =>
    Math.abs(spare) < 0.5 ? 0.5 : Math.min(Math.max(start / spare, 0), 1)
  const moved = {
    ...framing,
    width: picture.width,
    height: picture.height,
    focusX: round(focus(viewport.width - width, box.cx - width / 2)),
    focusY: round(focus(viewport.height - height, box.cy - height / 2)),
    zoom,
    centerPedestal: false,
    contactX: round(contact.x),
    contactY: round(contact.y),
    pedestalWidth: framing.pedestalWidth * map.size,
    ...(framing.horizon === undefined
      ? {}
      : { horizon: pointToPicture(map, 0, framing.horizon).y }),
  }
  return moved
}

/**
 * A scene (experience zone or carousel setting) drawn on its custom mobile
 * picture: the picture is its only file (`source`), with the desktop variant
 * as a last resort if the picture fails (drawn as a cover, never stretched).
 */
export function sceneOnPicture<
  S extends {
    photo?: CarouselPhoto
    framing: { wide: FramingFields; narrow: FramingFields }
    image?: { wide: PhotoSize | null; narrow: PhotoSize | null }
  },
>(scene: S, picture: DevicePicture, viewport: ViewportSize): S {
  const photo = scene.photo
  const fallback = photo ? (photo.desktop ?? photo.source) : null
  const file: PhotoSize = { src: picture.src, width: picture.width, height: picture.height }
  const next = {
    ...scene,
    photo: {
      source: file,
      desktop: null,
      mobile: null,
      ...(fallback
        ? { fallback: { src: fallback.src, width: fallback.width, height: fallback.height } }
        : {}),
    },
    framing: {
      wide: framingOnPicture(scene.framing.wide, picture, viewport),
      narrow: framingOnPicture(scene.framing.narrow, picture, viewport),
    },
  }
  if (scene.image) next.image = { wide: file, narrow: file }
  return next
}

// --- The mobile composition, on the picture or on the main photograph ---

export function itemToPicture(item: DecorItem, map: PictureMap): DecorItem {
  const point = pointToPicture(map, item.x, item.y)
  return { ...item, x: round(point.x), y: round(point.y), size: round(item.size * map.size) }
}

export function itemFromPicture(item: DecorItem, map: PictureMap): DecorItem {
  const point = pointFromPicture(map, item.x, item.y)
  return { ...item, x: round(point.x), y: round(point.y), size: round(item.size / map.size) }
}

/**
 * Staging moved onto the picture: offsets follow the content, the contact
 * point is mapped, the focus is the picture's own (the legacy one placed the
 * crop and is reproduced by `framingOnPicture`), the zoom is the same number
 * (the picture is drawn whole, its zoom counts from covering the screen).
 */
export function stagingToPicture(staging: Staging, map: PictureMap): Staging {
  const { product, backdrop } = staging
  const contact = pointToPicture(map, backdrop.contactX ?? 0, backdrop.contactY ?? 0)
  const result: Staging = {
    product: {
      ...product,
      x: round(product.x / map.crop.width),
      y: round(product.y / map.crop.height),
    },
    backdrop: {
      ...backdrop,
      focusX: null,
      focusY: null,
      zoom: backdrop.zoom === null ? null : round(Math.max(1, backdrop.zoom)),
      contactX: backdrop.contactX === null ? null : round(contact.x),
      contactY: backdrop.contactY === null ? null : round(contact.y),
    },
  }
  if (staging.look) result.look = { ...staging.look }
  return result
}

export function stagingFromPicture(staging: Staging, map: PictureMap): Staging {
  const { product, backdrop } = staging
  const contact = pointFromPicture(map, backdrop.contactX ?? 0, backdrop.contactY ?? 0)
  const result: Staging = {
    product: {
      ...product,
      x: round(product.x * map.crop.width),
      y: round(product.y * map.crop.height),
    },
    backdrop: {
      ...backdrop,
      focusX: null,
      focusY: null,
      zoom: backdrop.zoom === null ? null : round(Math.max(1, backdrop.zoom)),
      contactX: backdrop.contactX === null ? null : round(contact.x),
      contactY: backdrop.contactY === null ? null : round(contact.y),
    },
  }
  if (staging.look) result.look = { ...staging.look }
  return result
}

/** Whether the mobile list and staging of a composition are measured on its mobile picture. */
export function mobileOnPicture(composition: SceneComposition) {
  const frame = composition.mobileFrame
  return {
    items: Boolean(frame) && composition.breakpoints.mobile !== null,
    staging: Boolean(frame) && composition.staging.mobile !== null,
  }
}

/**
 * The decor and staging a screen class draws, in the coordinates of what it
 * draws: the custom mobile picture (`picture`) or the main photograph.
 * Desktop and tablet are returned as they are.
 */
export function compositionOnDevice(
  composition: SceneComposition,
  breakpoint: Breakpoint,
  picture: DevicePicture | null,
  sourceAspect: number,
): { items: DecorItem[]; staging: Staging | null } {
  const items = itemsFor(composition, breakpoint)
  const staging = stagingFor(composition, breakpoint)
  if (breakpoint !== 'mobile') return { items, staging }
  const measured = mobileOnPicture(composition)
  const frame = composition.mobileFrame
  const toPicture = picture ? pictureMap(picture, sourceAspect) : null
  const fromPicture = frame ? frameMap(frame, sourceAspect) : null
  const convertItems = (onPicture: boolean): DecorItem[] => {
    if (toPicture && !onPicture) return items.map((item) => itemToPicture(item, toPicture))
    if (!toPicture && onPicture && fromPicture) {
      return items.map((item) => itemFromPicture(item, fromPicture))
    }
    return items
  }
  let shown = staging
  if (staging && toPicture && !measured.staging) shown = stagingToPicture(staging, toPicture)
  else if (staging && !toPicture && measured.staging && fromPicture) {
    shown = stagingFromPicture(staging, fromPicture)
  }
  return { items: convertItems(measured.items), staging: shown }
}

/** The `mobileFrame` recorded for a picture. */
export function frameOf(picture: DevicePicture): MobileFrame {
  return { width: picture.width, height: picture.height, crop: { ...picture.crop } }
}
