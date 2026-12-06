<script setup lang="ts">
import { computed } from 'vue'
import ArrowButton from '@/components/ui/ArrowButton.vue'
import PillButton from '@/components/ui/PillButton.vue'
import PillLink from '@/components/ui/PillLink.vue'
import { hasExperience } from '@/data/experiences'
import type { Ritual } from '@/types/ritual'

const props = defineProps<{
  ritual: Ritual
  previousRitual: Ritual
  nextRitual: Ritual
}>()
defineEmits<{ previous: []; next: []; discover: [] }>()

/**
 * Collections with an individual experience open it; the others keep the link
 * to their official page until their experience exists.
 */
const discoverable = computed(() => hasExperience(props.ritual.id))
</script>

<template>
  <div class="carousel-controls">
    <ArrowButton
      direction="previous"
      :label="`Colección anterior: ${previousRitual.shortName}`"
      @press="$emit('previous')"
    />
    <PillButton v-if="discoverable" data-discover @press="$emit('discover')">
      Descubrir ritual
      <span class="visually-hidden">: {{ ritual.name }}</span>
    </PillButton>
    <PillLink
      v-else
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
