import { createApp } from 'vue'
import '@fontsource/cormorant-garamond/400.css'
import '@fontsource/cormorant-garamond/500.css'
import '@fontsource/cormorant-garamond/600.css'
import '@fontsource/cormorant-garamond/400-italic.css'
import '@fontsource/cormorant-garamond/500-italic.css'
import '@fontsource-variable/geist'
import './styles/main.scss'
import App from './App.vue'

/**
 * Development only: `?editor=1` is the Scene Editor's own page (panels around
 * a viewport that loads the site at the size being edited). In a production
 * build the condition is `false` and the dynamic import is removed.
 */
if (import.meta.env.DEV && new URLSearchParams(location.search).get('editor') === '1') {
  void import('./editor/EditorShell.vue').then(({ default: EditorShell }) => {
    document.documentElement.classList.add('scene-editor-page')
    createApp(EditorShell).mount('#app')
  })
} else {
  createApp(App).mount('#app')
}
