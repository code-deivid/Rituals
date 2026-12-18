import { gsap } from 'gsap'
import { onBeforeUnmount, onMounted, ref, type Ref } from 'vue'
import { activeZone, nextZone, travelSeconds, type TrackFrame } from '@/experience/choreography'
import { ZONES } from '@/types/experience'
import { WheelGestureDetector, normaliseWheelDelta } from '@/utils/wheelGesture'

/** Minimum vertical swipe, in px, that counts as a gesture on touch screens. */
const SWIPE = 40
/** Margin, in px, below which a scrollable zone counts as scrolled to its edge. */
const EDGE = 2
/** A zone that scrolled itself this recently is still being read. */
const READING_MS = 140

/**
 * Full-page zone navigation of a ritual experience.
 *
 * The four zones are the resting points of the choreography (`progress` = 0, 1,
 * 2, 3). One gesture (wheel flick, trackpad swipe with all its inertia, touch
 * swipe or key) animates `progress` to the next zone with a single tween, so the
 * product travels the whole path between two compositions. The tween always
 * starts from the live `progress`: an interrupted step turns back smoothly, and
 * there is no separate "start pose" that could be computed wrongly.
 *
 * The document itself does not scroll, so nothing is ever prevented or locked:
 * the listeners are passive. A zone whose content is taller than the screen
 * (small phones) scrolls natively; the wheel, touch and keys read it to its
 * edge before stepping to the next zone.
 *
 * `freeze()` decouples everything (used when leaving for the carousel): no more
 * input, no more frames, so nothing can move the product afterwards.
 *
 * A frame never reads the layout: the zones' scroll positions come from their
 * `scroll` events and their overflow is measured again only when a size
 * changes (ResizeObserver, `remeasure()`), so a frame's writes are never
 * followed by a forced style and layout pass in the same frame.
 */
