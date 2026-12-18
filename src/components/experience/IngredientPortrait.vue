<script setup lang="ts">
import { computed, onMounted, ref, useTemplateRef, watch } from 'vue'
import { measured, srcsetOf } from '@/experience/imageSizes'
import type { ExperienceIngredient } from '@/types/experience'

/**
 * Circular photograph of an ingredient.
 *
 * With `image` set, the photograph loads for real (eager, async decoding) and
 * fades in once it is decoded, so it never appears half-drawn. Without one (or
 * if the file fails), a plain toned disc with the ingredient's initial stands
 * in: it requests nothing and is labelled as pending by the experience.
 *
 * Phase 4.5: the photograph offers its smaller copies (experience/
 * imageSizes.ts) for the circle's width, and `ready` tells the ritual when it
 * is decoded (or failed, or there is none), so the next zones load after it.
 */
const props = defineProps<{ ingredient: ExperienceIngredient }>()
const emit = defineEmits<{ ready: [] }>()

const img = useTemplateRef<HTMLImageElement>('img')
const loaded = ref(false)
const failed = ref(false)

const showImage = computed(() => props.ingredient.image !== null && !failed.value)

/**
 * The photograph's own `srcset` if it has one, else its smaller copies. The
 * circle is at most 150 CSS px wide (RitualScene `--circle`).
 */
const sources = computed(() => {
  const image = props.ingredient.image
  if (!image) return {}
  if (image.srcset) return { srcset: image.srcset }
  const original = measured(image.src)
  const srcset = original ? srcsetOf([original]) : undefined
  return srcset ? { srcset, sizes: 'min(25vw, 150px)' } : {}
})

watch(
  () => loaded.value || !showImage.value,
  (ready) => {
    if (ready) emit('ready')
  },
  { immediate: true },
)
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
      v-bind="sources"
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
