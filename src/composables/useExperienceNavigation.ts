import {
  inject,
  onBeforeUnmount,
  onMounted,
  provide,
  readonly,
  ref,
  type InjectionKey,
  type Ref,
} from 'vue'
import { hasExperience } from '@/data/experiences'
import { rituals } from '@/data/rituals'
import type { RitualId } from '@/types/ritual'
import { WheelGestureDetector, normaliseWheelDelta } from '@/utils/wheelGesture'

/** Minimum swipe length, in px, before a touch counts as a gesture. */
const SWIPE_THRESHOLD = 40

/**
 * The carousel is the permanent home; a ritual experience opens on top of it.
 * - `collections`: the carousel takes wheel, keys and swipes; the page does not scroll.
 * - `ritual`: the document scrolls natively and nothing is intercepted
 *   (Escape goes back).
 */
export type ExperienceView = 'collections' | 'ritual'
/** `entering` and `leaving` cover the cinematic transition between the two views. */
export type ViewPhase = 'idle' | 'entering' | 'leaving'

type StepHandler = (direction: 1 | -1) => void

export interface ExperienceNavigation {
  view: Readonly<Ref<ExperienceView>>
  phase: Readonly<Ref<ViewPhase>>
  /** Collection whose experience is open (or was the last one opened). */
  ritualId: Readonly<Ref<RitualId | null>>
  openRitual(id: RitualId): void
  /** Asks to leave; the experience plays its exit and then calls `finishClose`. */
  closeRitual(): void
  finishOpen(): void
  finishClose(): void
  /** Registers the carousel's step handler (wheel, arrows, swipes). */
  onCarouselStep(handler: StepHandler): () => void
}

const NavigationKey: InjectionKey<ExperienceNavigation> = Symbol('experience-navigation')
const ROUTE_PREFIX = '#ritual/'

function isEditable(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)
}

/** `#ritual/ayurveda` → 'ayurveda', only for collections that have an experience. */
export function ritualFromHash(hash: string): RitualId | null {
  if (!hash.startsWith(ROUTE_PREFIX)) return null
  const id = hash.slice(ROUTE_PREFIX.length)
  const ritual = rituals.find((entry) => entry.id === id)
  return ritual && hasExperience(ritual.id) ? ritual.id : null
}

/**
 * Owns the view state and every global input of the home carousel.
 *
 * Nothing is prevented by default. In the carousel the document simply does not
 * scroll; in an experience it scrolls natively. Opening an experience pushes a
 * history entry, so the browser's back button returns to the carousel.
 */
