<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { packagingDisplayHeight } from '@/config/experience'
import type { Ritual } from '@/types/ritual'

/**
 * Shown instead of the 3D product when WebGL is unavailable: the collection's
 * packshot when one has been supplied (`fallbackImage`), otherwise a flat
 * silhouette in its colours. A missing image is never requested.
 */
const props = defineProps<{ ritual: Ritual; height: number }>()
const imageFailed = ref(false)
watch(
  () => props.ritual.id,
  () => {
    imageFailed.value = false
  },
)

const showImage = computed(() => props.ritual.fallbackImage !== null && !imageFailed.value)
const displayHeight = computed(
  () => props.height * packagingDisplayHeight[props.ritual.model.shape],
)
</script>

<template>
  <div
    class="product-fallback"
    :style="{
      '--height': `${height}px`,
      '--display-height': `${displayHeight}px`,
      '--glow': ritual.colors.light,
    }"
    aria-hidden="true"
  >
    <Transition name="fallback" mode="out-in">
      <img
        v-if="showImage && ritual.fallbackImage"
        :key="ritual.fallbackImage"
        :src="ritual.fallbackImage"
        alt=""
        class="product-fallback__image"
        @error="imageFailed = true"
      />
      <svg
        v-else-if="ritual.model.shape === 'cream-jar'"
        :key="ritual.id"
        viewBox="0 0 100 100"
        class="product-fallback__image"
      >
        <rect x="1" y="34" width="98" height="65" rx="7" :fill="ritual.colors.primary" />
        <rect x="0" y="1" width="100" height="33" rx="3.5" :fill="ritual.colors.secondary" />
      </svg>
      <svg v-else :key="`${ritual.id}-can`" viewBox="0 0 30 100" class="product-fallback__image">
        <rect x="0.5" y="20" width="29" height="79.5" rx="2" :fill="ritual.colors.primary" />
        <rect x="0.7" y="0.5" width="28.6" height="19" rx="2" :fill="ritual.colors.secondary" />
      </svg>
    </Transition>
  </div>
</template>

<style scoped lang="scss">
.product-fallback {
  position: relative;
  display: grid;
  place-items: end center;
  width: var(--height);
  height: var(--display-height);

  &::before {
    content: '';
    position: absolute;
    left: -35%;
    right: -35%;
    bottom: -18%;
    height: 45%;
    background: radial-gradient(closest-side, var(--glow), transparent);
    opacity: 0.55;
    filter: blur(12px);
    transition: background 0.8s var(--ease-fade);
  }
}

.product-fallback__image {
  position: relative;
  max-width: 100%;
  height: 100%;
  object-fit: contain;
}

.fallback-enter-active,
.fallback-leave-active {
  transition: opacity 0.35s var(--ease-fade);
}

.fallback-enter-from,
.fallback-leave-to {
  opacity: 0;
}
</style>
