import { describe, expect, it } from 'vitest'
import { PENDING_LIFETIME, createSceneMachineState, transitionScene } from '@/utils/sceneMachine'

describe('scene state machine', () => {
  it('moves one scene per step, both ways', () => {
    let state = createSceneMachineState('hero')
    state = transitionScene(state, { type: 'STEP', direction: 1, now: 0 })
    expect(state.scene).toBe('ingredients')
    expect(state.transitioning).toBe(true)
    state = transitionScene(state, { type: 'TRANSITION_END', now: 1100 })
    state = transitionScene(state, { type: 'STEP', direction: -1, now: 1200 })
    expect(state.scene).toBe('hero')
  })

  it('stays put at the ends', () => {
    const first = createSceneMachineState('hero')
    expect(transitionScene(first, { type: 'STEP', direction: -1, now: 0 })).toBe(first)
    const last = createSceneMachineState('story')
    expect(transitionScene(last, { type: 'STEP', direction: 1, now: 0 })).toBe(last)
  })

  it('holds at most one step during a transition and replays it', () => {
    let state = createSceneMachineState('hero')
    state = transitionScene(state, { type: 'STEP', direction: 1, now: 0 })
    state = transitionScene(state, { type: 'STEP', direction: 1, now: 100 })
    state = transitionScene(state, { type: 'STEP', direction: 1, now: 200 })
    expect(state.scene).toBe('ingredients')
    state = transitionScene(state, { type: 'TRANSITION_END', now: 1100 })
    // Exactly one more scene, never two.
    expect(state.scene).toBe('collections')
    expect(state.pending).toBeNull()
  })

  it('drops a pending step that is too old', () => {
    let state = createSceneMachineState('hero')
    state = transitionScene(state, { type: 'STEP', direction: 1, now: 0 })
    state = transitionScene(state, { type: 'STEP', direction: 1, now: 10 })
    state = transitionScene(state, { type: 'TRANSITION_END', now: PENDING_LIFETIME + 50 })
    expect(state.scene).toBe('ingredients')
    expect(state.transitioning).toBe(false)
  })

  it('jumps directly with GOTO and clears pending input', () => {
    let state = createSceneMachineState('hero')
    state = transitionScene(state, { type: 'STEP', direction: 1, now: 0 })
    state = transitionScene(state, { type: 'STEP', direction: 1, now: 10 })
    state = transitionScene(state, { type: 'GOTO', scene: 'story' })
    expect(state.scene).toBe('story')
    expect(state.pending).toBeNull()
  })
})
