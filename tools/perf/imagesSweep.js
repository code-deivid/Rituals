/* eslint-disable @typescript-eslint/no-unused-expressions -- Playwright MCP runs this file as a bare function expression. */
// DIAGNOSTIC TOOL (not part of the app bundle): Phase 4.5 functional sweep, for
// Playwright MCP (`browser_run_code_unsafe`; copy into .playwright-mcp/ without
// the leading `;`). Every collection is opened from the carousel («Descubrir
// ritual»), on phone and desktop profiles, against BUILDS; in each zone:
// - its photograph is decoded, every cut-out has its picture, nothing failed
//   (HTTP ≥ 400, console errors);
// - which file was drawn (original or copy) and at how many device pixels;
// - a screenshot per zone in SHOTS/<build>/<profile>/<collection>-<zone>.jpg.
;async (page) => {
  const BUILDS = { before: 'http://localhost:4181/', after: 'http://localhost:4182/' }
  const SHOTS = 'C:/Users/david/Documents/GITHUB/Rituals/docs/screenshots/phase-4.5/'
  const IDS = ['sakura', 'yozakura', 'ayurveda', 'mehr', 'karma', 'jing', 'hammam', 'amsterdam']
  const ZONE_NAMES = ['ingredients', 'properties', 'closing']
  const PROFILES = {
    phone: {
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 3,
      isMobile: true,
      hasTouch: true,
    },
    'phone-small': {
      viewport: { width: 360, height: 780 },
      deviceScaleFactor: 2,
      isMobile: true,
      hasTouch: true,
    },
    desktop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
  }
  const browser = page.context().browser()
  const out = []
  for (const [build, url] of Object.entries(BUILDS)) {
    for (const [profile, options] of Object.entries(PROFILES)) {
      const context = await browser.newContext(options)
      const p = await context.newPage()
      const problems = []
      p.on('response', (r) => {
        if (r.status() >= 400) problems.push(`${r.status()} ${new URL(r.url()).pathname}`)
      })
      p.on('console', (m) => {
        if (m.type() === 'error') problems.push(`console: ${m.text()}`)
      })
      for (const id of IDS) {
        await p.goto('about:blank')
        await p.goto(url)
        await p.getByRole('button', { name: /Descubrir ritual/ }).waitFor({ timeout: 60000 })
        // To the collection through the carousel, as a visitor.
        // The caption names the active collection (Yozakura's name contains
        // «sakura»: Sakura comes first going forward from Ayurveda).
        for (let i = 0; i < 8; i++) {
          const name = (
            await p.locator('.carousel-caption__name').first().innerText()
          ).toLowerCase()
          if (name.includes(id)) break
          await p.getByRole('button', { name: /Colección siguiente/ }).click()
          await p.waitForTimeout(1600)
        }
        await p.getByRole('button', { name: /Descubrir ritual/ }).click()
        await p.waitForTimeout(3500)
        const ritual = await p.evaluate(
          () => document.querySelector('[data-ritual]')?.getAttribute('data-ritual') ?? null,
        )
        for (const [index, zone] of ZONE_NAMES.entries()) {
          if (index === 1) await p.keyboard.press('PageDown')
          if (index === 2) await p.keyboard.press('End')
          if (index > 0) {
            await p
              .waitForFunction(
                (z) => document.querySelector(`.zone--${z}`)?.classList.contains('is-active'),
                zone,
                { timeout: 8000 },
              )
              .catch(() => undefined)
            await p.waitForTimeout(2200)
          }
          const state = await p.evaluate((z) => {
            const box = document.querySelector(`.ritual-backdrop[data-zone="${z}"]`)
            const photo = box?.querySelector('img.backdrop__photo')
            const decor = [
              ...document.querySelectorAll(`.ritual-backdrop[data-zone="${z}"] .decor`),
            ]
            const images = decor.map((d) => d.querySelector('img'))
            return {
              hasScene: Boolean(box),
              photo: photo
                ? {
                    file: new URL(photo.currentSrc).pathname,
                    natural: `${photo.naturalWidth}×${photo.naturalHeight}`,
                    drawnDevicePx: Math.round(photo.offsetWidth * devicePixelRatio),
                    loaded: photo.classList.contains('is-loaded'),
                  }
                : null,
              decor: decor.length,
              decorMissing: images.filter((i) => !i || !i.complete || i.naturalWidth === 0).length,
              decorCopies: images.filter((i) => i?.currentSrc.includes('/images/sizes/')).length,
              decorUpscaled: images.filter(
                (i) =>
                  i &&
                  i.naturalWidth > 0 &&
                  i.offsetWidth * devicePixelRatio > i.naturalWidth * 1.02 &&
                  i.currentSrc.includes('/images/sizes/'),
              ).length,
            }
          }, zone)
          await p.screenshot({
            path: `${SHOTS}${build}/${profile}/${id}-${zone}.jpg`,
            type: 'jpeg',
            quality: 80,
          })
          out.push({ build, profile, id, ritual, zone, ...state })
        }
      }
      out.push({ build, profile, problems })
      await context.close()
    }
  }
  return JSON.stringify(out)
}
