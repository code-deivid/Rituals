/**
 * User Timing measures for diagnostics (DevTools Performance panel, traces and
 * tools/perf): `rituals:<what>` from `start` (a `performance.now()` value) to
 * now. Never throws; costs a few microseconds.
 */
export function measureSince(name: string, start: number): void {
  try {
    performance.measure(`rituals:${name}`, { start, end: performance.now() })
  } catch {
    // User Timing unavailable: nothing to record.
  }
}
