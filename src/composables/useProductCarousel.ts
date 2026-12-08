import { onBeforeUnmount, ref, shallowRef, watch, type Ref } from 'vue'
import { rituals } from '@/data/rituals'
import { ProductCarousel } from '@/three/carousel/ProductCarousel'
import { computeCarouselMetrics, type CarouselMetrics } from '@/three/carousel/carouselLayout'
import type { CarouselStage } from '@/three/carousel/carouselStage'
import { loadLabelFonts } from '@/three/materials/labelTexture'
import { ringDelta, wrap } from '@/utils/math'
import { useCarouselBridge } from './useCarouselBridge'
import { useThreeScene } from './useThreeScene'

interface Options {
  initialIndex: number
  visible: Ref<boolean>
  reducedMotion: Readonly<Ref<boolean>>
}

/**
 * Vue-facing wrapper around the 3D carousel. When WebGL is unavailable the same
 * API still works (index only), so the HTML fallback shares every control.
 */
export function useProductCarousel({ initialIndex, visible, reducedMotion }: Options) {
  const { world, supported } = useThreeScene()
  const bridge = useCarouselBridge()
  const activeIndex = ref(initialIndex)
  const metrics = shallowRef<CarouselMetrics>(
    computeCarouselMetrics({ width: window.innerWidth, height: window.innerHeight }),
  )
  /** +1 when the last move went forwards, -1 backwards (drives text direction). */
  const direction = ref<1 | -1>(1)
  /** Pedestal of each collection's photographic setting, set by the page. */
  const stages = shallowRef<readonly (CarouselStage | null)[]>([])
  let carousel: ProductCarousel | null = null

  const stopWorldWatch = watch(
    world,
    async (current) => {
      if (!current || carousel) return
      const created = new ProductCarousel(current, rituals, {
        initialIndex: activeIndex.value,
        reducedMotion: reducedMotion.value,
        onActiveChange: (index) => {
          activeIndex.value = index
        },
        onMetricsChange: (next) => {
          metrics.value = next
        },
      })
      carousel = created
      metrics.value = created.metrics
      created.setStages(stages.value)
      if (bridge) bridge.value = created
      created.setVisible(visible.value)
      await loadLabelFonts()
      // The scene may have been unmounted while the fonts loaded.
      if (carousel === created) await created.load()
    },
    { immediate: true },
  )

  // Without WebGL there is no stage to report resizes.
  const handleResize = () => {
    if (!carousel) {
      metrics.value = computeCarouselMetrics({
        width: window.innerWidth,
        height: window.innerHeight,
      })
    }
  }
  window.addEventListener('resize', handleResize)

  watch(visible, (isVisible) => carousel?.setVisible(isVisible))
  watch(stages, (next) => carousel?.setStages(next))
  watch(reducedMotion, (reduced) => carousel?.setReducedMotion(reduced))

  function step(delta: 1 | -1) {
    direction.value = delta
    if (carousel) carousel.step(delta)
    else activeIndex.value = wrap(activeIndex.value + delta, rituals.length)
  }

  function goTo(index: number) {
    const delta = ringDelta(activeIndex.value, index, rituals.length)
    if (delta === 0) return
    direction.value = delta > 0 ? 1 : -1
    if (carousel) carousel.goTo(index)
    else activeIndex.value = wrap(index, rituals.length)
  }

  onBeforeUnmount(() => {
    stopWorldWatch()
    window.removeEventListener('resize', handleResize)
    carousel?.dispose()
    carousel = null
    if (bridge) bridge.value = null
  })

  /** The model of a collection is built (always true without WebGL). */
  function isModelReady(index: number): boolean {
    return carousel ? carousel.isModelReady(index) : true
  }

  function whenModelReady(index: number, timeout?: number): Promise<void> {
    return carousel ? carousel.whenModelReady(index, timeout) : Promise.resolve()
  }

  return {
    isModelReady,
    whenModelReady,
    activeIndex,
    direction,
    metrics,
    stages,
    webgl: supported,
    next: () => {
      step(1)
    },
    previous: () => {
      step(-1)
    },
    goTo,
  }
}
