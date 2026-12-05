<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import ExperienceStage from '@/components/experience/ExperienceStage.vue'
import SceneBackdrop from '@/components/experience/SceneBackdrop.vue'
import SceneLayer from '@/components/experience/SceneLayer.vue'
import SiteHeader from '@/components/layout/SiteHeader.vue'
import { provideExperienceNavigation } from '@/composables/useExperienceNavigation'
import { useReducedMotion } from '@/composables/useReducedMotion'
import CollectionsScene from '@/scenes/CollectionsScene.vue'
import HeroScene from '@/scenes/HeroScene.vue'
import IngredientsScene from '@/scenes/IngredientsScene.vue'
import StoryScene from '@/scenes/StoryScene.vue'
import { sceneIndex, type SceneId } from '@/utils/sceneMachine'

/**
 * Phases 1–2 focus on the collections carousel, so the experience opens there.
 * Switch to 'hero' once phase 3 lands (any scene can be opened with #scene-id).
 */
const INITIAL_SCENE: SceneId = 'collections'

const reducedMotion = useReducedMotion()
const navigation = provideExperienceNavigation({ initialScene: INITIAL_SCENE, reducedMotion })
const scene = navigation.scene

// Direction of the last move, so leaving scenes exit the right way.
const direction = ref<1 | -1>(1)
watch(scene, (next, previous) => {
  direction.value = sceneIndex(next) >= sceneIndex(previous) ? 1 : -1
})

const sceneNames: Record<SceneId, string> = {
  hero: 'Inicio',
  ingredients: 'Ingredientes',
  collections: 'Colecciones',
  story: 'Filosofía',
}
const announcement = computed(() => `Escena: ${sceneNames[scene.value]}`)
const tone = computed(() => (scene.value === 'collections' ? 'light' : 'dark'))
</script>

<template>
  <ExperienceStage :canvas-visible="scene === 'collections'">
    <SceneBackdrop :scene="scene" />

    <main>
      <SceneLayer :active="scene === 'hero'" :direction="direction">
        <HeroScene @continue="navigation.next" />
      </SceneLayer>
      <SceneLayer :active="scene === 'ingredients'" :direction="direction">
        <IngredientsScene />
      </SceneLayer>
      <SceneLayer :active="scene === 'collections'" :direction="direction">
        <CollectionsScene :active="scene === 'collections'" />
      </SceneLayer>
      <SceneLayer :active="scene === 'story'" :direction="direction">
        <StoryScene @explore="navigation.goTo('collections')" />
      </SceneLayer>
    </main>

    <SiteHeader :scene="scene" :tone="tone" @navigate="navigation.goTo" />
    <p class="visually-hidden" aria-live="polite">{{ announcement }}</p>
  </ExperienceStage>
</template>
