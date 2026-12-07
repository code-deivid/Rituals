import {
  CanvasTexture,
  Color,
  CylinderGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  RepeatWrapping,
  SRGBColorSpace,
  type Scene,
} from 'three'
import type { SceneAnchor } from '@/experience/choreography'
import { pixelToWorld, worldPerPixel, type Viewport, type WorldPoint } from '../core/screenSpace'

/** Thickness of the provisional pedestal, relative to its top diameter. */
const THICKNESS = 0.11

/**
 * Provisional pedestal of the final scene, in the same 3D world as the product.
 *
 * Only drawn while the scene has no photograph: with a photograph, the
 * pedestal is the one in the picture and nothing is drawn here. Placed from the
 * same anchor as the product (`sceneAnchor`). The contact shadow is drawn over
 * the backdrop (SceneBackdrop), not here.
 */
export class ScenePedestal {
  private readonly group = new Group()
  private readonly pedestal: Mesh<CylinderGeometry, MeshStandardMaterial[]>
  private readonly ground: Mesh<PlaneGeometry, MeshBasicMaterial>
  private readonly textures: CanvasTexture[] = []
  private readonly point: WorldPoint = { x: 0, y: 0, z: 0 }
  private provisional: boolean

  constructor(scene: Scene, options: { provisional: boolean; wood: string }) {
    this.provisional = options.provisional
    this.group.name = 'ritual-scene-pedestal'
    this.group.visible = false

    const side = this.texture(woodSide(options.wood))
    side.wrapS = RepeatWrapping
    side.repeat.set(3, 1)
    const top = this.texture(woodTop(options.wood))
    const sideMaterial = new MeshStandardMaterial({
      map: side,
      roughness: 0.72,
      metalness: 0,
      transparent: true,
    })
    const topMaterial = new MeshStandardMaterial({
      map: top,
      roughness: 0.6,
      metalness: 0,
      transparent: true,
    })
    // CylinderGeometry groups: 0 side, 1 top, 2 bottom.
    this.pedestal = new Mesh(new CylinderGeometry(1, 1, 1, 128, 1), [
      sideMaterial,
      topMaterial,
      sideMaterial,
    ])

    // Soft shadow of the pedestal on the table.
    this.ground = new Mesh(
      new PlaneGeometry(1, 1),
      new MeshBasicMaterial({
        map: this.texture(radialShadow()),
        color: new Color('#000000'),
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
      }),
    )
    this.ground.rotation.x = -Math.PI / 2
    this.ground.renderOrder = 1

    this.group.add(this.pedestal, this.ground)
    scene.add(this.group)
  }

  /** Places the pedestal and fades it with `amount` (0–1). */
  update(anchor: SceneAnchor, viewport: Viewport, amount: number): void {
    const visible = this.provisional && amount > 0.001
    this.group.visible = visible
    if (!visible) return

    const unit = worldPerPixel(viewport.height, 0)
    pixelToWorld(anchor.x, anchor.y, viewport, 0, this.point)
    const radius = (anchor.pedestalWidth / 2) * unit
    const height = anchor.pedestalWidth * THICKNESS * unit

    this.pedestal.scale.set(radius, height, radius)
    this.pedestal.position.set(this.point.x, this.point.y - height / 2, this.point.z)
    for (const material of this.pedestal.material) material.opacity = amount

    this.ground.scale.set(radius * 3, radius * 1.4, 1)
    this.ground.position.set(
      this.point.x,
      this.point.y - height + 0.002,
      this.point.z + radius * 0.1,
    )
    this.ground.material.opacity = 0.55 * amount
  }

  setProvisional(provisional: boolean): void {
    this.provisional = provisional
  }

  dispose(): void {
    this.group.removeFromParent()
    this.pedestal.geometry.dispose()
    for (const material of new Set(this.pedestal.material)) material.dispose()
    this.ground.geometry.dispose()
    this.ground.material.dispose()
    for (const texture of this.textures) texture.dispose()
  }

  private texture(canvas: HTMLCanvasElement): CanvasTexture {
    const texture = new CanvasTexture(canvas)
    texture.colorSpace = SRGBColorSpace
    texture.anisotropy = 4
    this.textures.push(texture)
    return texture
  }
}

// --- Procedural textures of the provisional set (no image files) ---

function canvas(width: number, height: number) {
  const element = document.createElement('canvas')
  element.width = width
  element.height = height
  const context = element.getContext('2d')
  if (!context) throw new Error('2D canvas unavailable')
  return { element, context }
}

/** Deterministic pseudo-random numbers, so the wood looks the same every time. */
function random(seed: number) {
  let value = seed
  return () => {
    value = (value * 16807) % 2147483647
    return value / 2147483647
  }
}

/** Side of the pedestal: long, slightly wavy grain. */
function woodSide(base: string): HTMLCanvasElement {
  const { element, context } = canvas(1024, 256)
  const color = new Color(base)
  context.fillStyle = color.getStyle()
  context.fillRect(0, 0, 1024, 256)
  const next = random(7)
  for (let line = 0; line < 90; line++) {
    const y = next() * 256
    const amplitude = 2 + next() * 6
    const shade = next() < 0.5 ? 0.82 : 1.12
    context.strokeStyle = color.clone().multiplyScalar(shade).getStyle()
    context.globalAlpha = 0.18 + next() * 0.3
    context.lineWidth = 0.6 + next() * 2.2
    context.beginPath()
    for (let x = 0; x <= 1024; x += 16) {
      const wave = Math.sin(x / (60 + line) + line) * amplitude
      if (x === 0) context.moveTo(x, y + wave)
      else context.lineTo(x, y + wave)
    }
    context.stroke()
  }
  context.globalAlpha = 1
  return element
}

/** Top of the pedestal: growth rings around an off-centre heart, end-grain style. */
function woodTop(base: string): HTMLCanvasElement {
  const { element, context } = canvas(1024, 1024)
  const color = new Color(base).multiplyScalar(1.08)
  context.fillStyle = color.getStyle()
  context.fillRect(0, 0, 1024, 1024)
  const next = random(11)
  for (let ring = 0; ring < 70; ring++) {
    const radius = 8 + ring * 9 + next() * 5
    context.strokeStyle = color
      .clone()
      .multiplyScalar(0.78 + next() * 0.12)
      .getStyle()
    context.globalAlpha = 0.25 + next() * 0.35
    context.lineWidth = 0.8 + next() * 2.4
    context.beginPath()
    for (let angle = 0; angle <= Math.PI * 2 + 0.01; angle += 0.05) {
      const wobble = 1 + Math.sin(angle * 3 + ring) * 0.025 + Math.sin(angle * 7) * 0.012
      const x = 470 + Math.cos(angle) * radius * wobble
      const y = 540 + Math.sin(angle) * radius * wobble
      if (angle === 0) context.moveTo(x, y)
      else context.lineTo(x, y)
    }
    context.stroke()
  }
  context.globalAlpha = 1
  return element
}

/** Soft round shadow: opaque in the middle, fading to nothing at the edge. */
function radialShadow(): HTMLCanvasElement {
  const { element, context } = canvas(256, 256)
  const gradient = context.createRadialGradient(128, 128, 0, 128, 128, 128)
  gradient.addColorStop(0, 'rgba(255,255,255,1)')
  gradient.addColorStop(0.45, 'rgba(255,255,255,0.75)')
  gradient.addColorStop(0.75, 'rgba(255,255,255,0.25)')
  gradient.addColorStop(1, 'rgba(255,255,255,0)')
  context.fillStyle = gradient
  context.fillRect(0, 0, 256, 256)
  return element
}
