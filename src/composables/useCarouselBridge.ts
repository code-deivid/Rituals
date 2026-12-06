import { inject, provide, shallowRef, type InjectionKey, type ShallowRef } from 'vue'
import type { ProductCarousel } from '@/three/carousel/ProductCarousel'

/**
 * Shares the one 3D carousel between the home scene that creates it and the
 * ritual experience that borrows its active product. Nothing is rebuilt when
 * moving between the two.
 */
const CarouselBridgeKey: InjectionKey<ShallowRef<ProductCarousel | null>> =
  Symbol('carousel-bridge')

export function provideCarouselBridge(): ShallowRef<ProductCarousel | null> {
  const carousel = shallowRef<ProductCarousel | null>(null)
  provide(CarouselBridgeKey, carousel)
  return carousel
}

export function useCarouselBridge(): ShallowRef<ProductCarousel | null> | null {
  return inject(CarouselBridgeKey, null)
}
