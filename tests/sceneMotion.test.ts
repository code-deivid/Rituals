import { describe, expect, it } from 'vitest'
import { decorOffset, type ResolvedDecor } from '@/experience/parallax'
import {
  DRIFT_EASING,
  REST_TRANSFORM,
  SceneMotion,
  decorTransform,
  driftKeyframes,
  driftTiming,
  isStill,
  type DriftTarget,
  type MotionTarget,
} from '@/experience/sceneMotion'

const drift = { x: 12, y: -8, rotate: 20, seconds: 16, phase: 0.25 }

function decor(id: string, overrides: Partial<ResolvedDecor> = {}): ResolvedDecor {
  return {
    id,
    name: id,
    src: `/images/${id}.webp`,
    width: 100,
    height: 100,
    placement: { x: 0.5, y: 0.5, width: 0.1, rotate: 0, flip: false },
    anchor: { x: 0.5, y: 0.5 },
    depth: 10,
    parallax: { x: 1, y: 0.5 },
    lag: 0.2,
    layer: 'back',
    order: 0,
    opacity: 1,
    shadow: null,
    light: 0,
    blur: 0,
    drift: null,
    ...overrides,
  }
}

/** An element that counts the writes of its `transform`. */
function element(): MotionTarget & { writes: string[] } {
  const writes: string[] = []
  let value = ''
  return {
    writes,
    style: {
      get transform() {
        return value
      },
      set transform(next: string) {
        value = next
        writes.push(next)
      },
    },
  }
}

/** A `.decor__body` whose Web Animations are fakes with a play state. */
function body() {
  const created: { keyframes: Keyframe[]; options: KeyframeAnimationOptions; state: string }[] = []
  const target: DriftTarget = {
    animate(keyframes, options) {
      const record = { keyframes, options, state: 'running' }
      created.push(record)
      return {
        get playState() {
          return record.state
        },
        play() {
          record.state = 'running'
        },
        pause() {
          record.state = 'paused'
        },
        cancel() {
          record.state = 'idle'
        },
      } as unknown as Animation
    },
  }
  return { target, created }
}

function setup(items: ResolvedDecor[], options = { reducedMotion: false }) {
  const motion = new SceneMotion(options)
  const elements = new Map(items.map((item) => [item.id, element()]))
  const bodies = new Map(items.map((item) => [item.id, body()]))
  const targets = new Map([...bodies].map(([id, b]) => [id, b.target]))
  const layer = motion.sync(null, 0, items, elements, targets)
  return { motion, elements, bodies, targets, layer }
}

describe('drift keyframes', () => {
  it('match the former CSS animation (decor-drift) value by value', () => {
    const frames = driftKeyframes(drift)
    expect(frames.map((frame) => frame.offset)).toEqual([0, 0.25, 0.5, 0.75, 1])
    expect(frames.map((frame) => frame.transform)).toEqual([
      'translate3d(0px, 0px, 0px) rotate(0deg)',
      `translate3d(12px, ${-8 * 0.45}px, 0px) rotate(20deg)`,
      `translate3d(${12 * 0.15}px, -8px, 0px) rotate(${20 * 0.2}deg)`,
      `translate3d(${12 * -0.7}px, ${-8 * 0.5}px, 0px) rotate(${20 * -0.65}deg)`,
      'translate3d(0px, 0px, 0px) rotate(0deg)',
    ])
    // `ease-in-out` between keyframes, as `animation-timing-function` did.
    expect(frames.every((frame) => frame.easing === DRIFT_EASING)).toBe(true)
    // Only `transform`: an animation the compositor can run.
    expect(
      frames.every((frame) => Object.keys(frame).sort().join() === 'easing,offset,transform'),
    ).toBe(true)
  })

  it('keep the duration and phase (negative delay) of the composition', () => {
    expect(driftTiming(drift)).toEqual({
      duration: 16000,
      delay: -4000,
      iterations: Infinity,
      easing: 'linear',
    })
  })
})

describe('decor transform', () => {
  it('is the offset of the parallax engine, rounded to a thousandth of a pixel', () => {
    const item = decor('a')
    const pointer = { x: 0.31, y: -0.42 }
    const slow = { x: 0.1, y: -0.2 }
    const offset = decorOffset(item, pointer, 0.37, slow)
    const round = (value: number) => Math.round(value * 1000) / 1000
    expect(decorTransform(item, pointer, slow, 0.37)).toBe(
      `translate3d(${round(offset.x)}px, ${round(offset.y)}px, 0px)`,
    )
  })

  it('is the resting value (never -0) with the cursor centred and no slide', () => {
    expect(decorTransform(decor('a'), { x: -0, y: 0 }, { x: 0, y: -0 }, 0)).toBe(REST_TRANSFORM)
  })

  it('knows which elements never move', () => {
    expect(isStill(decor('a', { depth: 0 }))).toBe(true)
    expect(isStill(decor('a', { parallax: { x: 0, y: 0 } }))).toBe(true)
    expect(isStill(decor('a'))).toBe(false)
  })
})