export function provideExperienceNavigation(): ExperienceNavigation {
  const initialRitual = ritualFromHash(window.location.hash)
  const view = ref<ExperienceView>(initialRitual ? 'ritual' : 'collections')
  const phase = ref<ViewPhase>(initialRitual ? 'entering' : 'idle')
  const ritualId = ref<RitualId | null>(initialRitual)
  let stepHandler: StepHandler | null = null

  if (initialRitual) {
    // A deep link still gets a carousel entry to go back to.
    history.replaceState(null, '', window.location.pathname + window.location.search)
    history.pushState({ ritual: initialRitual }, '', `${ROUTE_PREFIX}${initialRitual}`)
  }

  function open(id: RitualId) {
    ritualId.value = id
    view.value = 'ritual'
    phase.value = 'entering'
  }

  function requestClose() {
    if (view.value !== 'ritual' || phase.value === 'leaving') return
    phase.value = 'leaving'
  }

  const navigation: ExperienceNavigation = {
    view: readonly(view),
    phase: readonly(phase),
    ritualId: readonly(ritualId),
    openRitual(id) {
      if (view.value !== 'collections' || phase.value !== 'idle' || !hasExperience(id)) return
      history.pushState({ ritual: id }, '', `${ROUTE_PREFIX}${id}`)
      open(id)
    },
    closeRitual() {
      if (view.value !== 'ritual' || phase.value === 'leaving') return
      const state = history.state as { ritual?: string } | null
      // Going back keeps the history tidy; popstate then starts the exit.
      if (state?.ritual) history.back()
      else requestClose()
    },
    finishOpen() {
      if (phase.value === 'entering') phase.value = 'idle'
    },
    finishClose() {
      view.value = 'collections'
      phase.value = 'idle'
      if (window.location.hash.startsWith(ROUTE_PREFIX)) {
        history.replaceState(null, '', window.location.pathname + window.location.search)
      }
    },
    onCarouselStep(handler) {
      stepHandler = handler
      return () => {
        if (stepHandler === handler) stepHandler = null
      }
    },
  }

  const carouselInput = () => view.value === 'collections' && phase.value === 'idle'
  const step = (direction: 1 | -1) => {
    if (carouselInput()) stepHandler?.(direction)
  }

  function handlePopState() {
    const id = ritualFromHash(window.location.hash)
    if (id && view.value === 'collections') open(id)
    else if (!id && view.value === 'ritual') requestClose()
  }

  const verticalWheel = new WheelGestureDetector()
  const horizontalWheel = new WheelGestureDetector({ threshold: 30 })

  function handleWheel(event: WheelEvent) {
    if (event.ctrlKey || !carouselInput()) return // pinch-zoom, or native scrolling
    const now = performance.now()
    const dx = normaliseWheelDelta(event.deltaX, event.deltaMode, window.innerWidth)
    const dy = normaliseWheelDelta(event.deltaY, event.deltaMode, window.innerHeight)
    const direction =
      Math.abs(dx) > Math.abs(dy) * 1.2
        ? horizontalWheel.push(dx, now)
        : verticalWheel.push(dy, now)
    if (direction !== 0) step(direction)
  }

  function handleKeydown(event: KeyboardEvent) {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return
    if (isEditable(event.target)) return
    if (view.value === 'ritual') {
      if (event.key === 'Escape') navigation.closeRitual()
      return
    }
    if (event.key === 'ArrowRight') step(1)
    else if (event.key === 'ArrowLeft') step(-1)
  }

  let touchStart: { x: number; y: number } | null = null
  function handleTouchStart(event: TouchEvent) {
    const touch = event.touches[0]
    touchStart = event.touches.length === 1 && touch ? { x: touch.clientX, y: touch.clientY } : null
  }
  function handleTouchEnd(event: TouchEvent) {
    const touch = event.changedTouches[0]
    if (!touchStart || !touch || !carouselInput()) return
    const dx = touch.clientX - touchStart.x
    const dy = touch.clientY - touchStart.y
    touchStart = null
    if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE_THRESHOLD) return
    // Swiping left (or up) reveals the next collection.
    if (Math.abs(dx) > Math.abs(dy)) step(dx < 0 ? 1 : -1)
    else step(dy < 0 ? 1 : -1)
  }

  onMounted(() => {
    window.addEventListener('wheel', handleWheel, { passive: true })
    window.addEventListener('keydown', handleKeydown)
    window.addEventListener('touchstart', handleTouchStart, { passive: true })
    window.addEventListener('touchend', handleTouchEnd, { passive: true })
    window.addEventListener('popstate', handlePopState)
  })

  onBeforeUnmount(() => {
    window.removeEventListener('wheel', handleWheel)
    window.removeEventListener('keydown', handleKeydown)
    window.removeEventListener('touchstart', handleTouchStart)
    window.removeEventListener('touchend', handleTouchEnd)
    window.removeEventListener('popstate', handlePopState)
  })

  provide(NavigationKey, navigation)
  return navigation
}

export function useExperienceNavigation(): ExperienceNavigation {
  const navigation = inject(NavigationKey)
  if (!navigation) throw new Error('useExperienceNavigation() needs provideExperienceNavigation()')
  return navigation
}
