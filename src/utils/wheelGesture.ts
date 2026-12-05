/**
 * Turns a stream of wheel deltas into discrete gestures, so one flick of a
 * trackpad (with its long inertia tail) produces exactly one step.
 *
 * A new gesture starts when:
 * - the wheel has been quiet for `idleGap` ms, or
 * - a delta spikes well above the decaying recent peak (a fresh push during the
 *   inertia of the previous one), but only once the previous step is old enough
 *   that the spike cannot be the ramp-up of that same gesture.
 *
 * Within a gesture, deltas accumulate and one step fires when they pass
 * `threshold` px. The rest of the gesture is then ignored.
 */
export interface WheelGestureOptions {
  idleGap: number
  threshold: number
  spikeRatio: number
  spikeMinimum: number
  peakDecay: number
  spikeCooldown: number
}

const defaults: WheelGestureOptions = {
  idleGap: 180,
  threshold: 24,
  spikeRatio: 1.8,
  spikeMinimum: 14,
  peakDecay: 0.9,
  spikeCooldown: 400,
}

export type GestureDirection = -1 | 0 | 1

export class WheelGestureDetector {
  private readonly options: WheelGestureOptions
  private lastEventTime = -Infinity
  private lastStepTime = -Infinity
  private peak = 0
  private accumulated = 0
  private armed = true

  constructor(options: Partial<WheelGestureOptions> = {}) {
    this.options = { ...defaults, ...options }
  }

  push(delta: number, time: number): GestureDirection {
    const { idleGap, threshold, spikeRatio, spikeMinimum, peakDecay, spikeCooldown } = this.options
    const magnitude = Math.abs(delta)

    const idle = time - this.lastEventTime > idleGap
    const spike =
      magnitude > Math.max(spikeMinimum, spikeRatio * this.peak) &&
      time - this.lastStepTime > spikeCooldown

    if (idle || (spike && !this.armed)) {
      this.armed = true
      this.accumulated = 0
      if (idle) this.peak = 0
    }

    this.lastEventTime = time
    this.peak = Math.max(magnitude, this.peak * peakDecay)

    if (!this.armed) return 0
    // A change of direction inside a gesture restarts the count.
    if (Math.sign(delta) !== Math.sign(this.accumulated)) this.accumulated = 0
    this.accumulated += delta
    if (Math.abs(this.accumulated) < threshold) return 0

    const direction: GestureDirection = this.accumulated > 0 ? 1 : -1
    this.armed = false
    this.accumulated = 0
    this.lastStepTime = time
    return direction
  }

  reset(): void {
    this.lastEventTime = -Infinity
    this.peak = 0
    this.accumulated = 0
    this.armed = true
  }
}

/** Converts line- and page-mode deltas to pixels. */
export function normaliseWheelDelta(delta: number, deltaMode: number, pageSize: number): number {
  if (deltaMode === 1) return delta * 40
  if (deltaMode === 2) return delta * pageSize
  return delta
}
