/* eslint-disable @typescript-eslint/no-unused-expressions -- Playwright MCP runs this file as a bare function expression. */
// DIAGNOSTIC TOOL (not part of the app bundle): first appearance of the
// products with each texture strategy (Phase 4.4), cold and warm HTTP cache,
// for Playwright MCP (`browser_run_code_unsafe`). Set BUILDS to `vite preview`
// servers of the builds to compare (see PERFORMANCE-PHASE-4.4.md, «Variantes»).
// Playwright MCP only reads files inside the project: copy this file into
// .playwright-mcp/ without the leading `;` to run it.
//
// Per profile and alternated rounds, one browser context per build:
// - cold: first visit (empty cache). Ayurveda on stage (rituals:ready:ayurveda,
//   from navigation), its decoding (parse) and GPU preparation (prepare), KTX2
//   loader + transcoder ready (rituals:ktx2-init), bytes transferred, busy
//   time of the worker threads (KTX2 transcoding), main-thread long tasks;
//   then three collections back to Amsterdam: from the first click to
//   Amsterdam on stage, its parse and prepare;
// - warm: the same page reloaded in the same context (HTTP cache).
// Profiles: mobile emulation (390×844 DPR 3, CPU 4×, network 9 Mbit/s,
// 60 ms latency) and desktop (1440×900, no throttling). The GPU is always the
// desktop one (BC7): no ASTC / ETC2, nothing about a phone's GPU.
;async (page) => {
  const BUILDS = {
    original: 'http://localhost:4181/',
    ktx2: 'http://localhost:4182/',
    hybrid: 'http://localhost:4183/',
    dedup: 'http://localhost:4184/',
  }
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
      network: {
        offline: false,
        latency: 60,
        downloadThroughput: 9e6 / 8,
        uploadThroughput: 2e6 / 8,
      },
    },
    desktop: { options: { viewport: { width: 1440, height: 900 } }, cpu: 1, network: null },
  }
  const CATS = 'devtools.timeline,disabled-by-default-devtools.timeline'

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
    // The page's renderer: the one whose main thread requested the page's files.
    const pids = new Set()
    for (const e of events) {
      const requested = e.args?.data?.url
      if (
        typeof requested === 'string' &&
        requested.startsWith(url) &&
        threads.get(e.pid + ':' + e.tid) === 'CrRendererMain'
      )
        pids.add(e.pid)
    }
    const out = { longTasks: 0, longestTask: 0, mainTasks: 0, workers: 0 }
    const spans = []
    for (const e of events) {
      if (!pids.has(e.pid) || e.ph !== 'X' || !e.dur) continue
      const thread = threads.get(e.pid + ':' + e.tid) || ''
      const ms = e.dur / 1000
      if (thread === 'CrRendererMain' && e.name === 'RunTask') {
        out.mainTasks += ms
        if (ms > 50) out.longTasks++
        out.longestTask = Math.max(out.longestTask, ms)
      }
      if (/Worker/.test(thread)) spans.push([e.tid, e.ts, e.ts + e.dur])
    }
    // Busy time of the worker threads (nested events counted once).
    spans.sort((a, b) => a[0] - b[0] || a[1] - b[1])
    let tid = null
    let end = -Infinity
    for (const [t, start, stop] of spans) {
      if (t !== tid) [tid, end] = [t, -Infinity]
      if (stop > end) {
        out.workers += (stop - Math.max(start, end)) / 1000
        end = stop
      }
    }
    for (const k of Object.keys(out)) out[k] = Math.round(out[k])
    return out
  }

  const measure = (p, name) =>
    p.evaluate((n) => {
      const m = performance.getEntriesByName('rituals:' + n).at(-1)
      return m ? { ms: Math.round(m.duration), end: Math.round(m.startTime + m.duration) } : null
    }, name)

  async function waitFor(p, name, timeout = 30000) {
    await p.waitForFunction((n) => performance.getEntriesByName('rituals:' + n).length > 0, name, {
      timeout,
    })
    return measure(p, name)
  }

  async function visit(p, cdp, url, reload) {
    await cdp.send('Tracing.start', { categories: CATS, transferMode: 'ReturnAsStream' })
    if (reload) await p.reload()
    else await p.goto(url)
    const ayurveda = await waitFor(p, 'ready:ayurveda')
    await p.waitForTimeout(1500)
    const trace = await readTrace(cdp, url)
    const page = await p.evaluate(() => {
      const res = performance
        .getEntriesByType('resource')
        .filter((r) => /\.glb|KTX2Loader|basis_transcoder/.test(r.name))
      const sum = (f) => Math.round(res.filter(f).reduce((a, r) => a + r.transferSize, 0) / 1024)
      return {
        transferredKB: sum(() => true),
        transcoderKB: sum((r) => /KTX2Loader|basis_transcoder/.test(r.name)),
        ayurvedaGlbMs: Math.round(res.find((r) => /ayurveda/.test(r.name))?.responseEnd ?? 0),
      }
    })
    const r = {
      ayurvedaReady: ayurveda.end,
      ayurvedaGlbEnd: page.ayurvedaGlbMs,
      ayurvedaParse: (await measure(p, 'parse:ayurveda'))?.ms,
      ayurvedaPrepare: (await measure(p, 'prepare:ayurveda'))?.ms,
      ktx2Init: (await measure(p, 'ktx2-init'))?.end ?? null,
      transferredKB: page.transferredKB,
      transcoderKB: page.transcoderKB,
      ...trace,
    }
    // Back to Amsterdam, three collections away.
    const t0 = await p.evaluate(() => performance.now())
    for (let i = 0; i < 3; i++) {
      await p.getByRole('button', { name: /Colección anterior/ }).click()
      await p.waitForTimeout(1600)
    }
    const amsterdam = await waitFor(p, 'ready:amsterdam')
    r.amsterdamReadyAfterClick = Math.max(0, Math.round(amsterdam.end - t0))
    // Desktop loads every collection at start: Amsterdam is usually ready before the clicks.
    r.amsterdamReadyAt = amsterdam.end
    r.amsterdamParse = (await measure(p, 'parse:amsterdam'))?.ms
    r.amsterdamPrepare = (await measure(p, 'prepare:amsterdam'))?.ms
    await p.waitForTimeout(1500)
    const gpu = await p.evaluate(() => window.__gpuTextures.resident())
    r.gpuMB = Math.round((gpu.bytes / 1048576) * 10) / 10
    return r
  }

  async function journey(name, profile) {
    const ctx = await browser.newContext(PROFILES[profile].options)
    await ctx.addInitScript({ path: ROOT + 'gpuTextures.js' })
    const p = await ctx.newPage()
    const errors = []
    p.on('pageerror', (e) => errors.push(e.message))
    p.on('console', (m) => {
      if (m.type() === 'error' || m.type() === 'warning') errors.push(m.text().slice(0, 160))
    })
    const cdp = await ctx.newCDPSession(p)
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: PROFILES[profile].cpu })
    if (PROFILES[profile].network) {
      await cdp.send('Network.enable')
      await cdp.send('Network.emulateNetworkConditions', PROFILES[profile].network)
    }
    const cold = await visit(p, cdp, BUILDS[name], false)
    const warm = await visit(p, cdp, BUILDS[name], true)
    await ctx.close()
    return { cold, warm, errors }
  }

  const names = Object.keys(BUILDS)
  const results = []
  for (const profile of Object.keys(PROFILES)) {
    for (let round = 0; round < ROUNDS; round++) {
      // Rotate the order each round.
      const order = names.map((_, i) => names[(i + round) % names.length])
      for (const name of order) results.push({ profile, name, ...(await journey(name, profile)) })
    }
  }

  const median = (xs) => {
    const a = xs.filter((x) => typeof x === 'number').sort((x, y) => x - y)
    if (!a.length) return null
    return a.length % 2 ? a[(a.length - 1) / 2] : (a[a.length / 2 - 1] + a[a.length / 2]) / 2
  }
  const summary = {}
  for (const profile of Object.keys(PROFILES))
    for (const name of names)
      for (const cache of ['cold', 'warm']) {
        const runs = results
          .filter((r) => r.profile === profile && r.name === name)
          .map((r) => r[cache])
        summary[`${profile}.${name}.${cache}`] = Object.fromEntries(
          Object.keys(runs[0]).map((k) => [k, median(runs.map((r) => r[k]))]),
        )
      }
  return {
    summary,
    errors: results.flatMap((r) => r.errors.map((e) => `${r.profile}/${r.name}: ${e}`)),
  }
}
