export function clamp(value: number, min = 0, max = 1): number {
  return Math.min(max, Math.max(min, value))
}

export function lerp(from: number, to: number, amount: number): number {
  return from + (to - from) * amount
}

/** Modulo that always returns a value in [0, divisor). */
export function wrap(value: number, divisor: number): number {
  return ((value % divisor) + divisor) % divisor
}

/** Signed distance from `from` to `to` on a ring of `count` items, in [-count/2, count/2). */
export function ringDelta(from: number, to: number, count: number): number {
  return wrap(to - from + count / 2, count) - count / 2
}

/** Linear interpolation through a table of samples placed at 0, 1, 2… */
export function sampleTable(table: readonly number[], position: number): number {
  const last = table.length - 1
  if (last < 0) return 0
  const clamped = clamp(position, 0, last)
  const index = Math.min(Math.floor(clamped), last - 1)
  if (index < 0) return table[0] ?? 0
  const from = table[index] ?? 0
  const to = table[index + 1] ?? from
  return lerp(from, to, clamped - index)
}

/** Deterministic Park–Miller generator, so procedural textures look identical on every load. */
export function createSeededRandom(seed: number): () => number {
  let state = Math.max(1, Math.floor(seed) % 2147483647)
  return () => {
    state = (state * 16807) % 2147483647
    return (state - 1) / 2147483646
  }
}
