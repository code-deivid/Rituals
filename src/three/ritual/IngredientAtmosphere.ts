import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  Points,
  ShaderMaterial,
} from 'three'
import { createSeededRandom } from '@/utils/math'

export interface AtmosphereOptions {
  colors: readonly string[]
  /** 0–1. */
  density: number
  /** Relative particle size (1 = default). */
  size: number
  /** Vertical drift; negative falls. */
  drift: number
  seed: number
}

const MAX_PARTICLES = 46
/** Depth range of the field, in world units around the product plane. */
const DEPTH_NEAR = 2.6
const DEPTH_FAR = -3.2

const vertexShader = /* glsl */ `
  attribute float aSize;
  attribute float aPhase;
  attribute vec3 aColor;
  uniform float uTime;
  uniform float uDrift;
  uniform float uHeight;
  uniform float uWidth;
  uniform float uSizeScale;
  varying vec3 vColor;
  varying float vFade;

  void main() {
    vec3 p = position;
    // Slow drift, wrapped vertically so the field never empties.
    float travel = uTime * uDrift * (0.6 + 0.4 * fract(aPhase * 7.13));
    p.y = mod(p.y + travel + uHeight * 0.5, uHeight) - uHeight * 0.5;
    p.x += sin(uTime * 0.21 + aPhase * 6.2831) * 0.12 * uWidth / 6.0;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    // Particles near the camera are larger and softer: a lens out of focus.
    float nearness = clamp((p.z + 3.2) / 5.8, 0.0, 1.0);
    gl_PointSize = aSize * uSizeScale * (0.6 + nearness * 1.6) / -mv.z;
    // Fade at the top and bottom of the wrap so particles never pop.
    float edge = abs(p.y) / (uHeight * 0.5);
    vFade = (1.0 - smoothstep(0.75, 1.0, edge)) * mix(0.9, 0.22, nearness);
    vColor = aColor;
  }
`

const fragmentShader = /* glsl */ `
  uniform float uOpacity;
  varying vec3 vColor;
  varying float vFade;

  void main() {
    vec2 c = gl_PointCoord * 2.0 - 1.0;
    float r = length(c);
    if (r > 1.0) discard;
    // Soft out-of-focus light: a gaussian falloff, no hard edge.
    float alpha = exp(-r * r * 4.2) * (1.0 - smoothstep(0.85, 1.0, r)) * vFade * uOpacity;
    gl_FragColor = vec4(vColor * alpha, alpha);
  }
`

/**
 * PROVISIONAL ingredient visual: a field of out-of-focus light in the
 * ingredient's colours, drifting slowly around the product. It stands in for
 * the final ingredient assets (see ASSETS.md) and is labelled as provisional in
 * the interface. Additive and depth-tested, so the product always reads in front.
 */
export class IngredientAtmosphere {
  readonly points: Points
  private readonly material: ShaderMaterial
  private readonly uniforms = {
    uTime: { value: 0 },
    uDrift: { value: 0 },
    uHeight: { value: 1 },
    uWidth: { value: 1 },
    uSizeScale: { value: 1 },
    uOpacity: { value: 0 },
  }
  private readonly geometry: BufferGeometry

  constructor(options: AtmosphereOptions) {
    const random = createSeededRandom(options.seed)
    const count = Math.round(MAX_PARTICLES * Math.min(1, Math.max(0.1, options.density)))
    const positions = new Float32Array(count * 3)
    const sizes = new Float32Array(count)
    const phases = new Float32Array(count)
    const colors = new Float32Array(count * 3)
    const palette = options.colors.map((value) => new Color(value))
    const fallback = new Color('#ffffff')

    for (let i = 0; i < count; i++) {
      // Unit box; scaled to the viewport in `layout`.
      positions[i * 3] = random() - 0.5
      positions[i * 3 + 1] = random() - 0.5
      positions[i * 3 + 2] = DEPTH_FAR + random() * (DEPTH_NEAR - DEPTH_FAR)
      // Mostly small, a few large: the distribution of real bokeh.
      sizes[i] = (10 + Math.pow(random(), 2.4) * 64) * options.size
      phases[i] = random()
      const color = palette[Math.floor(random() * palette.length)] ?? fallback
      colors[i * 3] = color.r
      colors[i * 3 + 1] = color.g
      colors[i * 3 + 2] = color.b
    }

    this.uniforms.uDrift.value = options.drift
    this.geometry = new BufferGeometry()
    this.geometry.setAttribute('position', new BufferAttribute(positions, 3))
    this.geometry.setAttribute('aSize', new BufferAttribute(sizes, 1))
    this.geometry.setAttribute('aPhase', new BufferAttribute(phases, 1))
    this.geometry.setAttribute('aColor', new BufferAttribute(colors, 3))

    this.material = new ShaderMaterial({
      vertexShader,
      fragmentShader,
      uniforms: this.uniforms,
      transparent: true,
      depthWrite: false,
      // The product hides the lights behind it; those in front stay faint.
      depthTest: true,
      blending: AdditiveBlending,
    })
    // Positions are a unit box scaled by the object, so bounds are not meaningful.
    this.points = new Points(this.geometry, this.material)
    this.points.frustumCulled = false
    this.points.renderOrder = 5
    this.points.visible = false
  }

  /** Spreads the field over the visible area at the product plane. */
  layout(
    worldWidth: number,
    worldHeight: number,
    pixelRatio: number,
    viewportHeight: number,
  ): void {
    const width = worldWidth * 1.25
    const height = worldHeight * 1.3
    this.points.scale.set(width, 1, 1)
    this.uniforms.uWidth.value = width
    this.uniforms.uHeight.value = height
    // Height is applied in the shader (wrapping), so the y positions span it here.
    const position = this.geometry.getAttribute('position') as BufferAttribute
    if (this.geometry.userData.height !== height) {
      const previous = (this.geometry.userData.height as number | undefined) ?? 1
      for (let i = 0; i < position.count; i++)
        position.setY(i, (position.getY(i) / previous) * height)
      position.needsUpdate = true
      this.geometry.userData.height = height
    }
    // Sizes are authored for a 900 px tall viewport.
    this.uniforms.uSizeScale.value = 10 * pixelRatio * (viewportHeight / 900)
  }

  update(time: number, opacity: number): void {
    this.uniforms.uTime.value = time
    this.uniforms.uOpacity.value = opacity
    this.points.visible = opacity > 0.002
  }

  dispose(): void {
    this.points.removeFromParent()
    this.geometry.dispose()
    this.material.dispose()
  }
}
