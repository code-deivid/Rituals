/**
 * The last frames drawn while something animated (Phase 4.6): their interval
 * (from the previous frame) and the time `renderer.render` took on the main
 * thread. For the diagnostic panel and the measurements; still scenes add
 * nothing (the stage renders on demand).
 */
export interface FrameSummary {
  frames: number
  meanMs: number
  p50Ms: number
  p95Ms: number
  p99Ms: number
  /** Frames longer than 16.7 ms (one 60 Hz frame) and 33.3 ms (two). */
  over16: number
  over33: number
  renderMeanMs: number
  renderP95Ms: number
}

const percentile = (sorted: number[], p: number) =>
  sorted.length ? (sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))] ?? 0) : 0

export class FrameStats {
  private readonly intervals: number[] = []
  private readonly renders: number[] = []

  private readonly capacity: number

  constructor(capacity = 600) {
    this.capacity = capacity
  }

  add(intervalMs: number, renderMs: number): void {
    // A gap this long is a pause between two movements, not a frame.
    if (intervalMs > 250) return
    this.intervals.push(intervalMs)
    this.renders.push(renderMs)
    if (this.intervals.length > this.capacity) {
      this.intervals.shift()
      this.renders.shift()
    }
  }

  reset(): void {
    this.intervals.length = 0
    this.renders.length = 0
  }

  summary(): FrameSummary {
    const sorted = [...this.intervals].sort((a, b) => a - b)
    const renders = [...this.renders].sort((a, b) => a - b)
    const mean = (list: number[]) =>
      list.length ? list.reduce((a, b) => a + b, 0) / list.length : 0
    // 0.5 ms of slack: a 60 Hz frame measures 16.6–16.8 ms.
    return {
      frames: sorted.length,
      meanMs: mean(sorted),
      p50Ms: percentile(sorted, 0.5),
      p95Ms: percentile(sorted, 0.95),
      p99Ms: percentile(sorted, 0.99),
      over16: sorted.filter((ms) => ms > 17.2).length,
      over33: sorted.filter((ms) => ms > 33.8).length,
      renderMeanMs: mean(renders),
      renderP95Ms: percentile(renders, 0.95),
    }
  }
}
