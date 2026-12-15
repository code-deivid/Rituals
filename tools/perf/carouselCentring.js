/* eslint-disable @typescript-eslint/no-unused-expressions -- Playwright MCP runs this file as a bare function expression. */
// CHECK TOOL (not part of the app bundle): horizontal centring of the home
// carousel's texts and controls, for Playwright MCP (`browser_run_code_unsafe`;
// copy it into `.playwright-mcp/` without the leading `;` and this header to
// run it with `filename`, then move it out again).
//
// For the eight collections at 320, 390, 768, 1024, 1440, 1920 and 2560 px it
// measures with getBoundingClientRect() the centre of the title «Descubre tu
// ritual», the subtitle, the collection name, its summary, the button and the
// row of controls against the centre of the viewport, the symmetry of the two
// arrows around the button, and the same during every collection change
// (sampled every 40 ms). Everything must stay within 1 CSS px.
//
// Regression it guards: the details column was an implicit `auto` grid track
// that grew with its widest child (the one-line «Amsterdam Collection» on wide
// screens, the controls on 320 px phones) and overflowed to the right only.
;async (page) => {
  const URL = 'http://localhost:5173/'
  const TOLERANCE = 1
  const PROFILES = [
    [320, 568, true],
    [390, 844, true],
    [768, 1024, true],
    [1024, 768, false],
    [1440, 900, false],
    [1920, 1080, false],
    [2560, 1440, false],
  ]
  const ELEMENTS = {
    title: '.collections__title',
    subtitle: '.collections__subtitle',
    name: '.carousel-caption__name',
    summary: '.carousel-caption__summary',
    button: '.carousel-controls > :nth-child(2)',
    controls: '.carousel-controls',
  }
  const report = {}
  for (const [width, height, mobile] of PROFILES) {
    const context = await page
      .context()
      .browser()
      .newContext({
        viewport: { width, height },
        ...(mobile ? { isMobile: true, hasTouch: true } : {}),
      })
    const tab = await context.newPage()
    await tab.goto(URL)
    await tab.waitForTimeout(6000)
    const sample = () =>
      tab.evaluate((elements) => {
        const axis = document.documentElement.clientWidth / 2
        const centre = (selector) => {
          const box = document.querySelector(selector).getBoundingClientRect()
          return box.left + box.width / 2 - axis
        }
        const previous = document
          .querySelector('.carousel-controls > :first-child')
          .getBoundingClientRect()
        const button = document
          .querySelector('.carousel-controls > :nth-child(2)')
          .getBoundingClientRect()
        const next = document
          .querySelector('.carousel-controls > :last-child')
          .getBoundingClientRect()
        return {
          name: document.querySelector('.carousel-caption__name [aria-hidden]')?.textContent ?? '',
          offsets: Object.fromEntries(
            Object.entries(elements).map(([key, selector]) => [key, centre(selector)]),
          ),
          gaps: button.left - previous.right - (next.left - button.right),
          overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        }
      }, ELEMENTS)
    const failures = []
    for (let index = 0; index < 8; index++) {
      const still = await sample()
      for (const [key, offset] of Object.entries(still.offsets)) {
        if (Math.abs(offset) > TOLERANCE)
          failures.push(`${still.name} ${key} ${offset.toFixed(2)} px`)
      }
      if (Math.abs(still.gaps) > TOLERANCE)
        failures.push(`${still.name} arrows ${still.gaps.toFixed(2)} px`)
      if (still.overflow > 0) failures.push(`${still.name} horizontal scroll ${still.overflow} px`)
      await tab.keyboard.press('ArrowRight')
      for (let frame = 0; frame < 40; frame++) {
        const moving = await sample()
        const drift = Math.max(Math.abs(moving.offsets.button), Math.abs(moving.offsets.controls))
        if (drift > TOLERANCE) failures.push(`${still.name} → transition ${drift.toFixed(2)} px`)
        await tab.waitForTimeout(40)
      }
      await tab.waitForTimeout(600)
    }
    report[width] = failures.length ? failures.slice(0, 10) : 'ok'
    await context.close()
  }
  return report
}
