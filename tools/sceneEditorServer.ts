import { randomUUID } from 'node:crypto'
import { access, open, readdir, rename, writeFile } from 'node:fs/promises'
import type { IncomingMessage, ServerResponse } from 'node:http'
import path from 'node:path'
import type { Plugin } from 'vite'
import {
  assetFolder,
  compositionFile,
  isAssetPath,
  isBackgroundPath,
  isCollectionSlug,
  serializeComposition,
  validateComposition,
  type SceneComposition,
} from '../src/experience/compositionSchema.ts'

/**
 * DEVELOPMENT TOOL — the Scene Editor's access to the disk (`npm run dev` only:
 * `apply: 'serve'`, so a production build never contains it).
 *
 * Three routes, and nothing else:
 * - `GET  /__scene-editor/assets?collection=<id>`: the WebP cut-outs in
 *   public/images/scenes/<id>/parallax/ with their size (the asset library);
 * - `POST /__scene-editor/save`: a composition, validated with the same schema
 *   as the editor, written to src/data/scenes/<collection>/<zone>.json;
 * - `POST /__scene-editor/backgrounds/scan?collection=<id>`: runs the image
 *   pipeline (tools/optimize-images.mjs) for that collection's zone
 *   backgrounds: it only reads public/images/scenes/<id>/ingredients*.* and
 *   only writes their variants (…/<id>/generated/) and src/data/sceneImages.json.
 *
 * The browser never sends a path: the file name is built from the validated
 * collection and zone (`compositionFile`), and must resolve inside
 * src/data/scenes and already exist (the editor never creates files). Every
 * image it references must exist in the collection's own folder. Requests from other origins, without the editor's header, too
 * large or not JSON are refused.
 */
const ROUTE = '/__scene-editor'
const MAX_BODY = 1024 * 1024

export function sceneEditorServer(): Plugin {
  let root = process.cwd()
  /** Files this plugin just wrote: the editor already shows them, no reload. */
  const written = new Map<string, number>()

  const scenesDir = () => path.join(root, 'src', 'data', 'scenes')
  const publicDir = () => path.join(root, 'public')

  async function handle(req: IncomingMessage, res: ServerResponse): Promise<true> {
    const url = new URL(req.url ?? '/', 'http://localhost')
    if (req.method === 'GET' && url.pathname === '/assets') {
      const collection = url.searchParams.get('collection')
      if (!isCollectionSlug(collection)) return send(res, 400, { error: 'Colección no válida.' })
      return send(res, 200, { assets: await listAssets(collection) })
    }
    if (req.method === 'POST' && url.pathname === '/backgrounds/scan') {
      if (!sameOrigin(req)) return send(res, 403, { error: 'Origen no permitido.' })
      const collection = url.searchParams.get('collection')
      if (!isCollectionSlug(collection)) return send(res, 400, { error: 'Colección no válida.' })
      const { optimizeScenes } = await import('./optimize-images.mjs')
      const photos = await optimizeScenes({ collection, log: () => undefined })
      const own = Object.keys(photos).filter((src) => isBackgroundPath(src, collection))
      return send(res, 200, { photos: own.sort() })
    }
    if (req.method === 'POST' && url.pathname === '/save') {
      if (!sameOrigin(req)) return send(res, 403, { error: 'Origen no permitido.' })
      if (!req.headers['content-type']?.startsWith('application/json')) {
        return send(res, 415, { error: 'Se esperaba JSON.' })
      }
      let body: unknown
      try {
        body = JSON.parse(await readBody(req))
      } catch (error) {
        return send(res, 400, { error: error instanceof Error ? error.message : 'JSON no válido.' })
      }
      const result = validateComposition(body)
      if (!result.ok)
        return send(res, 422, { error: 'Composición no válida.', details: result.errors })
      const missing = await missingAssets(result.value)
      if (missing.length) return send(res, 422, { error: 'Faltan imágenes.', details: missing })
      const file = await targetFile(result.value)
      if (!file) return send(res, 403, { error: 'Destino no permitido.' })
      await writeAtomically(file, serializeComposition(result.value))
      written.set(path.normalize(file), Date.now())
      return send(res, 200, { file: path.relative(root, file).replaceAll('\\', '/') })
    }
    return send(res, 404, { error: 'Ruta desconocida.' })
  }

  /** The only file a composition may go to, inside src/data/scenes. */
  async function targetFile(composition: SceneComposition): Promise<string | null> {
    const relative = compositionFile(composition.collection, composition.zone)
    if (!relative) return null
    const base = scenesDir()
    const file = path.resolve(base, relative)
    if (!file.startsWith(base + path.sep)) return null
    // Only scenes that already exist in the project: the editor rewrites
    // them, it never creates files (a new scene starts as a JSON in the repo).
    return (await exists(file)) ? file : null
  }

  async function missingAssets(composition: SceneComposition): Promise<string[]> {
    const { desktop, tablet, mobile } = composition.breakpoints
    const sources = new Set(
      [...desktop, ...(tablet ?? []), ...(mobile ?? [])].map((item) => item.asset.src),
    )
    const missing: string[] = []
    const background = composition.background?.src
    if (
      background &&
      (!isBackgroundPath(background, composition.collection) ||
        !(await exists(path.join(publicDir(), background))))
    ) {
      missing.push(background)
    }
    for (const src of sources) {
      if (
        !isAssetPath(src, composition.collection) ||
        !(await exists(path.join(publicDir(), src)))
      ) {
        missing.push(src)
      }
    }
    return missing
  }

  async function listAssets(collection: string) {
    const folder = path.join(publicDir(), assetFolder(collection))
    if (!(await exists(folder))) return []
    const entries = await readdir(folder, { recursive: true, withFileTypes: true })
    const assets: { src: string; width: number; height: number }[] = []
    for (const entry of entries) {
      if (!entry.isFile() || !entry.name.toLowerCase().endsWith('.webp')) continue
      const absolute = path.join(entry.parentPath, entry.name)
      const src = `/${path.relative(publicDir(), absolute).replaceAll('\\', '/')}`
      if (!isAssetPath(src, collection)) continue
      const size = await webpSize(absolute)
      if (size) assets.push({ src, ...size })
    }
    return assets.sort((a, b) => a.src.localeCompare(b.src))
  }

  return {
    name: 'rituals-scene-editor',
    apply: 'serve',
    configResolved(config) {
      root = config.root
    },
    configureServer(server) {
      server.middlewares.use(ROUTE, (req, res) => {
        handle(req, res).catch((error: unknown) => {
          send(res, 500, { error: error instanceof Error ? error.message : 'Error interno.' })
        })
      })
    },
    handleHotUpdate(context) {
      const file = path.normalize(context.file)
      const time = written.get(file)
      if (time && Date.now() - time < 3000) {
        written.delete(file)
        return []
      }
      return undefined
    },
  }
}

