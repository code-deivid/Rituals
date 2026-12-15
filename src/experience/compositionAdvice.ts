import type { Breakpoint, DecorItem, SceneComposition } from './compositionSchema'
import { itemsFor } from './compositionSchema'
import { decorOffset } from './parallax'

/**
 * Advice on a scene's composition: never an error. The art direction is free
 * to place anything anywhere; these notes only point out what usually hurts
 * the reading of a scene, so the Scene Editor can show them while placing
 * elements (and the tests can list them without failing).
 *
 * Pure: no DOM, no Vue.
 */

/** Largest vertical travel, in px, of an object standing on the table when the cursor moves. */
export const STANDING_TRAVEL_MAX = 4

/**
 * Real vertical travel of an element caused by the cursor, in px, at its
 * extremes (pointer and slow pointer at ±1). It is what the visitor sees:
 * an element at depth 0 never moves, whatever its parallax share.
 */
export function pointerTravel(item: Pick<DecorItem, 'depth' | 'parallax'>): {
  x: number
  y: number
} {
  let x = 0
  let y = 0
  for (const sign of [-1, 1]) {
    for (const lag of [0, 1]) {
      const offset = decorOffset(
        { depth: item.depth, parallax: item.parallax, lag },
        { x: sign, y: sign },
        0,
        { x: sign, y: sign },
      )
      x = Math.max(x, Math.abs(offset.x))
      y = Math.max(y, Math.abs(offset.y))
    }
  }
  return { x, y }
}

/** Ambient motion that still reads as calm: at least 10 s a loop, small swings. */
export const DRIFT_ADVICE = { seconds: 10, offset: 16, rotate: 15 } as const

/** Floating petals usually shown on phones (fewer than on desktop, never a crowd). */
export const MOBILE_PETALS = [8, 12] as const

/** An area of the picture usually kept clear (fractions of the picture). */
export interface KeepClearArea {
  label: string
  box: { left: number; right: number; top: number; bottom: number }
  /** Only elements of these planes (all by default). */
  layers?: readonly DecorItem['layer'][]
  /** Screen classes where the area applies. */
  breakpoints: readonly Breakpoint[]
}

/**
 * Areas measured with Playwright at 1440 × 900 on the desktop framing. A new
 * scene adds its own entry; scenes without one get no area advice.
 */
