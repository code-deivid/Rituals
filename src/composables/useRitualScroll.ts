import { onBeforeUnmount, onMounted, ref, type Ref } from 'vue'
import { chapterPositionFromScroll } from '@/experience/choreography'

/**
 * Turns the native document scroll into a continuous chapter position
 * (2.5 = half-way through the third chapter). The browser scrolls normally:
 * nothing is prevented, hijacked or smoothed here (the 3D product smooths its
 * own motion). Measurements are cached and refreshed on resize.
 */
export function useRitualScroll(sections: Ref<HTMLElement[]>) {
  const position = ref(0)
  /** Overall progress through the experience, 0–1. */
  const progress = ref(0)
  let chapters: { top: number; length: number }[] = []
  let frame = 0

  function measure() {
    const viewportHeight = window.innerHeight
    const list = sections.value
    chapters = list.map((element, index) => {
      const top = element.offsetTop
      const height = element.offsetHeight
      // The last chapter ends when the page cannot scroll any further.
      const length = index === list.length - 1 ? Math.max(1, height - viewportHeight) : height
      return { top, length }
    })
  }

  function update() {
    frame = 0
    const scrollY = window.scrollY
    position.value = chapterPositionFromScroll(scrollY, chapters)
    const max = document.documentElement.scrollHeight - window.innerHeight
    progress.value = max > 0 ? Math.min(1, Math.max(0, scrollY / max)) : 0
  }

  function schedule() {
    if (!frame) frame = requestAnimationFrame(update)
  }

  function handleResize() {
    measure()
    schedule()
  }

  onMounted(() => {
    measure()
    update()
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', handleResize)
  })

  onBeforeUnmount(() => {
    cancelAnimationFrame(frame)
    window.removeEventListener('scroll', schedule)
    window.removeEventListener('resize', handleResize)
  })

  return { position, progress, measure }
}
