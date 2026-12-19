import { DEFAULT_MAX_PIXEL_RATIO, type RenderLab } from './renderQuality'

/**
 * Graphics settings of the WebGL canvas per screen class (Phase 4.6).
 * PERFORMANCE-PHASE-4.6.md explains every value.
 */
export interface GraphicsSettings {
  screenClass: 'phone' | 'tablet' | 'desktop'
  /** Cap of the canvas's pixel ratio. */
  maxPixelRatio: number
  /** MSAA of the canvas (fixed when the renderer is created). */
  antialias: boolean
  /** Adaptive resolution (AdaptiveResolution) on this screen. */
  adaptive: boolean
  /** Its caps, best first. */
  adaptiveLevels: number[]
}

export interface ScreenInfo {
  width: number
  height: number
  devicePixelRatio: number
  coarsePointer: boolean
  reducedMotion: boolean
  /** The Scene Editor's frame (`?scene-frame=1`, development): what is saved never depends on it. */
  editorFrame?: boolean
}

/**
 * The site's settings, per screen class (measured in Phase 4.6):
 * - phones keep a cap of 2: on a 3x screen the canvas is already 2/3 of the
 *   native resolution, and 1.5 softens the product labels measurably;
 * - tablets are capped at 1.5: at 2 their canvas is 3.9 MP with a 148 MB
 *   multisampled drawing buffer, the heaviest of every screen (1.5: 2.2 MP, 83 MB);
 * - adaptive resolution stays off everywhere: frame intervals cannot tell a
 *   busy main thread from a busy GPU, and it lowered the resolution on a
 *   screen whose GPU took 0.1 ms per frame.
 */
export const GRAPHICS = {
  phone: { maxPixelRatio: DEFAULT_MAX_PIXEL_RATIO, adaptive: false },
  tablet: { maxPixelRatio: 1.5, adaptive: false },
  desktop: { maxPixelRatio: DEFAULT_MAX_PIXEL_RATIO, adaptive: false },
  antialias: true,
  /** Caps the adaptive resolution may use, from its screen class's own cap down. */
  adaptiveLevels: [2, 1.75, 1.5],
} as const

export function screenClassOf(screen: ScreenInfo): GraphicsSettings['screenClass'] {
  if (!screen.coarsePointer) return 'desktop'
  return Math.min(screen.width, screen.height) < 600 ? 'phone' : 'tablet'
}

/** Settings for a screen, with the comparison knobs (development) applied. */
export function graphicsFor(screen: ScreenInfo, lab: RenderLab): GraphicsSettings {
  const screenClass = screenClassOf(screen)
  const own = GRAPHICS[screenClass]
  const maxPixelRatio = lab.maxPixelRatio ?? own.maxPixelRatio
  // Never while motion is reduced: the few frames there are cannot be judged,
  // and a resolution change is a visible change of its own.
  // Nor in the Scene Editor's frame: it must show the composition steadily.
  const adaptive =
    (lab.adaptive ?? own.adaptive) && !screen.reducedMotion && screen.editorFrame !== true
  return {
    screenClass,
    maxPixelRatio,
    antialias: lab.antialias ?? GRAPHICS.antialias,
    adaptive,
    adaptiveLevels: GRAPHICS.adaptiveLevels.filter((level) => level <= maxPixelRatio),
  }
}