export const KEEP_CLEAR: Readonly<Record<string, readonly KeepClearArea[]>> = {
  'ayurveda/properties': [
    {
      label: 'textos de la zona',
      box: { left: 0.52, right: 0.86, top: 0.15, bottom: 0.9 },
      breakpoints: ['desktop'],
    },
    {
      label: 'etiqueta del producto',
      box: { left: 0.17, right: 0.34, top: 0.48, bottom: 0.78 },
      layers: ['front'],
      breakpoints: ['desktop'],
    },
  ],
  'ayurveda/closing': [
    {
      label: 'textos de la zona',
      box: { left: 0.29, right: 0.71, top: 0.12, bottom: 0.36 },
      breakpoints: ['desktop'],
    },
    {
      label: 'etiqueta del producto',
      box: { left: 0.42, right: 0.58, top: 0.5, bottom: 0.79 },
      layers: ['front'],
      breakpoints: ['desktop'],
    },
  ],
  // Sakura and Yozakura: same layout of the words; the label boxes follow
  // each pedestal (measured on the photographs, checked at 1440 × 900).
  'sakura/properties': [
    {
      label: 'textos de la zona',
      box: { left: 0.52, right: 0.86, top: 0.15, bottom: 0.88 },
      breakpoints: ['desktop'],
    },
    {
      label: 'etiqueta del producto',
      box: { left: 0.13, right: 0.33, top: 0.45, bottom: 0.72 },
      layers: ['front'],
      breakpoints: ['desktop'],
    },
  ],
  'sakura/closing': [
    {
      label: 'textos de la zona',
      box: { left: 0.29, right: 0.71, top: 0.12, bottom: 0.36 },
      breakpoints: ['desktop'],
    },
    {
      label: 'etiqueta del producto',
      box: { left: 0.42, right: 0.58, top: 0.45, bottom: 0.71 },
      layers: ['front'],
      breakpoints: ['desktop'],
    },
  ],
  'yozakura/properties': [
    {
      label: 'textos de la zona',
      box: { left: 0.52, right: 0.86, top: 0.15, bottom: 0.88 },
      breakpoints: ['desktop'],
    },
    {
      label: 'etiqueta del producto',
      box: { left: 0.15, right: 0.37, top: 0.42, bottom: 0.7 },
      layers: ['front'],
      breakpoints: ['desktop'],
    },
  ],
  'yozakura/closing': [
    {
      label: 'textos de la zona',
      box: { left: 0.29, right: 0.71, top: 0.12, bottom: 0.36 },
      breakpoints: ['desktop'],
    },
    {
      label: 'etiqueta del producto',
      box: { left: 0.42, right: 0.58, top: 0.4, bottom: 0.66 },
      layers: ['front'],
      breakpoints: ['desktop'],
    },
  ],
  // Collections integrated on 15 December 2026: the product boxes follow each
  // pedestal (computed from the scene data at 1440 × 900); same text layout.
  'amsterdam/properties': [
    {
      label: 'textos de la zona',
      box: { left: 0.52, right: 0.86, top: 0.15, bottom: 0.88 },
      breakpoints: ['desktop'],
    },
    {
      label: 'etiqueta del producto',
      box: { left: 0.2, right: 0.36, top: 0.49, bottom: 0.77 },
      layers: ['front'],
      breakpoints: ['desktop'],
    },
  ],
  'amsterdam/closing': [
    {
      label: 'textos de la zona',
      box: { left: 0.29, right: 0.71, top: 0.12, bottom: 0.36 },
      breakpoints: ['desktop'],
    },
    {
      label: 'etiqueta del producto',
      box: { left: 0.43, right: 0.56, top: 0.49, bottom: 0.71 },
      layers: ['front'],
      breakpoints: ['desktop'],
    },
  ],
  'mehr/properties': [
    {
      label: 'textos de la zona',
      box: { left: 0.52, right: 0.86, top: 0.15, bottom: 0.88 },
      breakpoints: ['desktop'],
    },
    {
      label: 'etiqueta del producto',
      box: { left: 0.17, right: 0.33, top: 0.52, bottom: 0.8 },
      layers: ['front'],
      breakpoints: ['desktop'],
    },
  ],
  'mehr/closing': [
    {
      label: 'textos de la zona',
      box: { left: 0.29, right: 0.71, top: 0.12, bottom: 0.36 },
      breakpoints: ['desktop'],
    },
    {
      label: 'etiqueta del producto',
      box: { left: 0.43, right: 0.57, top: 0.5, bottom: 0.75 },
      layers: ['front'],
      breakpoints: ['desktop'],
    },
  ],
  'hammam/properties': [
    {
      label: 'textos de la zona',
      box: { left: 0.52, right: 0.86, top: 0.15, bottom: 0.88 },
      breakpoints: ['desktop'],
    },
    {
      label: 'etiqueta del producto',
      box: { left: 0.15, right: 0.31, top: 0.37, bottom: 0.66 },
      layers: ['front'],
      breakpoints: ['desktop'],
    },
  ],
  'hammam/closing': [
    {
      label: 'textos de la zona',
      box: { left: 0.29, right: 0.71, top: 0.12, bottom: 0.36 },
      breakpoints: ['desktop'],
    },
    {
      label: 'etiqueta del producto',
      box: { left: 0.43, right: 0.57, top: 0.46, bottom: 0.71 },
      layers: ['front'],
      breakpoints: ['desktop'],
    },
  ],
  'jing/properties': [
    {
      label: 'textos de la zona',
      box: { left: 0.52, right: 0.86, top: 0.15, bottom: 0.88 },
      breakpoints: ['desktop'],
    },
    {
      label: 'etiqueta del producto',
      box: { left: 0.17, right: 0.33, top: 0.48, bottom: 0.77 },
      layers: ['front'],
      breakpoints: ['desktop'],
    },
  ],
  'jing/closing': [
    {
      label: 'textos de la zona',
      box: { left: 0.29, right: 0.71, top: 0.12, bottom: 0.36 },
      breakpoints: ['desktop'],
    },
    {
      label: 'etiqueta del producto',
      box: { left: 0.44, right: 0.57, top: 0.49, bottom: 0.73 },
      layers: ['front'],
      breakpoints: ['desktop'],
    },
  ],
  'karma/properties': [
    {
      label: 'textos de la zona',
      box: { left: 0.52, right: 0.86, top: 0.15, bottom: 0.88 },
      breakpoints: ['desktop'],
    },
    {
      label: 'etiqueta del producto',
      box: { left: 0.16, right: 0.32, top: 0.43, bottom: 0.71 },
      layers: ['front'],
      breakpoints: ['desktop'],
    },
  ],
  'karma/closing': [
    {
      label: 'textos de la zona',
      box: { left: 0.29, right: 0.71, top: 0.12, bottom: 0.36 },
      breakpoints: ['desktop'],
    },
    {
      label: 'etiqueta del producto',
      box: { left: 0.43, right: 0.57, top: 0.46, bottom: 0.71 },
      layers: ['front'],
      breakpoints: ['desktop'],
    },
  ],
}

