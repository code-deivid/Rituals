/* eslint-disable @typescript-eslint/no-unused-expressions -- Playwright MCP runs this file as a bare function expression. */
// DIAGNOSTIC TOOL (not part of the app bundle): image loading A/B (Phase 4.5),
// for Playwright MCP (`browser_run_code_unsafe`). Set BUILDS to `vite preview`
// servers of the builds to compare. Playwright MCP only reads files inside the
// project: copy this file into .playwright-mcp/ without the leading `;` to run
// it, and move the copy out afterwards (eslint).
//
// One journey per build, profile and cache state, builds interleaved:
//   home (Ayurveda) → «Colección siguiente» ×3 (Mehr, Karma, Jing)
//   → «Descubrir ritual» → properties → closing.
// Per step: image requests and bytes (transferred), duplicated URLs, whether
// the destination's photograph was decoded when the move started, rAF
// intervals over 50 ms (slow frames) in the 2.5 s after the input, and the
// decoded size of every <img> in the document (width × height × 4 bytes: an
// estimate of decoded image memory, not a measurement of the GPU process).
// Profiles: mobile emulation (390×844 DPR 3, CPU 4×) on a 9 Mbit/s 60 ms
// network and on a slow 1.6 Mbit/s 150 ms one, and desktop (1440×900). The
// GPU and the CPU are this desktop's: no physical phone is measured here.
;async (page) => {
  const BUILDS = { before: 'http://localhost:4181/', after: 'http://localhost:4182/' }
  const ROUNDS = 2
  const RUNS = [
    { profile: 'mobile', network: 'fast', cache: 'cold' },
    { profile: 'mobile', network: 'fast', cache: 'warm' },
    { profile: 'mobile', network: 'slow', cache: 'cold' },
    { profile: 'desktop', network: null, cache: 'cold' },
    { profile: 'desktop', network: null, cache: 'warm' },
  ]
  const NETWORKS = {
    fast: { offline: false, latency: 60, downloadThroughput: 9e6 / 8, uploadThroughput: 2e6 / 8 },
    slow: {
      offline: false,
      latency: 150,
      downloadThroughput: 1.6e6 / 8,
      uploadThroughput: 0.75e6 / 8,
    },
  }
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
  const browser = page.context().browser()

  // Injected before the page runs: rAF intervals, on demand.
  const INIT = () => {
    const state = { recording: false, last: 0, slow: [], frames: 0 }
    const loop = (t) => {
      if (state.recording && state.last) {
        const d = t - state.last
        state.frames++
        if (d > 50) state.slow.push(Math.round(d))
      }
      state.last = t
      requestAnimationFrame(loop)
    }
    requestAnimationFrame(loop)
    window.__frames = {
      start() {
        state.recording = true
        state.slow = []
        state.frames = 0
        state.last = 0
      },
      stop() {
        state.recording = false
        return { frames: state.frames, slow: state.slow }
      },
    }
  }

  async function open(build, run) {
    const profile = PROFILES[run.profile]
    const context = await browser.newContext(profile.options)
    await context.addInitScript(INIT)
    const p = await context.newPage()
    const cdp = await context.newCDPSession(p)
    await cdp.send('Network.enable')
    if (profile.cpu > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: profile.cpu })
    if (run.network) await cdp.send('Network.emulateNetworkConditions', NETWORKS[run.network])
    const log = []
    const byId = new Map()
    cdp.on('Network.requestWillBeSent', (e) =>
      byId.set(e.requestId, { url: e.request.url, type: e.type, t: e.timestamp }),
    )
    cdp.on('Network.responseReceived', (e) => {
      const r = byId.get(e.requestId)
      if (r) r.cached = e.response.fromDiskCache || e.response.fromMemoryCache || false
    })
    cdp.on('Network.loadingFinished', (e) => {
      const r = byId.get(e.requestId)
      if (r) log.push({ ...r, bytes: e.encodedDataLength })
    })
    cdp.on('Network.requestServedFromCache', (e) => {
      const r = byId.get(e.requestId)
      if (r) r.cached = true
    })
    return { context, p, cdp, log, url: BUILDS[build] }
  }

  const imgs = (list) => list.filter((r) => r.type === 'Image')
  const kb = (n) => Math.round(n / 1024)
  const path = (u) => new URL(u).pathname

  function summarise(list) {
    const images = imgs(list)
    const network = images.filter((r) => !r.cached)
    const seen = new Map()
    for (const r of images) seen.set(path(r.url), (seen.get(path(r.url)) ?? 0) + 1)
    return {
      requests: list.length,
      transferKB: kb(list.reduce((a, r) => a + r.bytes, 0)),
      imageRequests: images.length,
      imageNetwork: network.length,
      imageKB: kb(images.reduce((a, r) => a + r.bytes, 0)),
      duplicates: [...seen].filter(([, n]) => n > 1).map(([u, n]) => `${u}×${n}`),
      files: images.map((r) => `${path(r.url)} ${kb(r.bytes)}KB${r.cached ? ' (cache)' : ''}`),
    }
  }

  const decoded = (p) =>
    p.evaluate(() => {
      const list = [...document.images].filter((i) => i.complete && i.naturalWidth > 0)
      const bytes = list.reduce((a, i) => a + i.naturalWidth * i.naturalHeight * 4, 0)
      return { images: list.length, decodedMB: Math.round(bytes / 1048576) }
    })

  /** Runs `action`, records frames and requests for `ms` ms afterwards. */
  async function step(s, action, ms = 2500) {
    const from = s.log.length
    await s.p.evaluate(() => window.__frames.start())
    const t0 = Date.now()
    await action()
    await s.p.waitForTimeout(ms)
    const frames = await s.p.evaluate(() => window.__frames.stop())
    return { ...summarise(s.log.slice(from)), frames, ms: Date.now() - t0 }
  }

  const click = (s, name) => s.p.getByRole('button', { name }).first().click()

  /** State of the photographs of a ritual zone at this moment. */
  const zoneState = (p, zone) =>
    p.evaluate((z) => {
      const box = document.querySelector(`.ritual-backdrop[data-zone="${z}"]`)
      const photo = box?.querySelector('img.backdrop__photo')
      const decor = [...(box?.querySelectorAll('img.decor__image') ?? [])]
      const front = [
        ...document.querySelectorAll(
          `.ritual-backdrops--front .ritual-backdrop[data-zone="${z}"] img.decor__image`,
        ),
      ]
      const all = [...decor, ...front]
      return {
        photoMounted: Boolean(photo),
        photoReady: Boolean(photo?.classList.contains('is-loaded')),
        file: photo?.currentSrc ? new URL(photo.currentSrc).pathname : null,
        decor: all.length,
        decorReady: all.filter((i) => i.complete && i.naturalWidth > 0).length,
      }
    }, zone)

  async function waitZone(p, zone, ms) {
    const t0 = Date.now()
    for (;;) {
      const st = await zoneState(p, zone)
      if (st.photoReady && st.decorReady === st.decor) return Date.now() - t0
      if (Date.now() - t0 > ms) return null
      await p.waitForTimeout(50)
    }
  }

  async function journey(s, run) {
    const r = {}
    const t0 = Date.now()
    await s.p.goto(s.url)
    await s.p.getByRole('button', { name: /Descubrir ritual/ }).waitFor({ timeout: 60000 })
    // Product and photograph of the first collection on screen.
    await s.p.waitForFunction(
      () => {
        const img = document.querySelector('.carousel-backdrop img')
        return (
          img?.complete &&
          img.naturalWidth > 0 &&
          performance.getEntriesByType('measure').some((m) => m.name.startsWith('rituals:ready:'))
        )
      },
      null,
      { timeout: 60000 },
    )
    r.firstScene = Date.now() - t0
    await s.p.waitForTimeout(run.network === 'slow' ? 8000 : 4000)
    r.load = { ...summarise(s.log), decoded: await decoded(s.p) }

    r.collections = []
    for (let i = 0; i < 3; i++) {
      r.collections.push(await step(s, () => click(s, /Colección siguiente/), 2200))
    }
    await s.p.waitForTimeout(1500)
    const before = s.log.length
    r.enter = await step(s, () => click(s, /Descubrir ritual/), 300)
    r.enter.ingredientsReadyMs = await waitZone(s.p, 'ingredients', 20000)
    await s.p.waitForTimeout(3000)
    r.enter = { ...r.enter, ...summarise(s.log.slice(before)), decoded: await decoded(s.p) }
    r.enter.propertiesBeforeMove = await zoneState(s.p, 'properties')
    r.enter.closingBeforeMove = await zoneState(s.p, 'closing')
    r.properties = await step(
      s,
      async () => {
        // A tall zone scrolls inside first: press again until the move starts.
        for (let i = 0; i < 6; i++) {
          const pressed = Date.now()
          await s.p.keyboard.press('PageDown')
          const on = await s.p
            .waitForFunction(
              () => document.querySelector('.zone--properties')?.classList.contains('is-active'),
              null,
              { timeout: 2500, polling: 16 },
            )
            .then(() => true)
            .catch(() => false)
          if (on) {
            // Key press → zone active (half-way through the move), wait for pictures included.
            r.propertiesActiveMs = Date.now() - pressed
            break
          }
        }
      },
      2500,
    )
    r.properties.state = await zoneState(s.p, 'properties')
    r.properties.closingBeforeMove = await zoneState(s.p, 'closing')
    r.closing = await step(s, () => s.p.keyboard.press('End'), 2500)
    r.closing.state = await zoneState(s.p, 'closing')
    r.closing.decoded = await decoded(s.p)
    r.total = summarise(s.log)
    delete r.total.files
    return r
  }

  const out = []
  for (let round = 0; round < ROUNDS; round++) {
    for (const run of RUNS) {
      const order = round % 2 ? ['after', 'before'] : ['before', 'after']
      for (const build of order) {
        const s = await open(build, run)
        try {
          if (run.cache === 'warm') {
            // Fill the HTTP cache with the same journey, then measure a second one.
            await journey(s, run)
            s.log.length = 0
          }
          out.push({ build, round, ...run, result: await journey(s, run) })
        } catch (error) {
          out.push({ build, round, ...run, error: String(error) })
        } finally {
          await s.context.close()
        }
      }
    }
  }
  return JSON.stringify(out)
}
