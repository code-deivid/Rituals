<script setup lang="ts">
import { computed, defineAsyncComponent } from 'vue'
import ExperienceStage from '@/components/experience/ExperienceStage.vue'
import SiteHeader from '@/components/layout/SiteHeader.vue'
import { provideCarouselBridge } from '@/composables/useCarouselBridge'
import { provideExperienceNavigation } from '@/composables/useExperienceNavigation'
import { getExperience } from '@/data/experiences'
import { getRitualIndex, rituals } from '@/data/rituals'
import CollectionsScene from '@/scenes/CollectionsScene.vue'
import RitualScene from '@/scenes/RitualScene.vue'

/**
 * The collections carousel is the permanent home. "Descubrir ritual" opens the
 * collection's individual experience on top of it, in the same WebGL canvas:
 * the carousel hands its product over and takes it back on return.
 */
const navigation = provideExperienceNavigation()
provideCarouselBridge()

/**
 * Development only: the Scene Editor (?editor=1 or Ctrl + Shift + E). In a
 * production build this is `null` and the dynamic import is removed, so none
 * of its code, styles or listeners reach the bundle.
 */
const SceneEditorHost = import.meta.env.DEV
  ? defineAsyncComponent(() => import('@/editor/SceneEditorHost.vue'))
  : null

const view = navigation.view
const open = computed(() => {
  const id = navigation.ritualId.value
  if (view.value !== 'ritual' || !id) return null
  const ritual = rituals.find((entry) => entry.id === id)
  const experience = getExperience(id)
  return ritual && experience ? { ritual, experience, index: getRitualIndex(id) } : null
})

const announcement = computed(() =>
  open.value ? `Experiencia: ${open.value.ritual.name}` : 'Colecciones',
)
</script>

<template>
  <ExperienceStage>
    <main>
      <CollectionsScene :focused="view === 'ritual'" />
      <!-- Rendered into <body> (Teleport) so the document can scroll. -->
      <RitualScene
        v-if="open"
        :key="open.ritual.id"
        :experience="open.experience"
        :ritual="open.ritual"
        :index="open.index"
      />
    </main>
  </ExperienceStage>

  <SiteHeader
    :view="view"
    :busy="navigation.phase.value !== 'idle'"
    @back="navigation.closeRitual"
  />
  <p class="visually-hidden" aria-live="polite">{{ announcement }}</p>
  <component :is="SceneEditorHost" v-if="SceneEditorHost" />
</template>
