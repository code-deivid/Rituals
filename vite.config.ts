import { fileURLToPath, URL } from 'node:url'
import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'
import { sceneEditorServer } from './tools/sceneEditorServer.ts'

export default defineConfig(({ command }) => ({
  // The Scene Editor's file access only exists in `npm run dev` (apply: 'serve').
  plugins: [vue(), sceneEditorServer()],
  define: {
    // Phase 4.6: the WebGL comparison knobs and diagnostic panel exist in
    // development, and in a build made with VITE_RENDER_LAB=1 (measurements);
    // a literal, so a production build drops their code entirely.
    __RENDER_LAB__: JSON.stringify(command === 'serve' || process.env.VITE_RENDER_LAB === '1'),
  },
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  build: {
    target: 'es2022',
  },
}))
