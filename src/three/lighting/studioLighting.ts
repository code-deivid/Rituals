import {
  Color,
  DirectionalLight,
  Group,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  PMREMGenerator,
  PointLight,
  type Texture,
  type WebGLRenderer,
} from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { lightingConfig } from '@/config/experience'

export interface StudioLighting {
  readonly group: Group
  /** Coloured light that sits just in front of the active product's base. */
  readonly accent: PointLight
  /** Warm key light from the upper left. */
  readonly key: DirectionalLight
  /** The two cool rim lights behind the products. */
  readonly rims: readonly DirectionalLight[]
  readonly environment: Texture
  dispose(): void
}

/**
 * RoomEnvironment plus a few bright soft boxes, blurred through PMREM. The room
 * gives soft, believable fill; the soft boxes give the long highlights that a
 * product photographer places on lids and glossy surfaces.
 */
function createEnvironment(renderer: WebGLRenderer): Texture {
  const room = new RoomEnvironment()
  const plane = new PlaneGeometry(1, 1)
  for (const box of lightingConfig.softboxes) {
    const material = new MeshBasicMaterial({
      color: new Color(1, 1, 1).multiplyScalar(box.intensity),
    })
    const mesh = new Mesh(plane, material)
    mesh.position.set(box.position[0], box.position[1], box.position[2])
    mesh.scale.set(box.size[0], box.size[1], 1)
    mesh.lookAt(0, 0, 0)
    room.add(mesh)
  }
  const pmrem = new PMREMGenerator(renderer)
  const environment = pmrem.fromScene(room, 0.035).texture
  pmrem.dispose()
  room.traverse((node) => {
    if (node instanceof Mesh) (node.material as MeshBasicMaterial).dispose()
  })
  room.dispose()
  plane.dispose()
  return environment
}

/**
 * Soft product-photography lighting on a black set:
 * - the studio environment for reflections and fill,
 * - a warm key from the upper left,
 * - two cool rims from behind that draw the silhouettes out of the black,
 * - a coloured accent near the base (the "glow" of the active collection).
 * Every intensity lives in `lightingConfig`.
 */
export function createStudioLighting(renderer: WebGLRenderer): StudioLighting {
  const environment = createEnvironment(renderer)
  const group = new Group()
  group.name = 'studio-lighting'

  const [key, rimLeft, rimRight] = [
    lightingConfig.key,
    lightingConfig.rimLeft,
    lightingConfig.rimRight,
    lightingConfig.fill,
  ].map((spec) => {
    const light = new DirectionalLight(new Color(spec.color), spec.intensity)
    light.position.set(spec.position[0], spec.position[1], spec.position[2])
    group.add(light)
    return light
  }) as [DirectionalLight, DirectionalLight, DirectionalLight, DirectionalLight]

  const accent = new PointLight(new Color('#ffffff'), 0, 2.6, 2)
  group.add(accent)

  return {
    group,
    accent,
    key,
    rims: [rimLeft, rimRight],
    environment,
    dispose() {
      environment.dispose()
      group.removeFromParent()
    },
  }
}
