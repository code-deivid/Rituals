// DIAGNOSTIC TOOL (not part of the app bundle): Phase 4.6 WebGL measurements.
//
// Runs with Node and playwright-core (not installed in the project: point
// PLAYWRIGHT_CORE at a copy, e.g. the one in the npx cache of the Playwright
// MCP server), against a measurement build (VITE_RENDER_LAB=1, so `?dpr=`,
// `?aa=`, `?pbr=`, `?adaptive=` and window.__rituals3d exist) served by
// `vite preview`:
//
//   VITE_RENDER_LAB=1 npx vite build --outDir <dir>
//   npx vite preview --outDir <dir> --port 4190 --bypass-lock
//   PLAYWRIGHT_CORE=<path> node tools/perf/render46.mjs <out.json> [plan]
//
// One journey per run: home (all models loaded) → «Colección siguiente» ×4
// → «Descubrir ritual» → End / Home (zone transitions) → «Colecciones».
// Per phase:
// - rAF intervals of the page (every frame, WebGL or not): p50/p95/p99,
//   frames over 16.7 and 33.3 ms;
// - GPU time of each WebGL frame (EXT_disjoint_timer_query_webgl2 around the
//   frame's draw calls) and its draw calls;
// - the stage's own report (canvas size, triangles, programs, estimated memory).
// Backends:
// - 'gpu': this desktop's GPU (an RTX 3070 Ti): the real cost of a frame on a
//   desktop GPU, NOT a phone's;
// - 'swiftshader': WebGL rasterised on the CPU. Far slower than any phone GPU,
//   but its time grows with the pixels shaded, so it shows how resolution,
//   MSAA and materials weigh: a relative proxy, never an absolute one.
// Phones also run with the CPU slowed down 4× (main thread), as before.
// Nothing here is a measurement of an iPhone.
import { mkdirSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'

const require = createRequire(import.meta.url)
const pw = require(process.env.PLAYWRIGHT_CORE)
const OUT = process.argv[2] ?? 'render46.json'
const PLAN = process.argv[3] ?? 'dpr'
const BASE = process.env.BASE ?? 'http://localhost:4190/'
const SHOTS = process.env.SHOTS ?? null

const PROFILES = {
  '390x844@2': {
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  },
  '390x844@3': {
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
  },
  '430x932@2': {
    viewport: { width: 430, height: 932 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  },
  '430x932@3': {
    viewport: { width: 430, height: 932 },
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
  },
  'tablet-820x1180@2': {
    viewport: { width: 820, height: 1180 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  },
  'desktop-1920x1080': { viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 },
}
const PHONES = ['390x844@2', '390x844@3', '430x932@2', '430x932@3']

/** Which runs: [profile, backend, variant query]. */
function plan() {
  const runs = []
  const DPRS = ['dpr=actual', 'dpr=2', 'dpr=1.5', 'dpr=1.25', 'dpr=1']
  if (PLAN === 'smoke') {
    runs.push(['430x932@3', 'gpu', 'dpr=actual'])
  } else if (PLAN === 'dpr') {
    for (const backend of ['gpu', 'swiftshader']) {
      for (const profile of PHONES) for (const v of DPRS) runs.push([profile, backend, v])
      for (const profile of ['tablet-820x1180@2', 'desktop-1920x1080']) {
        for (const v of ['dpr=actual', 'dpr=1.5', 'dpr=1']) runs.push([profile, backend, v])
      }
    }
  } else if (PLAN === 'materials') {
    for (const backend of ['gpu', 'swiftshader']) {
      for (const profile of ['430x932@3', 'desktop-1920x1080']) {
        for (const v of [
          'dpr=actual',
          'dpr=actual&aa=0',
          'dpr=actual&pbr=lite',
          'dpr=1.5',
          'dpr=1.5&aa=0',
        ]) {
          runs.push([profile, backend, v])
        }
      }
    }
  } else if (PLAN === 'adaptive') {
    for (const [backend, cpu] of [
      ['swiftshader', 1],
      ['gpu', 6],
    ]) {
      for (const v of ['dpr=actual', 'dpr=actual&adaptive=1'])
        runs.push(['430x932@3', backend, v, cpu])
    }
  } else if (PLAN.startsWith('final')) {
    // final:<queryA>|<queryB>: A/B on every profile, both backends.
    const variants = PLAN.slice(6).split('|')
    for (const backend of ['gpu', 'swiftshader']) {
      for (const profile of Object.keys(PROFILES))
        for (const v of variants) runs.push([profile, backend, v])
    }
  }
  return runs
}

// Injected before the page: rAF intervals, GPU time and draw calls per frame.
const INIT = () => {
  const out = { frames: [], gpu: [], marks: [] }
  window.__perf = out
  let last = 0
  const loop = (t) => {
    if (last) out.frames.push([t, t - last])
    last = t
    requestAnimationFrame(loop)
  }
  requestAnimationFrame(loop)

  let gl = null
  let ext = null
  let inFrame = false
  let query = null
  let draws = 0
  const pending = []
  const getContext = HTMLCanvasElement.prototype.getContext
  HTMLCanvasElement.prototype.getContext = function (type, options) {
    const ctx = getContext.call(this, type, options)
    if (type === 'webgl2' && ctx && !gl && this.classList.contains('experience-stage__canvas')) {
      gl = ctx
      ext = gl.getExtension('EXT_disjoint_timer_query_webgl2')
    }
    return ctx
  }
  const begin = (ctx) => {
    if (ctx !== gl || !inFrame) return
    draws++
    if (query || !ext) return
    query = gl.createQuery()
    gl.beginQuery(ext.TIME_ELAPSED_EXT, query)
  }
  const proto = WebGL2RenderingContext.prototype
  for (const name of [
    'clear',
    'drawElements',
    'drawArrays',
    'drawElementsInstanced',
    'drawArraysInstanced',
  ]) {
    const original = proto[name]
    proto[name] = function (...args) {
      begin(this)
      return original.apply(this, args)
    }
  }
  const raf = window.requestAnimationFrame.bind(window)
  window.requestAnimationFrame = (callback) =>
    raf((t) => {
      inFrame = true
      draws = 0
      try {
        callback(t)
      } finally {
        inFrame = false
        if (query) {
          gl.endQuery(ext.TIME_ELAPSED_EXT)
          pending.push({ query, t, draws })
          query = null
        }
        // Results arrive a few frames later.
        for (let i = pending.length - 1; i >= 0; i--) {
          const p = pending[i]
          if (!gl.getQueryParameter(p.query, gl.QUERY_RESULT_AVAILABLE)) continue
          const disjoint = gl.getParameter(ext.GPU_DISJOINT_EXT)
          if (!disjoint)
            out.gpu.push([p.t, gl.getQueryParameter(p.query, gl.QUERY_RESULT) / 1e6, p.draws])
          gl.deleteQuery(p.query)
          pending.splice(i, 1)
        }
      }
    })
  // Long animation frames (Chromium): what made them long.
  try {
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) {
        out.marks.push({
          t: e.startTime,
          duration: e.duration,
          blocking: e.blockingDuration,
          render: e.renderStart ? e.startTime + e.duration - e.renderStart : 0,
          style: e.styleAndLayoutStart ? e.startTime + e.duration - e.styleAndLayoutStart : 0,
          scripts: e.scripts.map((s) => ({
            d: Math.round(s.duration),
            fn: s.sourceFunctionName,
            src: (s.sourceURL || '').split('/').pop(),
            inv: s.invoker,
            forced: Math.round(s.forcedStyleAndLayoutDuration),
          })),
        })
      }
    }).observe({ type: 'long-animation-frame', buffered: true })
  } catch {
    // Not supported.
  }
}

