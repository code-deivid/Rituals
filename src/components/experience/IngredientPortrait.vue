<script setup lang="ts">
import { computed, onMounted, ref, useTemplateRef, watch } from 'vue'
import type { ExperienceIngredient } from '@/types/experience'

/**
 * Circular photograph of an ingredient.
 *
 * With `image` set, the photograph loads for real (eager, async decoding) and
 * fades in once it is decoded, so it never appears half-drawn. Without one (or
 * if the file fails), a plain toned disc with the ingredient's initial stands
 * in: it requests nothing and is labelled as pending by the experience.
 */
const props = defineProps<{ ingredient: ExperienceIngredient }>()

const img = useTemplateRef<HTMLImageElement>('img')
const loaded = ref(false)
const failed = ref(false)

const showImage = computed(() => props.ingredient.image !== null && !failed.value)
const initial = computed(() => props.ingredient.name.trim().charAt(0))

async function handleLoad() {
  try {
    await img.value?.decode()
  } catch {
    // decode() can reject for images that already rendered; showing is still fine.
  }
  loaded.value = true
}

onMounted(() => {
  // An image restored from the cache may finish before the listener exists.
  if (img.value?.complete && img.value.naturalWidth > 0) void handleLoad()
})

watch(
  () => props.ingredient.image?.src,
  () => {
    loaded.value = false
    failed.value = false
  },
)
</script>

<template>
  <span class="portrait" :style="{ '--tone': ingredient.tone }">
    <img
      v-if="showImage && ingredient.image"
      ref="img"
      class="portrait__image"
      :class="{ 'is-loaded': loaded }"
      :src="ingredient.image.src"
      :srcset="ingredient.image.srcset"
      :alt="ingredient.image.alt"
      width="800"
      height="800"
      loading="eager"
      decoding="async"
      @load="handleLoad"
      @error="failed = true"
    />
    <span v-else class="portrait__placeholder" aria-hidden="true">{{ initial }}</span>
  </span>
</template>

<style scoped lang="scss">
.portrait {
  position: relative;
  display: block;
  width: 100%;
  aspect-ratio: 1;
  overflow: hidden;
  border-radius: 50%;
  // Quiet base while the photograph loads: no flash of empty space.
  background: color-mix(in srgb, var(--tone) 14%, var(--color-night));
}

.portrait__image {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  opacity: 0;
  transition: opacity 0.6s var(--ease-fade);

  &.is-loaded {
    opacity: 1;
  }
}

.portrait__placeholder {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  border: 1px solid color-mix(in srgb, var(--tone) 55%, transparent);
  border-radius: 50%;
  font-family: var(--font-serif);
  font-style: italic;
  font-size: 2.6em;
  line-height: 1;
  color: color-mix(in srgb, var(--tone) 70%, var(--color-ivory));
}
</style>
