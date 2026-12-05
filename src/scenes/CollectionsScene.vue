<script setup lang="ts">
import { computed, onBeforeUnmount, ref, toRef, watch } from 'vue'
import CarouselCaption from '@/components/carousel/CarouselCaption.vue'
import CarouselControls from '@/components/carousel/CarouselControls.vue'
import ProductFallback from '@/components/carousel/ProductFallback.vue'
import { SCENE_TRANSITION_MS, useExperienceNavigation } from '@/composables/useExperienceNavigation'
import { useProductCarousel } from '@/composables/useProductCarousel'
import { useReducedMotion } from '@/composables/useReducedMotion'
import { INITIAL_RITUAL_ID, getRitualAt, getRitualIndex, rituals } from '@/data/rituals'

const props = defineProps<{ active: boolean }>()

const reducedMotion = useReducedMotion()
const navigation = useExperienceNavigation()

// The 3D products stay rendered until the scene has finished fading out.
const productsVisible = ref(props.active)
let hideTimer = 0
watch(toRef(props, 'active'), (active) => {
  window.clearTimeout(hideTimer)
  if (active) productsVisible.value = true
  else hideTimer = window.setTimeout(() => (productsVisible.value = false), SCENE_TRANSITION_MS)
})

const carousel = useProductCarousel({
  initialIndex: getRitualIndex(INITIAL_RITUAL_ID),
  visible: productsVisible,
  reducedMotion,
})

const ritual = computed(() => getRitualAt(carousel.activeIndex.value))
const previousRitual = computed(() => getRitualAt(carousel.activeIndex.value - 1))
const nextRitual = computed(() => getRitualAt(carousel.activeIndex.value + 1))

const layoutStyle = computed(() => {
  const { activeBottom, centerY, activeHeight } = carousel.metrics.value
  return {
    '--active-bottom': `${activeBottom}px`,
    '--active-center': `${centerY}px`,
    '--active-height': `${activeHeight}px`,
  }
})

const removeHorizontal = navigation.onHorizontal('collections', (direction) => {
  if (direction > 0) carousel.next()
  else carousel.previous()
})

onBeforeUnmount(() => {
  window.clearTimeout(hideTimer)
  removeHorizontal()
})
</script>

<template>
  <section class="collections" aria-labelledby="collections-title" :style="layoutStyle">
    <header class="collections__header">
      <h2 id="collections-title" class="collections__title">Descubre tu ritual</h2>
      <p class="collections__subtitle">Un momento para ti</p>
    </header>

    <div v-if="!carousel.webgl.value" class="collections__fallback">
      <ProductFallback :ritual="ritual" :height="carousel.metrics.value.activeHeight" />
    </div>

    <div
      class="collections__details"
      role="group"
      aria-roledescription="carrusel"
      aria-label="Colecciones de Rituals"
    >
      <CarouselCaption :ritual="ritual" />
      <CarouselControls
        :ritual="ritual"
        :previous-ritual="previousRitual"
        :next-ritual="nextRitual"
        @previous="carousel.previous"
        @next="carousel.next"
      />
      <p class="collections__position" aria-hidden="true">
        {{ String(carousel.activeIndex.value + 1).padStart(2, '0') }}
        <span>/ {{ String(rituals.length).padStart(2, '0') }}</span>
      </p>
    </div>

    <!-- Every collection stays in the document for assistive tech and search. -->
    <ul class="visually-hidden">
      <li v-for="item in rituals" :key="item.id">
        {{ item.name }}. {{ item.summary }}
        <a :href="item.officialUrl" target="_blank" rel="noopener noreferrer" tabindex="-1">
          {{ item.name }} en rituals.com
        </a>
      </li>
    </ul>
  </section>
</template>

<style scoped lang="scss">
@use '@/styles/mixins';

.collections {
  position: absolute;
  inset: 0;
  color: var(--color-ivory);
}

.collections__header {
  position: absolute;
  top: max(
    24px,
    min(7.5svh, calc(var(--active-center) - var(--active-height) * 0.5 - 150 * var(--u) - 30px))
  );
  left: 0;
  right: 0;
  text-align: center;
}

// Below 900px the header spans the full width: the title starts under it.
@media (max-width: 899px) {
  .collections__header {
    top: max(76px, min(9svh, calc(var(--active-center) - var(--active-height) * 0.5 - 120px)));
  }
}

.collections__title {
  @include mixins.spaced-title(0.24em);

  font-size: max(19px, calc(34 * var(--u)));
  line-height: 1;
}

.collections__subtitle {
  margin-top: max(8px, calc(12 * var(--u)));
  font-family: var(--font-serif);
  font-style: italic;
  font-size: max(18px, calc(27 * var(--u)));
  color: var(--color-ivory-muted);
}

.collections__fallback {
  position: absolute;
  left: 50%;
  top: var(--active-center);
  transform: translate(-50%, -50%);
}

.collections__details {
  position: absolute;
  top: calc(var(--active-bottom) + max(22px, calc(40 * var(--u))));
  left: 50%;
  width: min(88vw, 560px);
  transform: translateX(-50%);
  display: grid;
  justify-items: center;
  gap: max(18px, calc(26 * var(--u)));
}

.collections__position {
  font-family: var(--font-sans);
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  letter-spacing: 0.18em;
  color: var(--color-ivory);

  span {
    color: var(--color-ivory-faint);
  }
}

@media (max-height: 620px) and (min-width: 640px) {
  .collections__position {
    display: none;
  }
}
</style>