const pct = (sorted, p) =>
  sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))] : 0
const round = (n) => Math.round(n * 10) / 10

function summarise(perf, from, to) {
  const frames = perf.frames
    .filter(([t]) => t >= from && t <= to)
    .map(([, d]) => d)
    .sort((a, b) => a - b)
  const gpu = perf.gpu.filter(([t]) => t >= from && t <= to)
  const gms = gpu.map(([, ms]) => ms).sort((a, b) => a - b)
  const longFrames = perf.marks.filter((m) => m.t >= from - 50 && m.t <= to)
  return {
    frames: frames.length,
    p50: round(pct(frames, 0.5)),
    p95: round(pct(frames, 0.95)),
    p99: round(pct(frames, 0.99)),
    max: round(frames.at(-1) ?? 0),
    over16: frames.filter((d) => d > 17.2).length,
    over33: frames.filter((d) => d > 33.8).length,
    webglFrames: gpu.length,
    gpuMean: round(gms.reduce((a, b) => a + b, 0) / (gms.length || 1)),
    gpuP95: round(pct(gms, 0.95)),
    gpuMax: round(gms.at(-1) ?? 0),
    drawsMax: Math.max(0, ...gpu.map(([, , d]) => d)),
    longFrames: longFrames.map((m) => ({
      duration: Math.round(m.duration),
      style: Math.round(m.style),
      render: Math.round(m.render),
      scripts: m.scripts.filter((s) => s.d >= 5).slice(0, 6),
    })),
  }
}

