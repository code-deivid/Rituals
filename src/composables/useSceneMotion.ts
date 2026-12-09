import { inject, onBeforeUnmount, onMounted, provide, watch, type InjectionKey } from 'vue'
import type { ResolvedDecor } from '@/experience/parallax'
import {
  SceneMotion,
  type DriftTarget,
  type MotionLayer,
  type MotionTarget,
} from '@/experience/sceneMotion'

const SCENE_MOTION: InjectionKey<SceneMotion> = Symbol('scene-motion')

/** Creates the motion engine of an experience's scenes and offers it to its decor layers. */
export function provideSceneMotion(options: { reducedMotion: boolean; hidden: boolean }) {
  const motion = new SceneMotion(options)
  provide(SCENE_MOTION, motion)
  onBeforeUnmount(() => {
    motion.dispose()
  })
  return motion
}

/**
 * Registers a layer of decor with the engine of its experience, and keeps it
 * in step with its items (the Scene Editor changes them while it edits).
 */
export function useSceneMotionLayer(options: {
  zone: () => number
  items: () => readonly ResolvedDecor[]
  root: () => HTMLElement | null
}) {
  const motion = inject(SCENE_MOTION, null)
  if (!motion) return
  let layer: MotionLayer | null = null

  function sync() {
    const root = options.root()
    if (!root || !motion) return
    const elements = new Map<string, MotionTarget>()
    const bodies = new Map<string, DriftTarget>()
    for (const element of root.querySelectorAll<HTMLElement>('[data-decor]')) {
      const id = element.dataset.decor
      if (!id) continue
      elements.set(id, element)
      const body = element.querySelector<HTMLElement>('.decor__body')
      if (body) bodies.set(id, body)
    }
    layer = motion.sync(layer, options.zone(), options.items(), elements, bodies)
  }

  onMounted(sync)
  // After the DOM shows the new items.
  watch([options.items, options.zone], sync, { flush: 'post' })
  onBeforeUnmount(() => {
    if (layer) motion.detach(layer)
    layer = null
  })
}
