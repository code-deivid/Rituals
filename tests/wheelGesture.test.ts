import { describe, expect, it } from 'vitest'
import { WheelGestureDetector, normaliseWheelDelta } from '@/utils/wheelGesture'

/** A trackpad flick: a quick ramp up followed by a long decaying inertia tail. */
function flick(start: number, sign = 1): [number, number][] {
  const events: [number, number][] = []
  const ramp = [4, 10, 22, 38, 52]
  ramp.forEach((delta, i) => events.push([start + i * 16, delta * sign]))
  let delta = 52
  let time = start + ramp.length * 16
  while (delta > 1) {
    delta *= 0.94
    events.push([time, delta * sign])
    time += 16
  }
  return events
}

function run(detector: WheelGestureDetector, events: [number, number][]): number[] {
  return events.map(([time, delta]) => detector.push(delta, time)).filter((step) => step !== 0)
}

describe('WheelGestureDetector', () => {
  it('turns one trackpad flick with inertia into exactly one step', () => {
    expect(run(new WheelGestureDetector(), flick(0))).toEqual([1])
  })

  it('reports the direction of the gesture', () => {
    expect(run(new WheelGestureDetector(), flick(0, -1))).toEqual([-1])
  })

  it('counts two flicks separated by a pause as two steps', () => {
    const detector = new WheelGestureDetector()
    const first = flick(0)
    const lastTime = first[first.length - 1]?.[0] ?? 0
    expect(run(detector, [...first, ...flick(lastTime + 400)])).toEqual([1, 1])
  })

  it('detects a fresh push during the inertia of the previous one', () => {
    const detector = new WheelGestureDetector()
    const first = flick(0).slice(0, 40) // still in the inertia tail
    const lastTime = first[first.length - 1]?.[0] ?? 0
    const push: [number, number][] = [
      [lastTime + 16, 60],
      [lastTime + 32, 70],
    ]
    expect(run(detector, [...first, ...push])).toEqual([1, 1])
  })

  it('ignores tiny accidental movements', () => {
    expect(
      run(new WheelGestureDetector(), [
        [0, 3],
        [16, 4],
        [32, 2],
      ]),
    ).toEqual([])
  })

  it('normalises line and page deltas to pixels', () => {
    expect(normaliseWheelDelta(3, 1, 900)).toBe(120)
    expect(normaliseWheelDelta(1, 2, 900)).toBe(900)
    expect(normaliseWheelDelta(12, 0, 900)).toBe(12)
  })
})
