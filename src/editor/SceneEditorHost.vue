<script setup lang="ts">
/**
 * DEVELOPMENT TOOL — switches the Scene Editor on and off.
 *
 * App.vue imports this file only when `import.meta.env.DEV` is true, through
 * a dynamic import: a production build contains neither this host, nor its
 * shortcut listener, nor the editor.
 *
 * - `?editor=1` in the URL, or Ctrl + Shift + E, opens it. It stays open
 *   across reloads in this tab (sessionStorage) until it is closed.
 * - `?editor=1&preview=1`: a device window opened from the editor; it shows
 *   the scene without controls and follows the editor's drafts live.
 * - The editor itself (panels, overlay, store) is another chunk, loaded the
 *   first time it opens.
 */
import { defineAsyncComponent, onBeforeUnmount, onMounted, ref } from 'vue'

const SceneEditor = defineAsyncComponent(() => import('./SceneEditor.vue'))

const SESSION = 'rituals.sceneEditor.v1.open'
const params = new URLSearchParams(location.search)
const follower = params.get('editor') === '1' && params.get('preview') === '1'
const active = ref(params.get('editor') === '1' || sessionStorage.getItem(SESSION) === '1')

function setActive(value: boolean) {
  active.value = value
  if (follower) return
  if (value) sessionStorage.setItem(SESSION, '1')
  else {
    sessionStorage.removeItem(SESSION)
    // Closing also drops ?editor=1, so a reload shows the site as visitors do.
    const url = new URL(location.href)
    if (url.searchParams.has('editor')) {
      url.searchParams.delete('editor')
      url.searchParams.delete('preview')
      history.replaceState(history.state, '', url)
    }
  }
}

function handleKeydown(event: KeyboardEvent) {
  if (!(event.ctrlKey || event.metaKey) || !event.shiftKey || event.altKey) return
  if (event.code !== 'KeyE') return
  event.preventDefault()
  event.stopImmediatePropagation()
  setActive(!active.value)
}

onMounted(() => {
  if (active.value && !follower) sessionStorage.setItem(SESSION, '1')
  window.addEventListener('keydown', handleKeydown, { capture: true })
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleKeydown, { capture: true })
})
</script>

<template>
  <SceneEditor v-if="active" :preview="follower" :follower="follower" @close="setActive(false)" />
</template>
