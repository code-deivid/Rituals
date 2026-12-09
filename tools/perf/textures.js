/* eslint-disable @typescript-eslint/no-unused-expressions -- Playwright MCP runs this file as a bare function expression. */
// DIAGNOSTIC TOOL (not part of the app bundle): A/B of the GLB textures (Phase
// 4.4), original PNG vs KTX2, for Playwright MCP (`browser_run_code_unsafe`).
// Set BUILDS to two `vite preview` servers: a normal build and one made with
// `VITE_TEXTURES=ktx2`. Playwright MCP only reads files inside the project:
// copy this file into .playwright-mcp/ without the leading `;` to run it.
//
// Per profile (mobile emulation 390×844 DPR 3 at CPU 4×, desktop 1440×900 at
// CPU 1×) and alternated rounds:
// - load (navigation → 14 s): resources (GLB, KTX2Loader chunk, Basis
//   transcoder: bytes and time), User Timing (rituals:parse / prepare / ready
//   per collection), main-thread tasks and long tasks, worker threads' busy
//   time (KTX2 transcoding), frames (tools/perf/probe.js), JS heap, and the
//   textures on the GPU (tools/perf/gpuTextures.js: resident by format,
//   cumulative bytes uploaded);
// - interactions: 3 collection changes towards Amsterdam, entering Ayurveda,
//   ingredients → properties → closing, and back: frames, long tasks, CPU.
// Mobile emulation is not a phone: same desktop GPU (BC7 / BC1, no ASTC or
// ETC2), CPU slowed down 4×.
;async (page) => {
  const BUILDS = { ref: 'http://localhost:4181/', new: 'http://localhost:4182/' }
  const ROUNDS = 3
  const ROOT = 'C:/Users/david/Documents/GITHUB/Rituals/tools/perf/'
  const browser = page.context().browser()
  const PROFILES = {
    mobile: {
      options: {
        viewport: { width: 390, height: 844 },
        deviceScaleFactor: 3,
        isMobile: true,
        hasTouch: true,
      },
      cpu: 4,
    },
    desktop: { options: { viewport: { width: 1440, height: 900 } }, cpu: 1 },
  }
  const CATS = 'devtools.timeline,disabled-by-default-devtools.timeline,blink.user_timing'

  async function readTrace(cdp, url) {
    const done = new Promise((resolve) => cdp.once('Tracing.tracingComplete', resolve))
    await cdp.send('Tracing.end')
    const { stream } = await done
    let text = ''
    for (;;) {
      const r = await cdp.send('IO.read', { handle: stream, size: 1 << 20 })
      text += r.base64Encoded ? Buffer.from(r.data, 'base64').toString() : r.data
      if (r.eof) break
    }
    await cdp.send('IO.close', { handle: stream })
    const json = JSON.parse(text)
    const events = Array.isArray(json) ? json : json.traceEvents
    const threads = new Map()
    for (const e of events)
      if (e.ph === 'M' && e.name === 'thread_name') threads.set(e.pid + ':' + e.tid, e.args.name)
    const started = events.find((e) => e.name === 'TracingStartedInBrowser')
    // The page's renderer: the trace starts before navigating (about:blank),
    // so it is found by the requests it sent for the page's own files.
    const pids = new Set(
      (started?.args?.data?.frames ?? [])
        .filter((f) => (f.url || '').startsWith(url))
        .map((f) => f.processId),
    )
    for (const e of events) {
      const requested = e.args?.data?.url ?? e.args?.beginData?.url
      if (
        typeof requested === 'string' &&
        requested.startsWith(url) &&
        threads.get(e.pid + ':' + e.tid) === 'CrRendererMain'
      )
        pids.add(e.pid)
    }
    const out = { mainTasks: 0, longTasks: 0, longestTask: 0, workers: 0, style: 0, paint: 0 }
    const workerSpans = []
    for (const e of events) {
      if (!pids.has(e.pid) || e.ph !== 'X' || !e.dur) continue
      const thread = threads.get(e.pid + ':' + e.tid) || ''
      const ms = e.dur / 1000
      if (thread === 'CrRendererMain' && e.name === 'RunTask') {
        out.mainTasks += ms
        if (ms > 50) out.longTasks++
        out.longestTask = Math.max(out.longestTask, ms)
      }
      if (thread === 'CrRendererMain' && e.name === 'UpdateLayoutTree') out.style += ms
      if (thread === 'CrRendererMain' && (e.name === 'Paint' || e.name === 'PrePaint'))
        out.paint += ms
      if (/Worker/.test(thread)) workerSpans.push([e.tid, e.ts, e.ts + e.dur])
    }
    // Busy time of each worker thread (outermost events only), summed.
    workerSpans.sort((a, b) => a[0] - b[0] || a[1] - b[1])
    let tid = null
    let end = -Infinity
    for (const [t, start, stop] of workerSpans) {
      if (t !== tid) {
        tid = t
        end = -Infinity
      }
      if (start >= end) {
        out.workers += (stop - start) / 1000
        end = stop
      } else if (stop > end) {
        out.workers += (stop - end) / 1000
        end = stop
      }
    }
    for (const k of Object.keys(out)) out[k] = Math.round(out[k] * 10) / 10
    return out
  }

  async function open(url, profile) {
    const ctx = await browser.newContext(PROFILES[profile].options)
    await ctx.addInitScript({ path: ROOT + 'probe.js' })
    await ctx.addInitScript({ path: ROOT + 'gpuTextures.js' })
    const p = await ctx.newPage()
    const errors = []
    p.on('pageerror', (e) => errors.push(e.message))
    p.on('console', (m) => {
      if (m.type() === 'error' || m.type() === 'warning') errors.push(m.text().slice(0, 160))
    })
    const cdp = await ctx.newCDPSession(p)
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: PROFILES[profile].cpu })
    await cdp.send('Performance.enable')
    return { ctx, p, cdp, errors, url }
  }

  async function load(s) {
    await s.cdp.send('Tracing.start', { categories: CATS, transferMode: 'ReturnAsStream' })
    await s.p.goto(s.url)
    await s.p.getByRole('button', { name: /Descubrir ritual/ }).waitFor()
    await s.p.waitForTimeout(14000)
    const trace = await readTrace(s.cdp, s.url)
    const page = await s.p.evaluate(() => {
      const resources = performance
        .getEntriesByType('resource')
        .filter((r) => /\.glb|KTX2Loader|basis_transcoder/.test(r.name))
        .map((r) => ({
          name: r.name.replace(location.origin, ''),
          kb: Math.round(r.encodedBodySize / 1024),
          ms: Math.round(r.responseEnd - r.startTime),
          end: Math.round(r.responseEnd),
        }))
      const measures = Object.fromEntries(
        performance
          .getEntriesByType('measure')
          .filter((m) => m.name.startsWith('rituals:'))
          .map((m) => [
            m.name.slice(8),
            { ms: Math.round(m.duration), end: Math.round(m.startTime + m.duration) },
          ]),
      )
      return {
        resources,
        measures,
        frames: window.__perf.snapshot(),
        gpu: window.__gpuTextures.resident(),
        uploaded: window.__gpuTextures.uploaded(),
      }
    })
    const { metrics } = await s.cdp.send('Performance.getMetrics')
    const m = Object.fromEntries(metrics.map((x) => [x.name, x.value]))
    return {
      ...trace,
      resources: page.resources,
      measures: page.measures,
      p95: page.frames.p95Ms,
      over16: page.frames.over16,
      over33: page.frames.over33,
      gpuMB: Math.round((page.gpu.bytes / 1048576) * 10) / 10,
      gpuByFormat: Object.fromEntries(
        Object.entries(page.gpu.byFormat).map(([k, v]) => [k, Math.round((v / 1048576) * 10) / 10]),
      ),
      gpuTextures: page.gpu.count,
      uploadedMB: Math.round((page.uploaded.bytes / 1048576) * 10) / 10,
      heapMB: Math.round((m.JSHeapUsedSize / 1048576) * 10) / 10,
    }
  }

  async function step(s, action, waitMs) {
    await s.p.evaluate(() => window.__perf.reset())
    const before = (await s.cdp.send('Performance.getMetrics')).metrics.find(
      (x) => x.name === 'TaskDuration',
    ).value
    const t0 = Date.now()
    await action()
    await s.p.waitForTimeout(waitMs)
    const wall = Date.now() - t0
    const after = (await s.cdp.send('Performance.getMetrics')).metrics.find(
      (x) => x.name === 'TaskDuration',
    ).value
    const snap = await s.p.evaluate(() => window.__perf.snapshot())
    const taskMs = Math.round((after - before) * 1000)
    return {
      p95: snap.p95Ms,
      over16: snap.over16,
      over33: snap.over33,
      longTasks: snap.longTasks,
      longestTask: snap.longestTask,
      taskMs,
      cpu: Math.round((taskMs / wall) * 1000) / 10,
    }
  }

  const click = (s, name) => s.p.getByRole('button', { name }).first().click()

  async function journey(name, profile) {
    const s = await open(BUILDS[name], profile)
    const r = { load: await load(s) }
    r.toAmsterdam = await step(
      s,
      async () => {
        for (let i = 0; i < 3; i++) {
          await click(s, /Colección anterior/)
          await s.p.waitForTimeout(1600)
        }
      },
      1500,
    )
    r.backToAyurveda = await step(
      s,
      async () => {
        for (let i = 0; i < 3; i++) {
          await click(s, /Colección siguiente/)
          await s.p.waitForTimeout(1600)
        }
      },
      2000,
    )
    r.enter = await step(s, () => click(s, /Descubrir ritual/), 4000)
    r.ingToProp = await step(s, () => s.p.keyboard.press('ArrowDown'), 2600)
    r.propToClosing = await step(s, () => s.p.keyboard.press('End'), 2600)
    r.back = await step(s, () => click(s, /Colecciones/), 3500)
    r.errors = s.errors
    await s.ctx.close()
    return r
  }

  const results = []
  for (const profile of ['mobile', 'desktop']) {
    for (let round = 0; round < ROUNDS; round++) {
      for (const name of round % 2 ? ['new', 'ref'] : ['ref', 'new']) {
        results.push({ profile, round, name, ...(await journey(name, profile)) })
      }
    }
  }

  // Medians per profile and build of every number (nested keys flattened).
  const flat = (obj, prefix = '', out = {}) => {
    for (const [k, v] of Object.entries(obj)) {
      if (k === 'resources') {
        for (const r of v) {
          const key = r.name.replace(/^.*\//, '').replace(/-[A-Za-z0-9_]{8}\./, '.')
          out[`${prefix}res.${key}.kb`] = r.kb
          out[`${prefix}res.${key}.ms`] = r.ms
          out[`${prefix}res.${key}.end`] = r.end
        }
      } else if (typeof v === 'number') out[prefix + k] = v
      else if (v && typeof v === 'object' && !Array.isArray(v)) flat(v, `${prefix}${k}.`, out)
    }
    return out
  }
  const median = (xs) => {
    const a = [...xs].sort((x, y) => x - y)
    return a.length % 2 ? a[(a.length - 1) / 2] : (a[a.length / 2 - 1] + a[a.length / 2]) / 2
  }
  const summary = {}
  for (const profile of ['mobile', 'desktop']) {
    for (const name of ['ref', 'new']) {
      const runs = results
        .filter((r) => r.profile === profile && r.name === name)
        .map((r) => flat(r))
      const keys = [...new Set(runs.flatMap((r) => Object.keys(r)))].filter((k) => k !== 'round')
      summary[`${profile}.${name}`] = Object.fromEntries(
        keys.map((k) => [k, median(runs.map((r) => r[k]).filter((x) => x !== undefined))]),
      )
    }
  }
  return {
    summary,
    errors: results.flatMap((r) => r.errors.map((e) => `${r.profile}/${r.name}: ${e}`)),
    gpuFormats: results.map((r) => `${r.profile}/${r.name}: ${JSON.stringify(r.load.gpuByFormat)}`),
  }
}