export interface CompositionWarning {
  id: string
  name: string
  message: string
}

function inside(item: DecorItem, { box }: KeepClearArea): boolean {
  return item.x > box.left && item.x < box.right && item.y > box.top && item.y < box.bottom
}

/** Advice for the elements drawn on one screen class (visible ones only). */
export function compositionWarnings(
  composition: SceneComposition,
  breakpoint: Breakpoint,
): CompositionWarning[] {
  const areas = (KEEP_CLEAR[`${composition.collection}/${composition.zone}`] ?? []).filter((area) =>
    area.breakpoints.includes(breakpoint),
  )
  const warnings: CompositionWarning[] = []
  for (const item of itemsFor(composition, breakpoint)) {
    if (!item.visible) continue
    for (const area of areas) {
      if ((area.layers ?? [item.layer]).includes(item.layer) && inside(item, area)) {
        warnings.push({ id: item.id, name: item.name, message: `Sobre ${area.label}.` })
      }
    }
    const drift = item.drift
    if (
      drift &&
      (drift.seconds < DRIFT_ADVICE.seconds ||
        Math.max(Math.abs(drift.x), Math.abs(drift.y)) > DRIFT_ADVICE.offset ||
        Math.abs(drift.rotate) > DRIFT_ADVICE.rotate)
    ) {
      warnings.push({
        id: item.id,
        name: item.name,
        message: 'Animación ambiental más amplia o rápida de lo habitual (lujo discreto).',
      })
    }
    if (item.shadow) {
      const travel = pointerTravel(item).y
      if (travel > STANDING_TRAVEL_MAX) {
        warnings.push({
          id: item.id,
          name: item.name,
          message:
            breakpoint === 'mobile'
              ? `Apoyado en la mesa: sube y baja ${travel.toFixed(1)} px con el ratón en ventanas estrechas (en teléfonos no se mueve).`
              : `Apoyado en la mesa, pero sube y baja ${travel.toFixed(1)} px con el cursor.`,
        })
      }
    }
  }
  if (breakpoint === 'mobile') {
    const petals = itemsFor(composition, 'mobile').filter((item) => item.visible && item.drift)
    const [min, max] = MOBILE_PETALS
    if (petals.length && (petals.length < min || petals.length > max)) {
      warnings.push({
        id: '',
        name: 'Escena',
        message: `${String(petals.length)} pétalos en móvil (lo habitual: ${String(min)}–${String(max)}).`,
      })
    }
  }
  return warnings
}
