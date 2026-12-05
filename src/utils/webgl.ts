/** Feature test for WebGL 2 (Three.js r16x+ requires it). `?webgl=off` forces the fallback. */
export function isWebGLAvailable(): boolean {
  if (typeof window === 'undefined') return false
  if (new URLSearchParams(window.location.search).get('webgl') === 'off') return false
  try {
    const canvas = document.createElement('canvas')
    const context = canvas.getContext('webgl2')
    const available = context !== null
    context?.getExtension('WEBGL_lose_context')?.loseContext()
    return available
  } catch {
    return false
  }
}
