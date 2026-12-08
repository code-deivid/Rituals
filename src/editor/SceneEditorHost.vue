<script setup lang="ts">
/**
 * DEVELOPMENT TOOL — the Scene Editor's foothold in the site.
 *
 * App.vue imports this file only when `import.meta.env.DEV` is true, through a
 * dynamic import: a production build contains neither this host, nor its
 * shortcut listener, nor the editor.
 *
 * - In the site: Ctrl + Shift + E opens the editor (`?editor=1`, its own page,
 *   see src/main.ts), on the collection or ritual being viewed.
 * - In the editor's viewport (`?scene-frame=1`): mounts the agent that lets
 *   the editor select and transform what the scene draws.
 */
import { defineAsyncComponent, onBeforeUnmount, onMounted } from 'vue'

const FrameAgent = defineAsyncComponent(() => import('./FrameAgent.vue'))

const inFrame = new URLSearchParams(location.search).get('scene-frame') === '1'

function handleKeydown(event: KeyboardEvent) {
  if (!(event.ctrlKey || event.metaKey) || !event.shiftKey || event.altKey) return
  if (event.code !== 'KeyE') return
  event.preventDefault()
  event.stopImmediatePropagation()
  location.assign(`${location.pathname}?editor=1`)
}

onMounted(() => {
  if (!inFrame) window.addEventListener('keydown', handleKeydown, { capture: true })
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleKeydown, { capture: true })
})
</script>

<template>
  <FrameAgent v-if="inFrame" />
</template>
