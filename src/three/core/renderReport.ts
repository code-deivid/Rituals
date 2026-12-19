import { Texture, type Material } from 'three'
import type { Stage } from './Stage'

/**
 * What the canvas costs now (Phase 4.6 diagnostics; development and
 * measurement builds only): resolution, draw calls, triangles, frame times
 * and an estimate of its graphics memory.
 *
 * Memory is an estimate, not a reading of the GPU: drawing buffer (colour +
 * depth/stencil, ×(1 + samples) with MSAA), plus every texture the scene uses
 * at 4 bytes a pixel and a third more for mipmaps (uncompressed, as now).
 */
export function renderReport(stage: Stage) {
  const { renderer, scene } = stage
  const gl = renderer.getContext()
  const attributes = gl.getContextAttributes()
  const samples = attributes?.antialias ? Number(gl.getParameter(gl.SAMPLES)) || 4 : 0
  const width = gl.drawingBufferWidth
  const height = gl.drawingBufferHeight
  const bufferBytes = width * height * 8 * (1 + samples)

  const textures = new Set<Texture>()
  scene.traverse((node) => {
    const material = (node as { material?: Material | Material[] }).material
    if (!material) return
    for (const entry of Array.isArray(material) ? material : [material]) {
      for (const value of Object.values(entry)) if (value instanceof Texture) textures.add(value)
    }
  })
  if (scene.environment) textures.add(scene.environment)
  let textureBytes = 0
  for (const texture of textures) {
    const image = texture.image as { width?: number; height?: number } | undefined
    const w = image?.width ?? 0
    const h = image?.height ?? 0
    textureBytes += w * h * 4 * (texture.generateMipmaps ? 4 / 3 : 1)
  }
  const info = renderer.info
  return {
    screenClass: stage.graphics.screenClass,
    devicePixelRatio: window.devicePixelRatio,
    pixelRatio: stage.pixelRatio,
    maxPixelRatio: stage.graphics.maxPixelRatio,
    adaptive: stage.adaptive
      ? {
          cap: stage.adaptive.cap,
          level: stage.adaptive.levelIndex,
          pending: stage.adaptive.pending,
        }
      : null,
    css: { width: stage.viewport.width, height: stage.viewport.height },
    canvas: { width, height },
    antialias: Boolean(attributes?.antialias),
    samples,
    pbr: stage.lab.pbr,
    calls: info.render.calls,
    triangles: info.render.triangles,
    programs: info.programs?.length ?? 0,
    geometries: info.memory.geometries,
    textures: textures.size,
    memoryMB: {
      drawingBuffer: bufferBytes / 1048576,
      textures: textureBytes / 1048576,
    },
    frames: stage.stats.summary(),
  }
}

export type RenderReport = ReturnType<typeof renderReport>

declare global {
  interface Window {
    /** Development and measurement builds only (ExperienceStage). */
    __rituals3d?: { report: () => RenderReport; reset: () => void }
  }
}
