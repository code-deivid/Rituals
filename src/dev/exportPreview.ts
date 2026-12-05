/**
 * DEVELOPMENT TOOL — drives tools/export-glb.html: exports the GLB, re-imports
 * it with GLTFLoader to check it reads back correctly, renders that re-imported
 * copy next to nothing else, and offers the file for download.
 */
import {
  ACESFilmicToneMapping,
  Box3,
  DirectionalLight,
  Mesh,
  PerspectiveCamera,
  PMREMGenerator,
  Scene,
  SRGBColorSpace,
  Vector3,
  WebGLRenderer,
  type Material,
} from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import type { RitualId } from '@/types/ritual'
import { exportProductGlb, type ExportReport } from './exportProductGlb'

export interface ReimportCheck {
  nodes: string[]
  materials: string[]
  extensionsUsed: string[]
  attributes: Record<string, string[]>
  height: number
}

declare global {
  interface Window {
    __glbExport?: { report: ExportReport; reimport: ReimportCheck } | { error: string }
  }
}

export async function exportAndPreview(): Promise<void> {
  const output = document.getElementById('report')
  const button = document.getElementById('download') as HTMLButtonElement | null
  const preview = document.getElementById('preview')
  try {
    const id = (new URLSearchParams(location.search).get('id') ?? 'ayurveda') as RitualId
    const { buffer, report } = await exportProductGlb(id)

    const gltf = await new GLTFLoader().parseAsync(buffer.slice(0), '')
    const json = gltf.parser.json as { extensionsUsed?: string[] }
    const reimport: ReimportCheck = {
      nodes: [],
      materials: [],
      extensionsUsed: json.extensionsUsed ?? [],
      attributes: {},
      height: new Box3().setFromObject(gltf.scene).getSize(new Vector3()).y,
    }
    gltf.scene.traverse((node) => {
      if (!(node instanceof Mesh)) return
      reimport.nodes.push(node.name)
      reimport.materials.push((node.material as Material).name)
      reimport.attributes[node.name] = Object.keys(node.geometry.attributes)
    })

    const renderer = new WebGLRenderer({ antialias: true })
    renderer.setSize(720, 720)
    renderer.outputColorSpace = SRGBColorSpace
    renderer.toneMapping = ACESFilmicToneMapping
    const scene = new Scene()
    const pmrem = new PMREMGenerator(renderer)
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
    scene.environmentIntensity = 0.5
    const key = new DirectionalLight(0xfff4e6, 1.2)
    key.position.set(-3.5, 4.5, 6)
    scene.add(key, gltf.scene)
    const camera = new PerspectiveCamera(18, 1, 0.1, 50)
    camera.position.set(0, 0.35, 4.2)
    camera.lookAt(0, 0, 0)
    renderer.render(scene, camera)
    preview?.append(renderer.domElement)

    window.__glbExport = { report, reimport }
    if (output) output.textContent = JSON.stringify(window.__glbExport, null, 2)
    if (button) {
      button.disabled = false
      button.addEventListener('click', () => {
        const link = document.createElement('a')
        link.href = URL.createObjectURL(new Blob([buffer], { type: 'model/gltf-binary' }))
        link.download = `${id}.glb`
        link.click()
      })
    }
  } catch (error) {
    window.__glbExport = { error: String(error) }
    if (output) output.textContent = String(error)
  }
}
