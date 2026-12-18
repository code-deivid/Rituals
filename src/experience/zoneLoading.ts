import { ref, type Ref } from 'vue'

/**
 * Phase 4.5 — the pictures of a ritual load zone by zone.
 *
 * Opening a ritual used to request the photographs and cut-outs of its three
 * zones at once: on a phone the two pedestal scenes (the heaviest files) took
 * the bandwidth the first zone needed, and every picture was decoded while
 * the product arrived. Now:
 *
 * - zone 0 (ingredients: its background, cut-outs and ingredient photographs)
 *   loads alone and first;
 * - once every picture of a zone is decoded, the next zone may load, in an
 *   idle moment (`schedule`), so preparing it never competes with a frame of
 *   the animation;
 * - a move to a zone whose pictures (or those of a zone on the way) are not
 *   decoded yet asks for them at once (`prepare`), and starts when they are
 *   ready; if they are late, after `grace` ms as soon as every zone on the
 *   way shows its light preview (Phase 4.5.1: never black, never without its
 *   pedestal), and after `timeout` ms in any case: a slow network never
 *   blocks the visitor for long, and the move itself is unchanged.
 *
 * What a zone waits for is reported by its parts (`expected`: the scene's
 * photograph, its back and front cut-outs, the ingredient photographs), each
 * of them reporting once it is decoded, failed or has nothing to load.
 */
export interface ZoneLoading {
  /** Zones whose pictures may be requested: 0 … allowed − 1. */
  allowed: Readonly<Ref<number>>
  report(zone: number, part: string): void
  isReady(zone: number): boolean
  /** Null when every zone from `from` to `to` is ready; else a bounded wait. */
  prepare(to: number, from: number): Promise<void> | null
  dispose(): void
}

export function createZoneLoading(options: {
  count: number
  /** The parts zone `zone` waits for (read when needed: may change). */
  expected: (zone: number) => readonly string[]
  /** Runs `task` at a quiet moment (requestIdleCallback on the site). */
  schedule: (task: () => void) => () => void
  /**
   * Longest wait for the real pictures (ms) once every zone on the way can
   * already show its light preview (Phase 4.5.1). Default 600.
   */
  grace?: number
  /** Longest wait in any case (ms): navigation is never blocked for long. Default 2000. */
  timeout?: number
  /** Everything may load at once (Scene Editor). */
  all?: boolean
}): ZoneLoading {
  const { count } = options
  const timeout = options.timeout ?? 2000
  const grace = options.grace ?? 600
  const allowed = ref(options.all ? count : Math.min(1, count))
  const reported = new Map<number, Set<string>>()
  const waiters = new Set<() => void>()
  let cancel: (() => void) | null = null
  let disposed = false

  function isReady(zone: number): boolean {
    if (zone >= allowed.value) return false
    const done = reported.get(zone)
    return options.expected(zone).every((part) => done?.has(part))
  }

  /**
   * Something stands for the zone's photograph: its light preview or the
   * photograph itself is decoded (SceneBackdrop reports 'preview').
   */
  function hasPreview(zone: number): boolean {
    if (zone >= allowed.value) return false
    if (!options.expected(zone).includes('photo')) return true
    const done = reported.get(zone)
    return Boolean(done?.has('preview') || done?.has('photo'))
  }

  function advance() {
    if (disposed) return
    for (const resolve of [...waiters]) resolve()
    const next = allowed.value
    if (next >= count || cancel || !isReady(next - 1)) return
    cancel = options.schedule(() => {
      cancel = null
      if (disposed || allowed.value !== next) return
      allowed.value = next + 1
      // A zone with nothing to load is ready at once: go on.
      advance()
    })
  }

  function report(zone: number, part: string) {
    const done = reported.get(zone) ?? new Set<string>()
    done.add(part)
    reported.set(zone, done)
    advance()
  }

  function prepare(to: number, from: number): Promise<void> | null {
    const low = Math.min(to, from)
    const high = Math.max(to, from)
    const zones = Array.from({ length: high - low + 1 }, (_, i) => low + i)
    const ready = () => zones.every(isReady)
    const previewed = () => zones.every(hasPreview)
    if (ready()) return null
    if (allowed.value <= high) {
      cancel?.()
      cancel = null
      allowed.value = high + 1
    }
    const started = Date.now()
    return new Promise((resolve) => {
      // The real pictures, or (after `grace`) their previews, or `timeout` at the latest.
      const done = () => {
        const waited = Date.now() - started
        if (!disposed && !ready() && !(waited >= grace && previewed())) return
        window.clearTimeout(graceTimer)
        window.clearTimeout(timer)
        waiters.delete(done)
        resolve()
      }
      const graceTimer = window.setTimeout(done, grace)
      const timer = window.setTimeout(() => {
        window.clearTimeout(graceTimer)
        waiters.delete(done)
        resolve()
      }, timeout)
      waiters.add(done)
    })
  }

  function dispose() {
    disposed = true
    cancel?.()
    cancel = null
    for (const resolve of [...waiters]) resolve()
    waiters.clear()
  }

  advance()
  return { allowed, report, isReady, prepare, dispose }
}

/** `schedule` for the site: an idle moment (at most `wait` ms later). */
export function idleSchedule(wait = 600) {
  return (task: () => void): (() => void) => {
    if (typeof window.requestIdleCallback === 'function') {
      const id = window.requestIdleCallback(task, { timeout: wait })
      return () => {
        window.cancelIdleCallback(id)
      }
    }
    const id = window.setTimeout(task, 120)
    return () => {
      window.clearTimeout(id)
    }
  }
}