function sameOrigin(req: IncomingMessage): boolean {
  if (req.headers['x-scene-editor'] !== '1') return false
  const origin = req.headers.origin
  if (!origin) return true
  try {
    return new URL(origin).host === req.headers.host
  } catch {
    return false
  }
}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let size = 0
    const chunks: Buffer[] = []
    req.on('data', (chunk: Buffer) => {
      size += chunk.length
      if (size > MAX_BODY) {
        reject(new Error('La composición es demasiado grande.'))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      resolve(Buffer.concat(chunks).toString('utf8'))
    })
    req.on('error', reject)
  })
}

/** Answers with JSON; returns true so handlers can `return send(…)`. */
function send(res: ServerResponse, status: number, data: unknown): true {
  if (res.headersSent) return true
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  res.end(JSON.stringify(data))
  return true
}

async function exists(file: string): Promise<boolean> {
  try {
    await access(file)
    return true
  } catch {
    return false
  }
}

async function writeAtomically(file: string, text: string) {
  const temporary = `${file}.${randomUUID()}.tmp`
  await writeFile(temporary, text, 'utf8')
  await rename(temporary, file)
}

/** Width and height from the WebP header (VP8, VP8L or VP8X), without decoding. */
async function webpSize(file: string): Promise<{ width: number; height: number } | null> {
  const handle = await open(file, 'r')
  try {
    const header = Buffer.alloc(30)
    await handle.read(header, 0, 30, 0)
    if (header.toString('ascii', 0, 4) !== 'RIFF' || header.toString('ascii', 8, 12) !== 'WEBP') {
      return null
    }
    const chunk = header.toString('ascii', 12, 16)
    if (chunk === 'VP8X') {
      return { width: header.readUIntLE(24, 3) + 1, height: header.readUIntLE(27, 3) + 1 }
    }
    if (chunk === 'VP8L') {
      const bits = header.readUInt32LE(21)
      return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 }
    }
    if (chunk === 'VP8 ') {
      return { width: header.readUInt16LE(26) & 0x3fff, height: header.readUInt16LE(28) & 0x3fff }
    }
    return null
  } finally {
    await handle.close()
  }
}
