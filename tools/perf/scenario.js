/* eslint-disable @typescript-eslint/no-unused-expressions -- Playwright MCP runs this file as a bare function expression. */
// DIAGNOSTIC TOOL (not part of the app bundle): Playwright MCP scenario.
// Runs the same journey on a desktop profile and on a mobile emulation profile
// against `vite preview` (production build), with tools/perf/probe.js injected.
;async (page) => {
  const PROBE = 'C:/Users/david/Documents/GITHUB/Rituals/tools/perf/probe.js'
  const URL = 'http://localhost:4173/'
  const browser = page.context().browser()
  const profiles = [
    {
      name: 'desktop',
      context: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
      cpu: 1,
    },
    {
      name: 'mobile-emulation',
      context: {
        viewport: { width: 390, height: 844 },
        deviceScaleFactor: 3,
        isMobile: true,
        hasTouch: true,
        userAgent:
          'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36',
      },
      cpu: 4,
    },
  ]
  const results = {}
  for (const profile of profiles) {
    const context = await browser.newContext(profile.context)
    await context.addInitScript({ path: PROBE })
    const p = await context.newPage()
    const cdp = await context.newCDPSession(p)
    await cdp.send('Performance.enable')
    if (profile.cpu > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: profile.cpu })
    const requests = []
    p.on('requestfinished', async (request) => {
      const sizes = await request.sizes().catch(() => null)
      requests.push({
        url: request.url().replace(URL, '/'),
        type: request.resourceType(),
        bytes: sizes ? sizes.responseBodySize + sizes.responseHeadersSize : 0,
        start: Math.round(request.timing().startTime),
        end: Math.round(request.timing().responseEnd),
      })
    })
    const errors = []
    p.on('pageerror', (e) => errors.push(e.message))

    const metrics = async () => {
      const { metrics } = await cdp.send('Performance.getMetrics')
      return Object.fromEntries(metrics.map((m) => [m.name, m.value]))
    }
    const steps = []
    let before = null
    const begin = async () => {
      await p.evaluate(() => window.__perf.reset())
      before = await metrics()
    }
    const end = async (name) => {
      const after = await metrics()
      const delta = (key) => Math.round((after[key] - before[key]) * 1000)
      const snap = await p.evaluate(() => window.__perf.snapshot())
      steps.push({
        name,
        ...snap,
        cpu: {
          taskMs: delta('TaskDuration'),
          scriptMs: delta('ScriptDuration'),
          layoutMs: delta('LayoutDuration'),
          styleMs: delta('RecalcStyleDuration'),
          layouts: after.LayoutCount - before.LayoutCount,
          styleRecalcs: after.RecalcStyleCount - before.RecalcStyleCount,
          nodes: after.Nodes,
          listeners: after.JSEventListeners,
          heapMB: Math.round(after.JSHeapUsedSize / 1048576),
        },
      })
    }
    const wait = (ms) => p.waitForTimeout(ms)

    // 1. Initial load until the carousel is interactive.
    const t0 = Date.now()
    await p.goto(URL, { waitUntil: 'domcontentloaded' })
    await p.getByRole('button', { name: /Descubrir ritual/ }).waitFor({ state: 'visible' })
    const interactiveMs = Date.now() - t0
    await wait(8000)
    steps.push({ name: 'load (0–8 s)', ...(await p.evaluate(() => window.__perf.snapshot())) })
    steps[0].interactiveMs = interactiveMs
    // Load snapshot needs metrics since navigation: use absolute values.
    const absolute = await metrics()
    steps[0].cpu = {
      taskMs: Math.round(absolute.TaskDuration * 1000),
      scriptMs: Math.round(absolute.ScriptDuration * 1000),
      layoutMs: Math.round(absolute.LayoutDuration * 1000),
      styleMs: Math.round(absolute.RecalcStyleDuration * 1000),
      nodes: absolute.Nodes,
      listeners: absolute.JSEventListeners,
      heapMB: Math.round(absolute.JSHeapUsedSize / 1048576),
    }
    const loadRequests = [...requests]

    // 2. Idle carousel.
    await begin()
    await wait(5000)
    await end('carousel idle (5 s)')

    // 3. Collection changes.
    await begin()
    for (let i = 0; i < 3; i++) {
      await p.getByRole('button', { name: /Colección siguiente/ }).click()
      await wait(1600)
    }
    await end('3 collection changes')
    for (let i = 0; i < 3; i++) {
      await p.getByRole('button', { name: /Colección anterior/ }).click()
      await wait(1400)
    }
    await wait(800)

    // 4. Enter Ayurveda.
    await begin()
    await p.getByRole('button', { name: /Descubrir ritual/ }).click()
    await wait(4000)
    await end('enter Ayurveda')
    steps.at(-1).requests = requests.slice(loadRequests.length).filter((r) => /scenes/.test(r.url))

    // 5. Zone transitions: ingredients → properties → closing.
    for (const label of ['ingredients→properties', 'properties→closing']) {
      await begin()
      await p.keyboard.press('ArrowDown')
      await wait(2600)
      await end(label)
    }

    // 6. Ambient animation, no interaction (closing).
    await begin()
    await wait(5000)
    await end('closing idle, ambient (5 s)')

    // 7. Cursor parallax (desktop only: needs a mouse).
    if (profile.name === 'desktop') {
      await begin()
      const { width, height } = profile.context.viewport
      for (let i = 0; i <= 80; i++) {
        const a = (i / 80) * Math.PI * 4
        await p.mouse.move(
          width / 2 + Math.cos(a) * width * 0.35,
          height / 2 + Math.sin(a) * height * 0.3,
        )
        await wait(50)
      }
      await wait(1500)
      await end('closing cursor parallax (5.5 s)')
      await p.keyboard.press('ArrowUp')
      await wait(2600)
      await begin()
      for (let i = 0; i <= 60; i++) {
        const a = (i / 60) * Math.PI * 4
        await p.mouse.move(
          width / 2 + Math.cos(a) * width * 0.35,
          height / 2 + Math.sin(a) * height * 0.3,
        )
        await wait(50)
      }
      await wait(1000)
      await end('properties cursor parallax (4 s)')
    }

    // 8. Back to the collections.
    await begin()
    await p
      .getByRole('button', { name: /Colecciones/ })
      .first()
      .click()
    await wait(3500)
    await end('return to collections')
    await begin()
    await wait(4000)
    await end('carousel idle after return (4 s)')
    const leftovers = await p.evaluate(() => ({
      ritualBackdrops: document.querySelectorAll('.ritual-backdrops').length,
      decor: document.querySelectorAll('[data-decor]').length,
      runningAnimations: document.getAnimations().filter((a) => a.playState === 'running').length,
      canvases: document.querySelectorAll('canvas').length,
    }))

    results[profile.name] = { steps, leftovers, loadRequests, errors }
    await context.close()
  }
  return results
}
