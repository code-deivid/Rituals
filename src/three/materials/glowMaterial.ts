import {
  Color,
  CustomBlending,
  Mesh,
  OneFactor,
  PlaneGeometry,
  ShaderMaterial,
  ZeroFactor,
} from 'three'

const vertexShader = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

/*
 * Soft elliptical pool of light. It is blended additively on the colour channels
 * and leaves alpha untouched, so on the transparent canvas it lights whatever the
 * page shows behind it instead of painting an opaque rectangle.
 */
const fragmentShader = /* glsl */ `
  uniform vec3 uColor;
  uniform float uIntensity;
  varying vec2 vUv;
  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float d = length(p);
    float falloff = 1.0 - smoothstep(0.0, 1.0, d);
    falloff *= falloff;
    // Hotter, narrower core.
    float core = exp(-d * d * 9.0) * 0.6;
    vec3 color = uColor * (falloff + core) * uIntensity;
    gl_FragColor = vec4(color, 0.0);
    #include <colorspace_fragment>
  }
`

const sharedPlane = new PlaneGeometry(1, 1)

export interface GlowPool {
  readonly mesh: Mesh<PlaneGeometry, ShaderMaterial>
  setColor(color: Color): void
  setIntensity(value: number): void
  dispose(): void
}

export function createGlowPool(): GlowPool {
  const material = new ShaderMaterial({
    vertexShader,
    fragmentShader,
    uniforms: {
      uColor: { value: new Color('#ffffff') },
      uIntensity: { value: 0 },
    },
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    blending: CustomBlending,
    blendSrc: OneFactor,
    blendDst: OneFactor,
    blendSrcAlpha: ZeroFactor,
    blendDstAlpha: OneFactor,
  })
  const mesh = new Mesh(sharedPlane, material)
  mesh.renderOrder = -1
  mesh.frustumCulled = false

  return {
    mesh,
    setColor(color) {
      ;(material.uniforms.uColor?.value as Color).copy(color)
    },
    setIntensity(value) {
      const uniform = material.uniforms.uIntensity
      if (uniform) uniform.value = value
      mesh.visible = value > 0.002
    },
    dispose() {
      material.dispose()
      mesh.removeFromParent()
    },
  }
}
