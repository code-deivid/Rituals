import {
  inject,
  onBeforeUnmount,
  onMounted,
  provide,
  ref,
  shallowRef,
  type InjectionKey,
  type Ref,
  type ShallowRef,
} from 'vue'
import { Stage } from '@/three/core/Stage'
import { createStudioLighting, type StudioLighting } from '@/three/lighting/studioLighting'
import { disposeProductGeometry } from '@/three/geometry/productGeometry'
import { disposeLidTextures } from '@/three/materials/lidTextures'
import { isWebGLAvailable } from '@/utils/webgl'

export interface ExperienceWorld {
  stage: Stage
  lighting: StudioLighting
}

interface ThreeSceneContext {
  world: ShallowRef<ExperienceWorld | null>
  supported: Ref<boolean>
}

const ThreeSceneKey: InjectionKey<ThreeSceneContext> = Symbol('three-scene')

/**
 * Creates the single, persistent WebGL world on `canvas` and makes it available
 * to every scene below. Falls back gracefully (supported = false) when WebGL is
 * missing or the context cannot be created.
 */
export function provideThreeScene(canvas: Ref<HTMLCanvasElement | null>): ThreeSceneContext {
  const world = shallowRef<ExperienceWorld | null>(null)
  const supported = ref(isWebGLAvailable())
  const context: ThreeSceneContext = { world, supported }
  provide(ThreeSceneKey, context)

  onMounted(() => {
    if (!supported.value || !canvas.value) return
    try {
      const stage = new Stage(canvas.value)
      const lighting = createStudioLighting(stage.renderer)
      stage.scene.environment = lighting.environment
      stage.scene.environmentIntensity = 0.55
      stage.scene.add(lighting.group)
      world.value = { stage, lighting }
    } catch (error) {
      console.warn('[rituals] WebGL could not start, showing the fallback.', error)
      supported.value = false
    }
  })

  onBeforeUnmount(() => {
    const current = world.value
    if (!current) return
    current.lighting.dispose()
    disposeProductGeometry()
    disposeLidTextures()
    current.stage.dispose()
    world.value = null
  })

  return context
}

export function useThreeScene(): ThreeSceneContext {
  const context = inject(ThreeSceneKey)
  if (!context) throw new Error('useThreeScene() needs provideThreeScene() in an ancestor')
  return context
}