export function useZoneNavigation(
  layers: Ref<HTMLElement[]>,
  options: {
    enabled: () => boolean
    reducedMotion: Readonly<Ref<boolean>>
    onFrame: (frame: TrackFrame) => void
    /**
     * How the product follows a zone taller than the screen while it is read:
     * - `top` (default): it is above the text and rises with it, like a page;
     * - `bottom`: it closes the layout, so it starts lower and rises with the
     *   text into place, like the end of a page;
     * - `fixed`: it stays put (it stands on a scene's pedestal).
     */
    productAnchor?: (index: number) => 'top' | 'bottom' | 'fixed'
    /**
     * Phase 4.5: called before a move to zone `index` from zone `from`. A
     * promise means the pictures on the way are not decoded yet: the move
     * starts when it resolves (the caller bounds the wait), so they never
     * arrive during it. `null`: start now. The move itself is unchanged.
     */
    prepare?: (index: number, from: number) => Promise<void> | null
  },
) {
  const zone = ref(0)
  const last = ZONES.length - 1
  const state = { progress: 0 }
  const frame: TrackFrame = { progress: 0, offsets: ZONES.map(() => 0) }
  let target = 0
  let tween: gsap.core.Tween | null = null
  let frozen = false
  let lastInnerScroll = -Infinity
  /**
   * Scroll position of each zone as its `scroll` events reported it. Browsers
   * scroll on the compositor before a passive wheel event reaches the page, so
   * during that event `scrollTop` may already include the gesture's own scroll
   * (and be at the edge), while this still holds the position before it.
   */
  const knownTop: number[] = ZONES.map(() => 0)
  /** How far each zone can scroll (measured again only when a size changed). */
  const overflow: number[] = ZONES.map(() => 0)
  let measured = false
  const gestures = new WheelGestureDetector()

  /** Reads the zones' overflow and scroll positions (one layout read, only after a change). */
  function measure() {
    layers.value.forEach((layer, index) => {
      overflow[index] = Math.max(layer.scrollHeight - layer.clientHeight, 0)
      knownTop[index] = layer.scrollTop
    })
    measured = true
  }

  /** The zones' sizes may have changed: measure them before the next frame. */
  function remeasure() {
    measured = false
  }

  function paint() {
    if (frozen) return
    if (!measured) measure()
    frame.progress = state.progress
    layers.value.forEach((_layer, index) => {
      const anchor = options.productAnchor?.(index) ?? 'top'
      frame.offsets[index] =
        anchor === 'fixed'
          ? 0
          : (knownTop[index] ?? 0) - (anchor === 'bottom' ? (overflow[index] ?? 0) : 0)
    })
    const current = activeZone(state.progress)
    if (current !== zone.value) zone.value = current
    options.onFrame(frame)
  }

  /** A move waiting for its pictures (`prepare`): the last one asked for wins. */
  let pending: number | null = null

  /** Plays the choreography from where it is to zone `index`. */
  function goTo(index: number) {
    if (frozen) return
    const destination = Math.min(Math.max(index, 0), last)
    if (destination === target && tween) return
    if (pending !== null && destination === pending) return
    pending = null
    if (destination === state.progress) return
    const wait = tween ? null : (options.prepare?.(destination, Math.round(state.progress)) ?? null)
    if (wait) {
      pending = destination
      void wait.then(() => {
        if (pending !== destination || frozen) return
        pending = null
        play(destination)
      })
      return
    }
    play(destination)
  }

  function play(destination: number) {
    if (destination === state.progress) return
    const interrupted = tween !== null
    target = destination
    tween?.kill()
    tween = gsap.to(state, {
      progress: destination,
      duration: travelSeconds(state.progress, destination, options.reducedMotion.value),
      // The pose channels carry their own easing: the progress itself runs
      // linearly. Turning back half-way eases in, so the reversal is not abrupt.
      ease: interrupted ? 'sine.inOut' : 'none',
      onUpdate: paint,
      onComplete: () => {
        tween = null
      },
    })
  }

  function step(direction: 1 | -1) {
    if (frozen || !options.enabled()) return
    // A step while a move waits for its pictures counts from that move.
    const from = pending ?? target
    goTo(nextZone(state.progress, from, direction, tween !== null || pending !== null))
  }

  /** True when the current zone can still scroll natively in `direction`. */
  function scrollsInside(direction: number, top?: number): boolean {
    if (tween || pending !== null) return false
    const layer = layers.value[target]
    if (!layer || layer.scrollHeight - layer.clientHeight <= EDGE) return false
    const position = top ?? layer.scrollTop
    if (direction > 0) return position + layer.clientHeight < layer.scrollHeight - EDGE
    return position > EDGE
  }

  function handleWheel(event: WheelEvent) {
    if (frozen || event.ctrlKey || !options.enabled()) return // pinch-zoom
    const dy = normaliseWheelDelta(event.deltaY, event.deltaMode, window.innerHeight)
    const dx = normaliseWheelDelta(event.deltaX, event.deltaMode, window.innerWidth)
    if (Math.abs(dx) > Math.abs(dy)) return
    // Every event feeds the detector, so one gesture (inertia included) is one
    // step, even when part of it was spent reading a tall zone.
    const direction = gestures.push(dy, performance.now())
    // Outside the zone's own box (a band above the product, on phones), the
    // browser does not scroll it: the wheel reads it from here.
    const layer = layers.value[target]
    if (layer && !isInside(layer, event.target) && scrollsInside(Math.sign(dy))) {
      layer.scrollBy({ top: dy })
      return
    }
    if (direction === 0 || scrollsInside(direction, knownTop[target])) return
    if (!tween && performance.now() - lastInnerScroll < READING_MS) return
    step(direction)
  }

  let touch: {
    y: number
    x: number
    outside: boolean
    inside: { down: boolean; up: boolean }
  } | null = null
  function handleTouchStart(event: TouchEvent) {
    const point = event.touches[0]
    const layer = layers.value[target]
    touch =
      event.touches.length === 1 && point
        ? {
            x: point.clientX,
            y: point.clientY,
            outside: !layer || !isInside(layer, event.target),
            inside: { down: scrollsInside(1), up: scrollsInside(-1) },
          }
        : null
  }
  function handleTouchEnd(event: TouchEvent) {
    const point = event.changedTouches[0]
    const start = touch
    touch = null
    if (!start || !point || frozen || !options.enabled()) return
    const dy = start.y - point.clientY
    const dx = start.x - point.clientX
    if (Math.abs(dy) < SWIPE || Math.abs(dx) > Math.abs(dy)) return
    const direction = dy > 0 ? 1 : -1
    // A swipe that was reading a tall zone does not also change zone. Outside
    // the zone's box the browser did not scroll it: the swipe reads it here.
    if (direction > 0 ? start.inside.down : start.inside.up) {
      if (start.outside) {
        layers.value[target]?.scrollBy({
          top: dy * 1.5,
          behavior: options.reducedMotion.value ? 'instant' : 'smooth',
        })
      }
      return
    }
    step(direction)
  }

  function handleKeydown(event: KeyboardEvent) {
    if (frozen || !options.enabled() || event.defaultPrevented) return
    if (event.altKey || event.ctrlKey || event.metaKey) return
    const element = event.target instanceof HTMLElement ? event.target : null
    if (element?.closest('input, textarea, select, [contenteditable="true"]')) return
    // Space activates the focused button or link, as usual.
    if (event.key === ' ' && element?.closest('a, button')) return

    let direction: 1 | -1 | 0 = 0
    if (['ArrowDown', 'PageDown'].includes(event.key)) direction = 1
    else if (['ArrowUp', 'PageUp'].includes(event.key)) direction = -1
    else if (event.key === ' ') direction = event.shiftKey ? -1 : 1
    else if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault()
      goTo(event.key === 'Home' ? 0 : last)
      return
    }
    if (direction === 0) return
    event.preventDefault()
    const layer = layers.value[target]
    if (layer && scrollsInside(direction)) {
      layer.scrollBy({
        top: direction * layer.clientHeight * 0.8,
        behavior: options.reducedMotion.value ? 'instant' : 'smooth',
      })
      return
    }
    step(direction)
  }

  function isInside(layer: HTMLElement, target: EventTarget | null): boolean {
    return target instanceof Node && layer.contains(target)
  }

  /** Stops the choreography where it is and ignores any further input or frame. */
  function freeze() {
    frozen = true
    pending = null
    tween?.kill()
    tween = null
  }

  function handleLayerScroll(event: Event) {
    const index = layers.value.indexOf(event.currentTarget as HTMLElement)
    if (index >= 0) knownTop[index] = layers.value[index]?.scrollTop ?? 0
    // During a step the tween paints this same frame, after the scroll events.
    if (tween) return
    lastInnerScroll = performance.now()
    paint()
  }

  // A zone, or its content, changed size (fonts, pictures, viewport).
  const resizes =
    typeof ResizeObserver === 'undefined'
      ? null
      : new ResizeObserver(() => {
          remeasure()
        })

  onMounted(() => {
    // The zone, its blocks and their items (positioned items do not resize
    // their parent, so they are watched too).
    for (const layer of layers.value) {
      resizes?.observe(layer)
      for (const child of layer.children) {
        resizes?.observe(child)
        for (const item of child.children) resizes?.observe(item)
      }
    }
    paint()
    window.addEventListener('wheel', handleWheel, { passive: true })
    window.addEventListener('touchstart', handleTouchStart, { passive: true })
    window.addEventListener('touchend', handleTouchEnd, { passive: true })
    window.addEventListener('keydown', handleKeydown)
    for (const layer of layers.value) {
      layer.addEventListener('scroll', handleLayerScroll, { passive: true })
    }
  })

  onBeforeUnmount(() => {
    freeze()
    window.removeEventListener('wheel', handleWheel)
    window.removeEventListener('touchstart', handleTouchStart)
    window.removeEventListener('touchend', handleTouchEnd)
    window.removeEventListener('keydown', handleKeydown)
    for (const layer of layers.value) layer.removeEventListener('scroll', handleLayerScroll)
    resizes?.disconnect()
  })

  return { zone, goTo, freeze, repaint: paint, remeasure }
}