async function launch(backend) {
  if (backend === 'swiftshader') {
    return pw.chromium.launch({
      headless: true,
      args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
    })
  }
  return pw.chromium.launch({ headless: true, args: ['--use-angle=d3d11', '--enable-gpu'] })
}

async function journey(browser, profile, variant, cpu, shotName) {
  const context = await browser.newContext(PROFILES[profile])
  await context.addInitScript(INIT)
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e)))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  const cdp = await context.newCDPSession(page)
  if (cpu > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu })
  const now = () => page.evaluate(() => performance.now())
  const result = { profile, variant, cpu, phases: {} }
  try {
    await page.goto(`${BASE}?${variant}`)
    await page.getByRole('button', { name: /Descubrir ritual/ }).waitFor({ timeout: 90000 })
    await page.waitForFunction(() => Boolean(window.__rituals3d), null, { timeout: 60000 })
    // Every model of the carousel downloaded and prepared (background loading).
    await page.waitForTimeout(cpu > 1 ? 14000 : 9000)
    result.report = await page.evaluate(() => {
      const r = window.__rituals3d.report()
      delete r.frames
      return r
    })
    if (SHOTS && shotName) {
      mkdirSync(SHOTS, { recursive: true })
      await page.screenshot({ path: path.join(SHOTS, `${shotName}-carousel.png`) })
    }
    const phase = async (name, action, ms) => {
      await page.evaluate(() => window.__rituals3d.reset())
      const from = await now()
      await action()
      await page.waitForTimeout(ms)
      const to = await now()
      const perf = await page.evaluate(() => window.__perf)
      result.phases[name] = summarise(perf, from, to)
      result.phases[name].stage = await page.evaluate(() => {
        const r = window.__rituals3d.report()
        return {
          pixelRatio: r.pixelRatio,
          adaptive: r.adaptive,
          renderMean: r.frames.renderMeanMs,
          renderP95: r.frames.renderP95Ms,
          calls: r.calls,
          triangles: r.triangles,
        }
      })
    }
    const next = () => page.getByRole('button', { name: /Colección siguiente/ }).click()
    await phase(
      'carousel',
      async () => {
        for (let i = 0; i < 4; i++) {
          await next()
          await page.waitForTimeout(1700)
        }
      },
      600,
    )
    await phase('enter', () => page.getByRole('button', { name: /Descubrir ritual/ }).click(), 3800)
    if (SHOTS && shotName)
      await page.screenshot({ path: path.join(SHOTS, `${shotName}-ingredients.png`) })
    await phase(
      'zones',
      async () => {
        await page.keyboard.press('End')
        await page.waitForTimeout(2800)
        await page.keyboard.press('Home')
      },
      2800,
    )
    await phase(
      'back',
      () =>
        page
          .getByRole('button', { name: /^Colecciones/ })
          .first()
          .click(),
      3500,
    )
    result.memory = (await page.evaluate(() => window.__rituals3d.report())).memoryMB
  } catch (error) {
    result.error = String(error).slice(0, 300)
  }
  result.errors = errors.slice(0, 5)
  await context.close()
  return result
}

const runs = plan()
const results = []
const browsers = {}
for (const [i, [profile, backend, variant, cpuOverride]] of runs.entries()) {
  browsers[backend] ??= await launch(backend)
  const cpu = cpuOverride ?? (PHONES.includes(profile) && backend === 'gpu' ? 4 : 1)
  const shotName = SHOTS ? `${backend}-${profile}-${variant.replace(/[=&]/g, '_')}` : null
  const r = await journey(browsers[backend], profile, variant, cpu, shotName)
  r.backend = backend
  results.push(r)
  writeFileSync(OUT, JSON.stringify(results, null, 1))
  const z = r.phases.zones
  console.log(
    `${i + 1}/${runs.length} ${backend} ${profile} ${variant} cpu${cpu}: ${r.error ?? `zones p95 ${z?.p95} gpu ${z?.gpuMean}/${z?.gpuP95} canvas ${r.report?.canvas.width}x${r.report?.canvas.height}`}`,
  )
}
for (const b of Object.values(browsers)) await b.close()
