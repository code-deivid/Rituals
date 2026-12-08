import { fileURLToPath, URL } from 'node:url'
import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'
import { sceneEditorServer } from './tools/sceneEditorServer.ts'

export default defineConfig({
  // The Scene Editor's file access only exists in `npm run dev` (apply: 'serve').
  plugins: [vue(), sceneEditorServer()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  build: {
    target: 'es2022',
  },
})
