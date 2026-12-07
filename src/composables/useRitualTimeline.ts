import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { nextTick, onBeforeUnmount, onMounted, ref, watch, type Ref } from 'vue'
import {
  SCRUB_SECONDS,
  TRACK,
  activeZone,
  buildTrack,
  trackAt,
  type Track,
  type TrackFrame,
} from '@/experience/choreography'

gsap.registerPlugin(ScrollTrigger)

/**
 * The scroll timeline of a ritual experience.
 *
 * The page scrolls natively: no snapping, no wheel interception, no locks. A
 * spacer gives the document the length of the track (`trackLength`), and one
 * ScrollTrigger with `scrub` maps the scroll onto a single tween of one value,
 * the smoothed scroll offset. Every frame, that value goes through the pure
 * choreography functions (`trackAt` …) and `onFrame` paints the product and
 * the HTML layers from it. There is a single source of motion, so nothing can
 * compete for the same property, and stopping or reversing the scroll stops or
 * reverses everything with it.
 *
 * `layers` are the four compositions; their heights decide how much reading
 * scroll each one needs on small screens.
 */
export function useRitualTimeline(
  layers: Ref<HTMLElement[]>,
  options: {
    reducedMotion: Readonly<Ref<boolean>>
    onFrame: (frame: TrackFrame) => void
  },
) {
  const zone = ref(0)
  const trackLength = ref(0)
  let track: Track = buildTrack([], window.innerHeight)
  const frame: TrackFrame = { progress: 0, offsets: [] }
  const smoothed = { scroll: 0 }
  let tween: gsap.core.Tween | null = null
  let observer: ResizeObserver | null = null
  let measuring = 0

  function paint() {
    trackAt(smoothed.scroll, track, frame)
    const current = activeZone(frame.progress)
    if (current !== zone.value) zone.value = current
    options.onFrame(frame)
  }

  /** Track lengths follow the layout: viewport height and composition heights. */
  async function measure() {
    measuring = 0
    const elements = layers.value
    // The first composition never overflows: its height is the small viewport height.
    const screen = elements[0]?.offsetHeight || window.innerHeight
    const overflows = elements.map((element) => element.offsetHeight - screen)
    track = buildTrack(overflows, screen, TRACK)
    if (track.length !== trackLength.value) {
      trackLength.value = track.length
      await nextTick()
      ScrollTrigger.refresh()
    }
    paint()
  }

  function scheduleMeasure() {
    if (!measuring) measuring = requestAnimationFrame(() => void measure())
  }

  function createTrigger() {
    tween?.scrollTrigger?.kill()
    tween?.kill()
    smoothed.scroll = window.scrollY
    tween = gsap.fromTo(
      smoothed,
      { scroll: 0 },
      {
        scroll: () => track.length,
        ease: 'none',
        onUpdate: paint,
        scrollTrigger: {
          start: 0,
          end: () => track.length,
          // Reduced motion: no catch-up delay, the page answers the scroll directly.
          scrub: options.reducedMotion.value ? true : SCRUB_SECONDS,
          invalidateOnRefresh: true,
        },
      },
    )
  }

  onMounted(async () => {
    await measure()
    createTrigger()
    paint()
    observer = new ResizeObserver(scheduleMeasure)
    for (const element of layers.value) observer.observe(element)
    window.addEventListener('resize', scheduleMeasure)
  })

  watch(options.reducedMotion, createTrigger)

  onBeforeUnmount(() => {
    cancelAnimationFrame(measuring)
    observer?.disconnect()
    window.removeEventListener('resize', scheduleMeasure)
    tween?.scrollTrigger?.kill()
    tween?.kill()
    tween = null
  })

  return { zone, trackLength, repaint: paint }
}
