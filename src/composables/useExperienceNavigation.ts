import {
  computed,
  inject,
  onBeforeUnmount,
  onMounted,
  provide,
  shallowRef,
  type ComputedRef,
  type InjectionKey,
  type Ref,
} from 'vue'
import {
  SCENES,
  createSceneMachineState,
  sceneIndex,
  transitionScene,
  type SceneId,
  type SceneMachineEvent,
  type SceneMachineState,
} from '@/utils/sceneMachine'
import { WheelGestureDetector, normaliseWheelDelta } from '@/utils/wheelGesture'

/** How long a scene change takes, in ms. Matches the CSS scene transition. */
export const SCENE_TRANSITION_MS = 1100
const REDUCED_TRANSITION_MS = 220
/** Minimum swipe length, in px, before a touch counts as a gesture. */
const SWIPE_THRESHOLD = 40

type HorizontalHandler = (direction: 1 | -1) => void

export interface ExperienceNavigation {
  state: Readonly<Ref<SceneMachineState>>
  scene: ComputedRef<SceneId>
  index: ComputedRef<number>
  next(): void
  previous(): void
  goTo(scene: SceneId): void
  /** Registers the handler for horizontal input while `scene` is active. */
  onHorizontal(scene: SceneId, handler: HorizontalHandler): () => void
}

const NavigationKey: InjectionKey<ExperienceNavigation> = Symbol('experience-navigation')

function isEditable(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)
}

function isActivatable(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && ['BUTTON', 'A', 'SUMMARY'].includes(target.tagName)
}

function sceneFromHash(): SceneId | null {
  const hash = window.location.hash.slice(1)
  return (SCENES as readonly string[]).includes(hash) ? (hash as SceneId) : null
}

/**
 * Owns the scene state machine and every global input that drives it.
 *
 * Nothing is prevented by default: the document simply does not scroll, so
 * browser shortcuts, zoom, Tab and screen-reader commands keep working. The
 * current scene is mirrored in the URL hash with `replaceState`, so a reload
 * returns to the same place without polluting the history.
 */
export function provideExperienceNavigation(options: {
  initialScene: SceneId
  reducedMotion: Readonly<Ref<boolean>>
}): ExperienceNavigation {
  const state = shallowRef(createSceneMachineState(sceneFromHash() ?? options.initialScene))
  const horizontalHandlers = new Map<SceneId, HorizontalHandler>()
  let transitionTimer = 0

  function dispatch(event: SceneMachineEvent) {
    const before = state.value
    const after = transitionScene(before, event)
    state.value = after

    if (after.scene !== before.scene) {
      window.clearTimeout(transitionTimer)
      const duration = options.reducedMotion.value ? REDUCED_TRANSITION_MS : SCENE_TRANSITION_MS
      transitionTimer = window.setTimeout(() => {
        dispatch({ type: 'TRANSITION_END', now: performance.now() })
      }, duration)
      history.replaceState(null, '', `#${after.scene}`)
    }
  }

  const step = (direction: 1 | -1) => {
    dispatch({ type: 'STEP', direction, now: performance.now() })
  }
  const horizontal = (direction: 1 | -1) => horizontalHandlers.get(state.value.scene)?.(direction)

  const verticalWheel = new WheelGestureDetector()
  const horizontalWheel = new WheelGestureDetector({ threshold: 30 })

  function handleWheel(event: WheelEvent) {
    if (event.ctrlKey) return // pinch-zoom on trackpads
    const now = performance.now()
    const dx = normaliseWheelDelta(event.deltaX, event.deltaMode, window.innerWidth)
    const dy = normaliseWheelDelta(event.deltaY, event.deltaMode, window.innerHeight)
    if (Math.abs(dx) > Math.abs(dy) * 1.2) {
      const direction = horizontalWheel.push(dx, now)
      if (direction !== 0) horizontal(direction)
    } else {
      const direction = verticalWheel.push(dy, now)
      if (direction !== 0) step(direction)
    }
  }

  function handleKeydown(event: KeyboardEvent) {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return
    if (isEditable(event.target)) return
    switch (event.key) {
      case 'ArrowDown':
      case 'PageDown':
        step(1)
        break
      case 'ArrowUp':
      case 'PageUp':
        step(-1)
        break
      case ' ':
        if (!isActivatable(event.target)) step(event.shiftKey ? -1 : 1)
        break
      case 'ArrowRight':
        horizontal(1)
        break
      case 'ArrowLeft':
        horizontal(-1)
        break
      case 'Home':
        dispatch({ type: 'GOTO', scene: SCENES[0] })
        break
      case 'End':
        dispatch({ type: 'GOTO', scene: SCENES[SCENES.length - 1] ?? 'story' })
        break
    }
  }

  let touchStart: { x: number; y: number } | null = null
  function handleTouchStart(event: TouchEvent) {
    const touch = event.touches[0]
    touchStart = event.touches.length === 1 && touch ? { x: touch.clientX, y: touch.clientY } : null
  }
  function handleTouchEnd(event: TouchEvent) {
    const touch = event.changedTouches[0]
    if (!touchStart || !touch) return
    const dx = touch.clientX - touchStart.x
    const dy = touch.clientY - touchStart.y
    touchStart = null
    if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE_THRESHOLD) return
    // Swiping left reveals the next item, swiping up reveals the next scene.
    if (Math.abs(dx) > Math.abs(dy)) horizontal(dx < 0 ? 1 : -1)
    else step(dy < 0 ? 1 : -1)
  }

  onMounted(() => {
    window.addEventListener('wheel', handleWheel, { passive: true })
    window.addEventListener('keydown', handleKeydown)
    window.addEventListener('touchstart', handleTouchStart, { passive: true })
    window.addEventListener('touchend', handleTouchEnd, { passive: true })
  })

  onBeforeUnmount(() => {
    window.clearTimeout(transitionTimer)
    window.removeEventListener('wheel', handleWheel)
    window.removeEventListener('keydown', handleKeydown)
    window.removeEventListener('touchstart', handleTouchStart)
    window.removeEventListener('touchend', handleTouchEnd)
  })

  const navigation: ExperienceNavigation = {
    state,
    scene: computed(() => state.value.scene),
    index: computed(() => sceneIndex(state.value.scene)),
    next: () => {
      step(1)
    },
    previous: () => {
      step(-1)
    },
    goTo: (scene) => {
      dispatch({ type: 'GOTO', scene })
    },
    onHorizontal(scene, handler) {
      horizontalHandlers.set(scene, handler)
      return () => horizontalHandlers.delete(scene)
    },
  }
  provide(NavigationKey, navigation)
  return navigation
}

export function useExperienceNavigation(): ExperienceNavigation {
  const navigation = inject(NavigationKey)
  if (!navigation) throw new Error('useExperienceNavigation() needs provideExperienceNavigation()')
  return navigation
}
