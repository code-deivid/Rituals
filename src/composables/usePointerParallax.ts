import { gsap } from 'gsap'
import { onScopeDispose, watch, type WatchSource } from 'vue'
import { PARALLAX_DAMPING_SLOW, damp, pointerToParallax } from '@/experience/parallax'

/**
 * Cursor parallax: one listener and one ticker (GSAP's, shared with the rest of
 * the page) for every layer. It follows the mouse with damping and hands the
 * position (−1…1) and a slower copy, that each element mixes in by its own
 * share so the layers do not move in lockstep, to `onChange`, which moves the
 * elements (experience/sceneMotion.ts). Nothing reactive changes per frame.
 *
 * - Mouse only (`hover: hover` and `pointer: fine`): no gyroscope, no touch.
 * - When the cursor leaves the window, the window loses focus, the tab is
 *   hidden or `enabled` turns false, the layers drift back to their place.
 * - The ticker only runs while something is moving.
 */
export function usePointerParallax(options: {
  /** The damped cursor changed (`slow` is its slower copy), already rounded. */
  onChange: (fast: { x: number; y: number }, slow: { x: number; y: number }) => void
  /** Parallax allowed now (scene visible, no reduced motion…). */
  enabled: WatchSource<boolean>
  /** While true the cursor is not followed and the layers keep their place. */
  held?: () => boolean
}) {
  const finePointer =
    typeof window !== 'undefined' && window.matchMedia('(hover: hover) and (pointer: fine)').matches
  const target = { x: 0, y: 0 }
  const fast = { x: 0, y: 0 }
  const slow = { x: 0, y: 0 }
  let allowed = false
  let running = false
  let last = ''

  /** Rounded: no style work for changes nobody can see. */
  const round = (value: number) => Math.round(value * 1000) / 1000

  function write() {
    const values = [round(fast.x), round(fast.y), round(slow.x), round(slow.y)]
    const key = values.join()
    if (key === last) return
    last = key
    const [fx = 0, fy = 0, sx = 0, sy = 0] = values
    options.onChange({ x: fx, y: fy }, { x: sx, y: sy })
  }

  function settle(value: { x: number; y: number }): boolean {
    const done = Math.abs(value.x - target.x) < 0.0005 && Math.abs(value.y - target.y) < 0.0005
    if (done) {
      value.x = target.x
      value.y = target.y
    }
    return done
  }

  function tick(_time: number, deltaMs: number) {
    // Held: the layers stay exactly where they are (they glide on afterwards).
    if (options.held?.()) return
    const seconds = Math.min(deltaMs, 100) / 1000
    fast.x = damp(fast.x, target.x, seconds)
    fast.y = damp(fast.y, target.y, seconds)
    slow.x = damp(slow.x, target.x, seconds, PARALLAX_DAMPING_SLOW)
    slow.y = damp(slow.y, target.y, seconds, PARALLAX_DAMPING_SLOW)
    const settled = settle(fast) && settle(slow)
    write()
    if (settled) stop()
  }

  function start() {
    if (running) return
    running = true
    gsap.ticker.add(tick)
  }

  function stop() {
    if (!running) return
    running = false
    gsap.ticker.remove(tick)
  }

  function rest() {
    target.x = 0
    target.y = 0
    start()
  }

  function handleMove(event: PointerEvent) {
    if (!allowed || event.pointerType !== 'mouse' || options.held?.()) return
    const point = pointerToParallax(event.clientX, event.clientY, {
      width: window.innerWidth,
      height: window.innerHeight,
    })
    target.x = point.x
    target.y = point.y
    start()
  }

  function handleLeave(event: MouseEvent) {
    if (event.relatedTarget === null) rest()
  }

  /** Hidden tab: back to rest at once, nothing keeps ticking. */
  function handleVisibility() {
    if (!document.hidden) return
    target.x = 0
    target.y = 0
    Object.assign(fast, target)
    Object.assign(slow, target)
    write()
    stop()
  }

  if (finePointer) {
    window.addEventListener('pointermove', handleMove, { passive: true })
    document.documentElement.addEventListener('mouseleave', handleLeave)
    window.addEventListener('blur', rest)
    document.addEventListener('visibilitychange', handleVisibility)
  }

  watch(
    options.enabled,
    (enabled) => {
      allowed = finePointer && enabled
      if (!allowed) rest()
    },
    { immediate: true },
  )

  onScopeDispose(() => {
    stop()
    if (!finePointer) return
    window.removeEventListener('pointermove', handleMove)
    document.documentElement.removeEventListener('mouseleave', handleLeave)
    window.removeEventListener('blur', rest)
    document.removeEventListener('visibilitychange', handleVisibility)
  })
}