describe('SceneMotion writes', () => {
  it('writes nothing at rest and nothing for still elements', () => {
    const { motion, elements } = setup([decor('moving'), decor('still', { depth: 0 })])
    motion.setZone(0, 0, true)
    motion.flush()
    expect(elements.get('moving')?.writes).toEqual([])
    motion.setPointer({ x: 0.5, y: 0.5 }, { x: 0.5, y: 0.5 })
    motion.flush()
    expect(elements.get('still')?.writes).toEqual([])
    expect(elements.get('moving')?.writes).toHaveLength(1)
  })

  it('writes only values that changed', () => {
    const { motion, elements } = setup([decor('a')])
    motion.setZone(0, 0, true)
    motion.setPointer({ x: 0.5, y: 0 }, { x: 0.5, y: 0 })
    motion.flush()
    motion.flush()
    motion.setZone(0, 0, true)
    motion.flush()
    expect(elements.get('a')?.writes).toHaveLength(1)
    motion.setZone(0, 0.5, true)
    motion.flush()
    expect(elements.get('a')?.writes).toHaveLength(2)
  })

  it('does not update a zone out of sight, and catches up when it shows', () => {
    const { motion, elements } = setup([decor('a')])
    motion.setZone(0, 1, false)
    motion.setPointer({ x: 0.8, y: 0.2 }, { x: 0.8, y: 0.2 })
    motion.flush()
    expect(elements.get('a')?.writes).toEqual([])
    motion.setZone(0, 0.9, true)
    motion.flush()
    expect(elements.get('a')?.writes).toEqual([
      decorTransform(decor('a'), { x: 0.8, y: 0.2 }, { x: 0.8, y: 0.2 }, 0.9),
    ])
  })

  it('puts every element at rest while the editor freezes the scene', () => {
    const { motion, elements } = setup([decor('a')])
    motion.setZone(0, 0, true)
    motion.setPointer({ x: 1, y: 1 }, { x: 1, y: 1 })
    motion.flush()
    motion.setFrozen(true)
    expect(elements.get('a')?.style.transform).toBe(REST_TRANSFORM)
    motion.setFrozen(false)
    expect(elements.get('a')?.style.transform).not.toBe(REST_TRANSFORM)
  })
})

describe('SceneMotion drifts', () => {
  const drifting = () => [decor('petal', { drift }), decor('leaf')]

  it('creates one animation per drifting element, paused until its zone shows', () => {
    const { motion, bodies } = setup(drifting())
    const petal = bodies.get('petal')?.created ?? []
    expect(petal).toHaveLength(1)
    expect(bodies.get('leaf')?.created).toHaveLength(0)
    expect(petal[0]?.state).toBe('paused')
    motion.setZone(0, 0, true)
    expect(petal[0]?.state).toBe('running')
    motion.setZone(0, 1, false)
    expect(petal[0]?.state).toBe('paused')
  })

  it('pauses with the tab hidden and resumes when it shows', () => {
    const { motion, bodies } = setup(drifting())
    motion.setZone(0, 0, true)
    motion.setHidden(true)
    expect(bodies.get('petal')?.created[0]?.state).toBe('paused')
    motion.setHidden(false)
    expect(bodies.get('petal')?.created[0]?.state).toBe('running')
  })

  it('has no drift with reduced motion, and gets it back without it', () => {
    const { motion, bodies } = setup(drifting(), { reducedMotion: true })
    motion.setZone(0, 0, true)
    expect(bodies.get('petal')?.created).toHaveLength(0)
    motion.setReducedMotion(false)
    expect(bodies.get('petal')?.created).toHaveLength(1)
    motion.setReducedMotion(true)
    expect(bodies.get('petal')?.created[0]?.state).toBe('idle')
  })

  it('keeps a running drift when the editor changes something else, restarts it when its drift changes', () => {
    const { motion, elements, targets, bodies, layer } = setup(drifting())
    motion.setZone(0, 0, true)
    motion.sync(
      layer,
      0,
      [decor('petal', { drift, opacity: 0.5 }), decor('leaf')],
      elements,
      targets,
    )
    expect(bodies.get('petal')?.created).toHaveLength(1)
    motion.sync(
      layer,
      0,
      [decor('petal', { drift: { ...drift, x: 30 } }), decor('leaf')],
      elements,
      targets,
    )
    const created = bodies.get('petal')?.created ?? []
    expect(created).toHaveLength(2)
    expect(created[0]?.state).toBe('idle')
    expect(created[1]?.state).toBe('running')
  })

  it('stops the drifts of elements removed and of detached layers', () => {
    const { motion, elements, targets, bodies, layer } = setup(drifting())
    motion.sync(layer, 0, [decor('leaf')], elements, targets)
    expect(bodies.get('petal')?.created[0]?.state).toBe('idle')
    motion.sync(layer, 0, drifting(), elements, targets)
    motion.dispose()
    expect(bodies.get('petal')?.created[1]?.state).toBe('idle')
  })
})
