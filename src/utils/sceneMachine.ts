/**
 * State machine for the four full-screen scenes.
 *
 * - One STEP moves one scene; while a transition plays, a STEP is held as a
 *   single pending step (never more), and replays when the transition ends if
 *   it is still recent. This stops trackpad inertia from skipping scenes while
 *   never "eating" a deliberate gesture.
 * - GOTO jumps directly (nav links, buttons) and clears anything pending.
 */
export const SCENES = ['hero', 'ingredients', 'collections', 'story'] as const
export type SceneId = (typeof SCENES)[number]

export interface SceneMachineState {
  scene: SceneId
  previous: SceneId | null
  transitioning: boolean
  pending: { direction: 1 | -1; at: number } | null
}

export type SceneMachineEvent =
  | { type: 'STEP'; direction: 1 | -1; now: number }
  | { type: 'GOTO'; scene: SceneId }
  | { type: 'TRANSITION_END'; now: number }

/** A pending step older than this is dropped rather than replayed. */
export const PENDING_LIFETIME = 1600

export function createSceneMachineState(scene: SceneId = 'hero'): SceneMachineState {
  return { scene, previous: null, transitioning: false, pending: null }
}

export function sceneIndex(scene: SceneId): number {
  return SCENES.indexOf(scene)
}

function moveTo(state: SceneMachineState, scene: SceneId): SceneMachineState {
  if (scene === state.scene) return { ...state, pending: null }
  return { scene, previous: state.scene, transitioning: true, pending: null }
}

export function transitionScene(
  state: SceneMachineState,
  event: SceneMachineEvent,
): SceneMachineState {
  switch (event.type) {
    case 'STEP': {
      if (state.transitioning) {
        return { ...state, pending: { direction: event.direction, at: event.now } }
      }
      const target = SCENES[sceneIndex(state.scene) + event.direction]
      return target ? moveTo(state, target) : state
    }
    case 'GOTO':
      return moveTo(state, event.scene)
    case 'TRANSITION_END': {
      const settled: SceneMachineState = { ...state, transitioning: false, pending: null }
      const pending = state.pending
      if (pending && event.now - pending.at <= PENDING_LIFETIME) {
        return transitionScene(settled, {
          type: 'STEP',
          direction: pending.direction,
          now: event.now,
        })
      }
      return settled
    }
  }
}
