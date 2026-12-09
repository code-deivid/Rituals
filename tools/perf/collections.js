/* eslint-disable @typescript-eslint/no-unused-expressions -- Playwright MCP runs this file as a bare function expression. */
// DIAGNOSTIC TOOL (not part of the app bundle): A/B of the collection changes
// of the carousel (Phase 4.3.1), for Playwright MCP (`browser_run_code_unsafe`).
// Set BUILDS to two `vite preview` servers: the reference build and one made
// with `VITE_COLLECTION_TRANSITION=fluida`.
//
// Per profile (mobile emulation 390×844 DPR 3 at CPU 4×, desktop 1440×900 at
// CPU 1×) and alternated rounds, every scenario reports, on the page's own
// renderer only (Chromium trace, main thread):
// - style (UpdateLayoutTree), layout, paint (PrePaint + Paint), composition
//   (Layerize + Commit) and the compositor thread's busy time;
// - JavaScript: FunctionCall / EvaluateScript / microtasks / timers / rAF
//   callbacks, outermost only (nested calls are not counted twice);
// - frames (tools/perf/probe.js, rAF intervals): mean, p95, > 16.7 and
//   > 33.3 ms; long tasks; main-thread task time (CDP) and CPU share.
// Mobile emulation is not a phone: same desktop GPU, CPU slowed down 4×.
;async (page) => {
  const BUILDS = { ref: 'http://localhost:4181/', new: 'http://localhost:4182/' }
  const ROUNDS = 3
  const PROBE = 'C:/Users/david/Documents/GITHUB/Rituals/tools/perf/probe.js'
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
  const CATS = 'devtools.timeline,disabled-by-default-devtools.timeline'
  const JS = new Set([
    'FunctionCall',
    'EvaluateScript',
    'RunMicrotasks',
    'TimerFire',
    'FireAnimationFrame',
    'EventDispatch',
    'V8.Execute',
  ])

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
    const variant = await p.evaluate(() =>
      document.querySelector('.collections')?.classList.contains('is-fluid')
        ? 'fluida'
        : 'original',
    )
    return { ctx, p, cdp, errors, url, variant }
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
    const out = { style: 0, layout: 0, paint: 0, composite: 0, js: 0, compositor: 0, recalcs: 0 }
    const js = []
    for (const e of events) {
      if (!pids.has(e.pid) || e.ph !== 'X' || !e.dur) continue
      const thread = threads.get(e.pid + ':' + e.tid)
      const ms = e.dur / 1000
      if (thread === 'CrRendererMain') {
        if (e.name === 'UpdateLayoutTree') {
          out.style += ms
          out.recalcs++
        } else if (e.name === 'Layout') out.layout += ms
        else if (e.name === 'PrePaint' || e.name === 'Paint') out.paint += ms
        else if (e.name === 'Layerize' || e.name === 'Commit') out.composite += ms
        else if (JS.has(e.name)) js.push([e.ts, e.ts + e.dur])
      }
      if (thread === 'Compositor' && e.name === 'ThreadControllerImpl::RunTask')
        out.compositor += ms
    }
    // Outermost JavaScript intervals only.
    js.sort((a, b) => a[0] - b[0])
    let end = -Infinity
    for (const [start, stop] of js) {
      if (start >= end) {
        out.js += (stop - start) / 1000
        end = stop
      } else if (stop > end) {
        out.js += (stop - end) / 1000
        end = stop
      }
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
      ...trace,
      meanMs: snap.meanMs,
      p95Ms: snap.p95Ms,
      over16: snap.over16,
      over33: snap.over33,
      longTasks: snap.longTasks,
      longestTask: snap.longestTask,
      taskMs,
      cpu: Math.round((taskMs / wall) * 1000) / 10,
    }
  }

  const click = (s, name) => s.p.getByRole('button', { name }).first().click()
  const clicks = async (s, name, times, gap) => {
    for (let i = 0; i < times; i++) {
      await click(s, name)
      if (gap) await s.p.waitForTimeout(gap)
    }
  }

  async function journey(name, profile, extra) {
    const s = await open(BUILDS[name], profile, extra)
    const r = { variant: s.variant }
    r.idle = await step(s, async () => {}, 2000)
    r.one = await step(s, () => click(s, /Colección siguiente/), 2500)
    r.three = await step(s, () => clicks(s, /Colección siguiente/, 3, 450), 2200)
    // Fast changes: taps 150 ms apart, then back the other way.
    r.rapid = await step(
      s,
      async () => {
        await clicks(s, /Colección siguiente/, 4, 150)
        await clicks(s, /Colección anterior/, 4, 150)
      },
      2500,
    )
    // Swipe on phones, arrows on desktop.
    r.keys = await step(
      s,
      async () => {
        for (let i = 0; i < 3; i++) {
          await s.p.keyboard.press('ArrowRight')
          await s.p.waitForTimeout(250)
        }
      },
      2500,
    )
    r.errors = s.errors
    await s.ctx.close()
    return r
  }

  const results = { journeys: [] }
  for (const profile of ['mobile', 'desktop']) {
    for (let round = 0; round < ROUNDS; round++) {
      for (const name of round % 2 ? ['new', 'ref'] : ['ref', 'new']) {
        results.journeys.push({ profile, round, name, ...(await journey(name, profile)) })
      }
    }
  }
  // Reduced motion, once per build on mobile.
  results.reduced = {}
  for (const name of ['ref', 'new']) {
    const r = await journey(name, 'mobile', { reducedMotion: 'reduce' })
    results.reduced[name] = { variant: r.variant, one: r.one, rapid: r.rapid, errors: r.errors }
  }
  return results
}
