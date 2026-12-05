import {
  Color,
  DirectionalLight,
  Group,
  PMREMGenerator,
  PointLight,
  type Texture,
  type WebGLRenderer,
} from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'

export interface StudioLighting {
  readonly group: Group
  /** Coloured light that sits just in front of the active product's base. */
  readonly accent: PointLight
  readonly environment: Texture
  dispose(): void
}

/**
 * Soft product-photography lighting on a black set:
 * - a blurred RoomEnvironment for reflections,
 * - a warm key from the upper left,
 * - two cool rims from behind that draw the silhouettes out of the black,
 * - a coloured accent near the base (the "glow" of the active collection).
 */
export function createStudioLighting(renderer: WebGLRenderer): StudioLighting {
  const pmrem = new PMREMGenerator(renderer)
  const room = new RoomEnvironment()
  const environment = pmrem.fromScene(room, 0.04).texture
  room.dispose()
  pmrem.dispose()

  const group = new Group()
  group.name = 'studio-lighting'

  const key = new DirectionalLight(new Color('#fff4e6'), 1.15)
  key.position.set(-3.5, 4.5, 6)

  const rimLeft = new DirectionalLight(new Color('#e8eefc'), 1.6)
  rimLeft.position.set(-5, 2.5, -4)

  const rimRight = new DirectionalLight(new Color('#e8eefc'), 1.25)
  rimRight.position.set(5, 2, -4)

  const fill = new DirectionalLight(new Color('#ffffff'), 0.35)
  fill.position.set(2, -1, 6)

  const accent = new PointLight(new Color('#ffffff'), 0, 2.6, 2)

  group.add(key, rimLeft, rimRight, fill, accent)

  return {
    group,
    accent,
    environment,
    dispose() {
      environment.dispose()
      group.removeFromParent()
    },
  }
}
