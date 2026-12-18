/* eslint-disable @typescript-eslint/no-unused-expressions -- Playwright MCP runs this file as a bare function expression. */
// DIAGNOSTIC TOOL (not part of the app bundle): Phase 4.5.1, for Playwright MCP
// (`browser_run_code_unsafe`; copy into .playwright-mcp/ without the leading
// `;`, and move the copy out afterwards: eslint). BUILDS are `vite preview`
// servers of the 4.5 build (before) and the 4.5.1 build (after). MODE:
//
// 'files' — every collection × zone on the phone profiles (390×844 and
//   430×932, DPR 2 and 3), cold cache: which background file was drawn (its
//   srcset width), its bytes, and a screenshot per zone in
//   SHOTS/<build>/<profile>/<collection>-<zone>.jpg (visual comparison of the
//   1440 cap and of the calibrations).
//
// 'moves' — moves that cannot wait, on a slow mobile network (1.6 Mbit/s,
//   150 ms, CPU 4×), cold cache: enter a ritual and, as soon as its first zone
//   is ready, go straight on (PageDown to properties, or End to closing). Every
//   50 ms from the key press: is the destination zone active, what stands for
//   its photograph (the photograph, its preview, or nothing: black, and a
//   product without its pedestal), how many cut-outs are drawn. A screenshot
//   when the zone becomes active.
;async (page) => {
  const MODE = 'files'
  // Profiles measured in this call ('files'; one call per profile keeps it short).
  const ONLY = null
  const BUILDS = { before: 'http://localhost:4181/', after: 'http://localhost:4182/' }
  const SHOTS = 'C:/Users/david/Documents/GITHUB/Rituals/docs/screenshots/phase-4.5.1/'
  const IDS = ['sakura', 'yozakura', 'ayurveda', 'mehr', 'karma', 'jing', 'hammam', 'amsterdam']
  const ZONES = ['ingredients', 'properties', 'closing']
  const PHONES = {
    '390x844@2': { width: 390, height: 844, dpr: 2 },
    '390x844@3': { width: 390, height: 844, dpr: 3 },
    '430x932@2': { width: 430, height: 932, dpr: 2 },
    '430x932@3': { width: 430, height: 932, dpr: 3 },
  }
  const SLOW = {
    offline: false,
    latency: 150,
    downloadThroughput: 1.6e6 / 8,
    uploadThroughput: 0.75e6 / 8,
  }
  const browser = page.context().browser()
  const kb = (n) => Math.round(n / 1024)

  async function open(phone, slow) {
    const context = await browser.newContext({
      viewport: { width: phone.width, height: phone.height },
      deviceScaleFactor: phone.dpr,
      isMobile: true,
      hasTouch: true,
    })
    const p = await context.newPage()
    const cdp = await context.newCDPSession(p)
    await cdp.send('Network.enable')
    await cdp.send('Network.setCacheDisabled', { cacheDisabled: false })
    if (slow) {
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 })
      await cdp.send('Network.emulateNetworkConditions', SLOW)
    }
    const bytes = new Map()
    const urls = new Map()
    cdp.on('Network.requestWillBeSent', (e) => urls.set(e.requestId, e.request.url))
    cdp.on('Network.loadingFinished', (e) => {
      const u = urls.get(e.requestId)
      if (u)
        bytes.set(new URL(u).pathname, (bytes.get(new URL(u).pathname) ?? 0) + e.encodedDataLength)
    })
    const problems = []
    p.on('response', (r) => {
      if (r.status() >= 400) problems.push(`${r.status()} ${new URL(r.url()).pathname}`)
    })
    p.on('console', (m) => {
      if (m.type() === 'error') problems.push(`console: ${m.text()}`)
    })
    return { context, p, bytes, problems }
  }

  /**
   * To a collection through the carousel, then «Descubrir ritual» ('files'), or
   * straight to the ritual by its address ('moves': on a slow network the
   * carousel's caption can lag behind the clicks).
   */
  async function enter(p, url, id, direct = false) {
    if (direct) {
      await p.goto(`${url}#ritual/${id}`)
      return
    }
    await p.goto(url)
    await p.getByRole('button', { name: /Descubrir ritual/ }).waitFor({ timeout: 90000 })
    for (let i = 0; i < 8; i++) {
      const name = (await p.locator('.carousel-caption__name').first().innerText()).toLowerCase()
      if (name.includes(id)) break
      await p.getByRole('button', { name: /Colección siguiente/ }).click()
      await p.waitForTimeout(1600)
    }
    await p.getByRole('button', { name: /Descubrir ritual/ }).click()
  }

  /** What stands for a zone's photograph now, and its cut-outs. */
  const zoneState = (p, zone) =>
    p.evaluate((z) => {
      const box = document.querySelector(`.ritual-backdrop[data-zone="${z}"]`)
      const photo = box?.querySelector('img.backdrop__photo:not([data-preview])')
      const preview = box?.querySelector('img[data-preview]')
      const decor = [
        ...document.querySelectorAll(`.ritual-backdrop[data-zone="${z}"] img.decor__image`),
      ]
      const drawn = (i) =>
        i.complete && i.naturalWidth > 0 && Number(getComputedStyle(i).opacity) > 0.5
      const file = photo?.currentSrc ? new URL(photo.currentSrc).pathname : null
      const chosen = (() => {
        if (!photo?.currentSrc) return null
        const match = (photo.getAttribute('srcset') ?? '')
          .split(', ')
          .map((c) => c.split(' '))
          .find(([u]) => new URL(u, location.href).pathname === file)
        return match ? Number(match[1].replace('w', '')) : photo.naturalWidth
      })()
      return {
        active: Boolean(document.querySelector(`.zone--${z}`)?.classList.contains('is-active')),
        photo: Boolean(photo?.classList.contains('is-loaded')),
        preview: Boolean(preview?.classList.contains('is-loaded')),
        file,
        fileWidth: chosen,
        decor: decor.length,
        decorDrawn: decor.filter(drawn).length,
      }
    }, zone)

  async function waitReady(p, zone, ms) {
    const t0 = Date.now()
    for (;;) {
      const st = await zoneState(p, zone)
      if (st.photo && st.decorDrawn === st.decor) return Date.now() - t0
      if (Date.now() - t0 > ms) return null
      await p.waitForTimeout(50)
    }
  }

  async function files() {
    const out = []
    for (const [profile, phone] of Object.entries(PHONES)) {
      if (ONLY && profile !== ONLY) continue
      for (const [build, url] of Object.entries(BUILDS)) {
        for (const id of IDS) {
          const s = await open(phone, false)
          try {
            await enter(s.p, url, id)
            const row = { build, profile, id, zones: {} }
            for (const [index, zone] of ZONES.entries()) {
              if (index === 1) await s.p.keyboard.press('PageDown')
              if (index === 2) await s.p.keyboard.press('End')
              if (index > 0) {
                await s.p
                  .waitForFunction(
                    (z) => document.querySelector(`.zone--${z}`)?.classList.contains('is-active'),
                    zone,
                    { timeout: 8000 },
                  )
                  .catch(() => s.p.keyboard.press('PageDown'))
              }
              const readyMs = await waitReady(s.p, zone, 30000)
              await s.p.waitForTimeout(1800)
              const st = await zoneState(s.p, zone)
              row.zones[zone] = { ...st, readyMs, KB: st.file ? kb(s.bytes.get(st.file) ?? 0) : 0 }
              if (profile === '430x932@3' || profile === '390x844@3') {
                await s.p.screenshot({
                  path: `${SHOTS}${build}/${profile}/${id}-${zone}.jpg`,
                  type: 'jpeg',
                  quality: 82,
                })
              }
            }
            row.imageKB = kb(
              [...s.bytes]
                .filter(([u]) => /\.(webp|png|jpe?g)$/.test(u))
                .reduce((a, [, b]) => a + b, 0),
            )
            row.problems = s.problems
            out.push(row)
          } catch (error) {
            out.push({ build, profile, id, error: String(error) })
          } finally {
            await s.context.close()
          }
        }
      }
    }
    return out
  }

  async function moves() {
    const out = []
    const CASES = [
      { id: 'jing', key: 'PageDown', zone: 'properties', phone: '390x844@3' },
      { id: 'mehr', key: 'End', zone: 'closing', phone: '390x844@3' },
      { id: 'amsterdam', key: 'PageDown', zone: 'properties', phone: '430x932@3' },
      { id: 'hammam', key: 'End', zone: 'closing', phone: '430x932@3' },
    ]
    for (let round = 0; round < 2; round++) {
      for (const c of CASES) {
        const order = round % 2 ? ['after', 'before'] : ['before', 'after']
        for (const build of order) {
          const s = await open(PHONES[c.phone], true)
          try {
            await enter(s.p, BUILDS[build], c.id, true)
            await waitReady(s.p, 'ingredients', 60000)
            const entered = await s.p.evaluate(() => location.hash)
            await s.p.waitForTimeout(400)
            const before = await zoneState(s.p, c.zone)
            const t0 = Date.now()
            let activeAt = null
            let atActive = null
            let firstDrawn = null
            let photoAt = null
            let shot = false
            const timeline = []
            await s.p.keyboard.press(c.key)
            while (Date.now() - t0 < 14000) {
              const z = await zoneState(s.p, c.zone)
              const t = Date.now() - t0
              timeline.push([
                t,
                z.active ? 1 : 0,
                z.photo ? 'photo' : z.preview ? 'preview' : '-',
                z.decorDrawn,
              ])
              if (z.active && activeAt === null) {
                activeAt = t
                atActive = z.photo ? 'photo' : z.preview ? 'preview' : 'nothing'
              }
              if ((z.photo || z.preview) && firstDrawn === null) firstDrawn = t
              if (z.photo && photoAt === null) photoAt = t
              if (z.active && !shot) {
                shot = true
                await s.p.screenshot({
                  path: `${SHOTS}moves/${build}-${c.id}-${c.zone}-r${round}.jpg`,
                  type: 'jpeg',
                  quality: 80,
                })
              }
              if (
                photoAt !== null &&
                z.decorDrawn === z.decor &&
                activeAt !== null &&
                t > activeAt + 1200
              )
                break
              await s.p.waitForTimeout(50)
            }
            const after = await zoneState(s.p, c.zone)
            out.push({
              build,
              round,
              ...c,
              entered,
              before,
              keyToActiveMs: activeAt,
              shownWhenActive: atActive,
              somethingDrawnMs: firstDrawn,
              photoMs: photoAt,
              decorAtEnd: `${after.decorDrawn}/${after.decor}`,
              blankMsWhileActive: timeline.filter(([, a, what]) => a && what === '-').length * 50,
              problems: s.problems,
            })
          } catch (error) {
            out.push({ build, round, ...c, error: String(error) })
          } finally {
            await s.context.close()
          }
        }
      }
    }
    return out
  }

  return JSON.stringify(MODE === 'files' ? await files() : await moves())
}
