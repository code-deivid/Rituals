/* eslint-disable @typescript-eslint/no-unused-expressions -- Playwright MCP runs this file as a bare function expression. */
// DIAGNOSTIC TOOL (not part of the app bundle): A/B of the interactions of the
// experience, for Playwright MCP (`browser_run_code_unsafe`). Set BUILDS to two
// `vite preview` servers (reference and candidate).
//
// Per profile (desktop 1440×900 at CPU 1×, mobile emulation 390×844 DPR 3 at
// CPU 4×) and alternated rounds, every scenario reports, on the page's own
// renderer only:
// - Chromium trace (main thread): style (UpdateLayoutTree), layout, prepaint,
//   paint, layerize and commit; compositor thread busy time;
// - frames (tools/perf/probe.js, rAF intervals): mean, p95, > 16.7 and
//   > 33.3 ms; long tasks;
// - CDP Performance metrics: main-thread task time (CPU), JS heap.
// Then, once per build on mobile: three full loops with GC (memory), the
// hidden tab (simulated with `document.hidden`), reduced motion and the
// number of composited layers (LayerTree).
;async (page) => {
  const BUILDS = { ref: 'http://localhost:4181/', new: 'http://localhost:4182/' }
  const ROUNDS = 3
  const PROBE = 'C:/Users/david/Documents/GITHUB/Rituals/tools/perf/probe.js'
  const browser = page.context().browser()
  const PROFILES = {
    desktop: { options: { viewport: { width: 1440, height: 900 } }, cpu: 1 },
    mobile: {
      options: {
        viewport: { width: 390, height: 844 },
        deviceScaleFactor: 3,
        isMobile: true,
        hasTouch: true,
      },
      cpu: 4,
    },
  }
  const CATS = 'devtools.timeline,disabled-by-default-devtools.timeline'
  const MAIN = ['UpdateLayoutTree', 'Layout', 'PrePaint', 'Paint', 'Layerize', 'Commit']

  async function open(url, profile, extra = {}) {
    const ctx = await browser.newContext({ ...PROFILES[profile].options, ...extra })
    await ctx.addInitScript({ path: PROBE })
    const p = await ctx.newPage()
    const errors = []
    p.on('pageerror', (e) => errors.push(e.message))
    p.on('console', (m) => {
      if (m.type() === 'error' || m.type() === 'warning') errors.push(m.text().slice(0, 160))
    })
    const cdp = await ctx.newCDPSession(p)
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: PROFILES[profile].cpu })
    await cdp.send('Performance.enable')
    await p.goto(url)
    await p.getByRole('button', { name: /Descubrir ritual/ }).waitFor()
    await p.waitForTimeout(8000)
    return { ctx, p, cdp, errors, url }
  }

  async function metrics(cdp) {
    const { metrics } = await cdp.send('Performance.getMetrics')
    return Object.fromEntries(metrics.map((m) => [m.name, m.value]))
  }

  async function traced(s, fn) {
    const done = new Promise((resolve) => s.cdp.once('Tracing.tracingComplete', resolve))
    await s.cdp.send('Tracing.start', { categories: CATS, transferMode: 'ReturnAsStream' })
    await fn()
    await s.cdp.send('Tracing.end')
    const { stream } = await done
    let text = ''
    for (;;) {
      const r = await s.cdp.send('IO.read', { handle: stream, size: 1 << 20 })
      text += r.base64Encoded ? Buffer.from(r.data, 'base64').toString() : r.data
      if (r.eof) break
    }
    await s.cdp.send('IO.close', { handle: stream })
    const json = JSON.parse(text)
    const events = Array.isArray(json) ? json : json.traceEvents
    const threads = new Map()
    for (const e of events)
      if (e.ph === 'M' && e.name === 'thread_name') threads.set(e.pid + ':' + e.tid, e.args.name)
    const started = events.find((e) => e.name === 'TracingStartedInBrowser')
    const pids = new Set(
      (started?.args?.data?.frames ?? [])
        .filter((f) => (f.url || '').startsWith(s.url))
        .map((f) => f.processId),
    )
    const out = Object.fromEntries(MAIN.map((k) => [k, 0]))
    out.compositor = 0
    out.frames = 0
    for (const e of events) {
      if (!pids.has(e.pid) || e.ph !== 'X' || !e.dur) continue
      const thread = threads.get(e.pid + ':' + e.tid)
      if (thread === 'CrRendererMain' && e.name in out) out[e.name] += e.dur / 1000
      if (thread === 'CrRendererMain' && e.name === 'Commit') out.frames++
      if (thread === 'Compositor' && e.name === 'ThreadControllerImpl::RunTask')
        out.compositor += e.dur / 1000
    }
    for (const k of Object.keys(out)) out[k] = Math.round(out[k] * 10) / 10
    return out
  }

  async function step(s, action, waitMs) {
    await s.p.evaluate(() => window.__perf.reset())
    const before = await metrics(s.cdp)
    const t0 = Date.now()
    const trace = await traced(s, async () => {
      await action()
      await s.p.waitForTimeout(waitMs)
    })
    const wall = Date.now() - t0
    const after = await metrics(s.cdp)
    const snap = await s.p.evaluate(() => window.__perf.snapshot())
    const taskMs = Math.round((after.TaskDuration - before.TaskDuration) * 1000)
    return {
      style: trace.UpdateLayoutTree,
      layout: trace.Layout,
      prePaint: trace.PrePaint,
      paint: trace.Paint,
      layerize: trace.Layerize,
      commit: trace.Commit,
      compositorThread: trace.compositor,
      commits: trace.frames,
      meanMs: snap.meanMs,
      p95Ms: snap.p95Ms,
      over16: snap.over16,
      over33: snap.over33,
      longTasks: snap.longTasks,
      longestTask: snap.longestTask,
      taskMs,
      cpu: Math.round((taskMs / wall) * 1000) / 10,
      heapMB: Math.round((after.JSHeapUsedSize / 1048576) * 10) / 10,
    }
  }

  const click = (s, name) => s.p.getByRole('button', { name }).first().click()
  const key = (s, k) => s.p.keyboard.press(k)

  async function journey(name, profile) {
    const s = await open(BUILDS[name], profile)
    const r = {}
    r.carouselIdle = await step(s, async () => {}, 3000)
    r.changes = await step(
      s,
      async () => {
        for (let i = 0; i < 3; i++) {
          await click(s, /Colección siguiente/)
          await s.p.waitForTimeout(450)
        }
      },
      2200,
    )
    for (let i = 0; i < 3; i++) {
      await click(s, /Colección anterior/)
      await s.p.waitForTimeout(1400)
    }
    await s.p.waitForTimeout(2500)
    r.enter = await step(s, () => click(s, /Descubrir ritual/), 4000)
    r.ingredientsIdle = await step(s, async () => {}, 3000)
    r.ingToProp = await step(s, () => key(s, 'ArrowDown'), 2600)
    r.petalsIdle = await step(s, async () => {}, 3000)
    if (profile === 'desktop') {
      r.pointer = await step(
        s,
        async () => {
          for (let i = 0; i <= 40; i++) {
            const t = i / 40
            await s.p.mouse.move(300 + 840 * t, 250 + 400 * Math.sin(t * Math.PI))
            await s.p.waitForTimeout(40)
          }
        },
        1500,
      )
    }
    // End/Home: straight to the next zone even where the zone scrolls inside
    // (on phones ArrowDown first reads the tall properties zone).
    r.propToClosing = await step(s, () => key(s, 'End'), 2600)
    r.closingToProp = await step(s, () => key(s, 'ArrowUp'), 2600)
    r.propToIng = await step(s, () => key(s, 'Home'), 2600)
    r.return = await step(s, () => click(s, /Colecciones/), 3500)
    r.errors = s.errors
    await s.ctx.close()
    return r
  }

  async function extras(name) {
    const s = await open(BUILDS[name], 'mobile')
    const out = { loops: [] }
    const gc = async () => {
      await s.cdp.send('HeapProfiler.enable')
      await s.cdp.send('HeapProfiler.collectGarbage')
      await s.p.waitForTimeout(300)
      const m = await metrics(s.cdp)
      const animations = await s.p.evaluate(() => document.getAnimations().length)
      return {
        heapMB: Math.round((m.JSHeapUsedSize / 1048576) * 100) / 100,
        nodes: m.Nodes,
        listeners: m.JSEventListeners,
        animations,
      }
    }
    out.loops.push(await gc())
    for (let loop = 0; loop < 3; loop++) {
      await click(s, /Descubrir ritual/)
      await s.p.waitForTimeout(3500)
      await key(s, 'ArrowDown')
      await s.p.waitForTimeout(2200)
      await key(s, 'ArrowDown')
      await s.p.waitForTimeout(2200)
      await click(s, /Colecciones/)
      await s.p.waitForTimeout(3200)
      await click(s, /Colección siguiente/)
      await s.p.waitForTimeout(1600)
      await click(s, /Colección anterior/)
      await s.p.waitForTimeout(2200)
      out.loops.push(await gc())
    }
    // Hidden tab, with the petals of the properties zone on screen.
    await click(s, /Descubrir ritual/)
    await s.p.waitForTimeout(3500)
    await key(s, 'ArrowDown')
    await s.p.waitForTimeout(2600)
    const running = () =>
      s.p.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').length)
    out.visibleRunning = await running()
    await s.p.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => true })
      Object.defineProperty(document, 'visibilityState', {
        configurable: true,
        get: () => 'hidden',
      })
      document.dispatchEvent(new Event('visibilitychange'))
    })
    out.hidden = await step(s, async () => {}, 3000)
    out.hiddenRunning = await running()
    await s.p.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => false })
      Object.defineProperty(document, 'visibilityState', {
        configurable: true,
        get: () => 'visible',
      })
      document.dispatchEvent(new Event('visibilitychange'))
    })
    await s.p.waitForTimeout(300)
    out.visibleAgainRunning = await running()
    out.errors = s.errors
    await s.ctx.close()

    // Reduced motion.
    const rm = await open(BUILDS[name], 'mobile', { reducedMotion: 'reduce' })
    out.reduced = {}
    out.reduced.enter = await step(rm, () => click(rm, /Descubrir ritual/), 3000)
    out.reduced.ingToProp = await step(rm, () => key(rm, 'ArrowDown'), 2000)
    out.reduced.idle = await step(rm, async () => {}, 2000)
    out.reduced.running = await rm.p.evaluate(
      () => document.getAnimations().filter((a) => a.playState === 'running').length,
    )
    out.reduced.propToClosing = await step(rm, () => key(rm, 'ArrowDown'), 2000)
    out.reduced.return = await step(rm, () => click(rm, /Colecciones/), 2500)
    out.reduced.errors = rm.errors
    await rm.ctx.close()

    // Composited layers (LayerTree on: kept out of the timed runs).
    const lt = await open(BUILDS[name], 'mobile')
    let layers = 0
    lt.cdp.on('LayerTree.layerTreeDidChange', (e) => {
      if (e.layers) layers = e.layers.filter((l) => l.drawsContent).length
    })
    await lt.cdp.send('LayerTree.enable')
    out.layers = {}
    const sample = async (label) => {
      await lt.p.mouse.move(10, 10)
      await lt.p.waitForTimeout(1200)
      out.layers[label] = layers
    }
    await sample('carousel')
    await click(lt, /Descubrir ritual/)
    await lt.p.waitForTimeout(4000)
    await sample('ingredients')
    await key(lt, 'ArrowDown')
    await lt.p.waitForTimeout(2600)
    await sample('properties')
    await key(lt, 'ArrowDown')
    await lt.p.waitForTimeout(2600)
    await sample('closing')
    await lt.ctx.close()
    return out
  }

  const results = { journeys: [], extras: {} }
  for (const profile of ['mobile', 'desktop']) {
    for (let round = 0; round < ROUNDS; round++) {
      for (const name of round % 2 ? ['new', 'ref'] : ['ref', 'new']) {
        results.journeys.push({ profile, round, name, ...(await journey(name, profile)) })
      }
    }
  }
  for (const name of ['ref', 'new']) results.extras[name] = await extras(name)
  return results
}
