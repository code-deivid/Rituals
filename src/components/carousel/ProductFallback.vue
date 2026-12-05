<script setup lang="ts">
import { ref, watch } from 'vue'
import type { Ritual } from '@/types/ritual'

/**
 * Shown instead of the 3D product when WebGL is unavailable: the collection's
 * still image, or a drawn silhouette in its colours while no photograph exists.
 */
const props = defineProps<{ ritual: Ritual; height: number }>()
const imageFailed = ref(false)
watch(
  () => props.ritual.id,
  () => {
    imageFailed.value = false
  },
)
</script>

<template>
  <div
    class="product-fallback"
    :style="{ '--height': `${height}px`, '--glow': ritual.colors.light }"
    aria-hidden="true"
  >
    <Transition name="fallback" mode="out-in">
      <img
        v-if="!imageFailed"
        :key="ritual.fallbackImage"
        :src="ritual.fallbackImage"
        alt=""
        class="product-fallback__image"
        @error="imageFailed = true"
      />
      <svg v-else :key="ritual.id" viewBox="0 0 100 100" class="product-fallback__image">
        <template v-if="ritual.model.shape === 'jar'">
          <rect x="6" y="38" width="88" height="60" rx="9" :fill="ritual.colors.primary" />
          <rect x="5" y="4" width="90" height="32" rx="4" :fill="ritual.colors.secondary" />
        </template>
        <template v-else>
          <rect x="30" y="26" width="40" height="72" rx="7" :fill="ritual.colors.primary" />
          <rect x="40" y="4" width="20" height="20" rx="2" :fill="ritual.colors.secondary" />
        </template>
      </svg>
    </Transition>
  </div>
</template>

<style scoped lang="scss">
.product-fallback {
  position: relative;
  width: var(--height);
  height: var(--height);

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
  width: 100%;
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
