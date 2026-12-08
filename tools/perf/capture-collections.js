/* eslint-disable @typescript-eslint/no-unused-expressions -- Playwright MCP runs this file as a bare function expression. */
// DIAGNOSTIC TOOL (not part of the app bundle): screenshots of the eight
// collections of the home carousel, desktop and mobile, for Playwright MCP's
// browser_run_code_unsafe. BASE: the dev server or `vite preview`.
;async (page) => {
  const BASE = 'http://localhost:5173/'
  const OUT = '.playwright-mcp/p41'
  const browser = page.context().browser()
  const profiles = [
    ['desktop', { viewport: { width: 1440, height: 900 } }],
    [
      'mobile',
      {
        viewport: { width: 390, height: 844 },
        deviceScaleFactor: 2,
        isMobile: true,
        hasTouch: true,
      },
    ],
  ]
  const report = {}
  for (const [name, options] of profiles) {
    const context = await browser.newContext(options)
    const p = await context.newPage()
    const errors = []
    p.on('pageerror', (error) => errors.push(error.message))
    p.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text().slice(0, 200))
    })
    await p.goto(BASE)
    await p.getByRole('button', { name: /Descubrir ritual/ }).waitFor()
    await p.waitForTimeout(3500)
    const shots = []
    for (let i = 0; i < 8; i++) {
      const title = await p
        .locator('.carousel-caption h3, .caption__name, h3')
        .first()
        .textContent()
      const id = await p.evaluate(() => {
        const layers = [...document.querySelectorAll('.carousel-backdrop')]
        const top = layers.find((layer) => getComputedStyle(layer).opacity === '1')
        return top?.getAttribute('data-collection') ?? 'none'
      })
      const visible = await p.evaluate(() => document.querySelectorAll('canvas').length)
      await p.screenshot({ path: `${OUT}/${name}-${id}.png` })
      const overflow = await p.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth,
      )
      shots.push({ id, title: title?.trim(), overflow, canvases: visible })
      await p.getByRole('button', { name: /Colección siguiente/ }).click()
      await p.waitForTimeout(2200)
    }
    report[name] = { shots, errors }
    await context.close()
  }
  return report
}
