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
import { lightingConfig } from '@/config/experience'
import { Stage } from '@/three/core/Stage'
import { TextureLibrary } from '@/three/materials/textureLibrary'
import { SharedTextureCache } from '@/three/materials/sharedTextures'
import { Ktx2Textures } from '@/three/models/ktx2Textures'
import { createStudioLighting, type StudioLighting } from '@/three/lighting/studioLighting'
import { disposeProductGeometry } from '@/three/geometry/productGeometry'
import { disposeLidTextures } from '@/three/materials/lidTextures'
import { isWebGLAvailable } from '@/utils/webgl'

export interface ExperienceWorld {
  stage: Stage
  lighting: StudioLighting
  /** External image textures, shared and reference-counted. */
  textures: TextureLibrary
  /** Identical textures embedded in several GLB files, shared and reference-counted. */
  sharedTextures: SharedTextureCache
  /** The single KTX2 loader (optimised GLB files), created on first use. */
  ktx2: Ktx2Textures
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
 *
 * The world is built after the page's first paint, in two tasks of its own:
 * the renderer, then the studio environment (PMREM). The first layout and
 * paint of the page never wait for WebGL, and none of the three shares a long
 * task with the others. Nothing is drawn before the world exists, so the
 * result on screen is the same.
 */
export function provideThreeScene(canvas: Ref<HTMLCanvasElement | null>): ThreeSceneContext {
  const world = shallowRef<ExperienceWorld | null>(null)
  const supported = ref(isWebGLAvailable())
  const context: ThreeSceneContext = { world, supported }
  provide(ThreeSceneKey, context)

  let unmounted = false
  /** The renderer while its environment is being prepared (not in `world` yet). */
  let pendingStage: Stage | null = null

  const fail = (error: unknown) => {
    console.warn('[rituals] WebGL could not start, showing the fallback.', error)
    supported.value = false
  }

  onMounted(() => {
    const target = canvas.value
    if (!supported.value || !target) return
    afterPaint(() => {
      if (unmounted) return
      try {
        pendingStage = new Stage(target)
      } catch (error) {
        fail(error)
        return
      }
      nextTask(() => {
        const stage = pendingStage
        pendingStage = null
        if (!stage) return
        if (unmounted) {
          stage.dispose()
          return
        }
        try {
          const lighting = createStudioLighting(stage.renderer)
          stage.scene.environment = lighting.environment
          stage.scene.environmentIntensity = lightingConfig.environment
          stage.scene.add(lighting.group)
          world.value = {
            stage,
            lighting,
            textures: new TextureLibrary(stage.maxAnisotropy),
            sharedTextures: new SharedTextureCache(),
            ktx2: new Ktx2Textures(stage.renderer),
          }
        } catch (error) {
          stage.dispose()
          fail(error)
        }
      })
    })
  })

  onBeforeUnmount(() => {
    unmounted = true
    pendingStage?.dispose()
    pendingStage = null
    const current = world.value
    if (!current) return
    current.lighting.dispose()
    current.textures.dispose()
    current.sharedTextures.dispose()
    current.ktx2.dispose()
    disposeProductGeometry()
    disposeLidTextures()
    current.stage.dispose()
    world.value = null
  })

  return context
}

/** Runs `callback` in a task of its own, right after the next frame is painted. */
function afterPaint(callback: () => void): void {
  requestAnimationFrame(() => {
    nextTask(callback)
  })
}

function nextTask(callback: () => void): void {
  setTimeout(callback, 0)
}

export function useThreeScene(): ThreeSceneContext {
  const context = inject(ThreeSceneKey)
  if (!context) throw new Error('useThreeScene() needs provideThreeScene() in an ancestor')
  return context
}
