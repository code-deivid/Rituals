<script setup lang="ts">
import ArrowButton from '@/components/ui/ArrowButton.vue'
import PillLink from '@/components/ui/PillLink.vue'
import type { Ritual } from '@/types/ritual'

defineProps<{
  ritual: Ritual
  previousRitual: Ritual
  nextRitual: Ritual
}>()
defineEmits<{ previous: []; next: [] }>()
</script>

<template>
  <div class="carousel-controls">
    <ArrowButton
      direction="previous"
      :label="`Colección anterior: ${previousRitual.shortName}`"
      @press="$emit('previous')"
    />
    <PillLink
      :href="ritual.officialUrl"
      :context="`: ${ritual.name}, en rituals.com (se abre en una pestaña nueva)`"
    >
      Ver colección
    </PillLink>
    <ArrowButton
      direction="next"
      :label="`Colección siguiente: ${nextRitual.shortName}`"
      @press="$emit('next')"
    />
  </div>
</template>

<style scoped lang="scss">
.carousel-controls {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: clamp(20px, calc(100 * var(--u)), 110px);
}
</style>
