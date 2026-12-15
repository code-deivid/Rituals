/**
 * Regression: the home carousel's texts and controls stay on the screen's
 * axis whatever the length of the collection name.
 *
 * The details column (`.collections__details`) was a grid with one implicit
 * `auto` track. That track grew to its widest child's min-content (the name is
 * set on one line, `nowrap`) and, wider than the box, overflowed to the right
 * only: `justify-items: center` then centred the name, the summary, the button
 * and the arrows in the overflowing track, off the screen's centre (+0.4 px for
 * «Amsterdam Collection» at 1920 px, more on wider screens; +7.6 px for every
 * collection at 320 px, where the controls are wider than the box).
 *
 * The layout itself is measured with getBoundingClientRect() at every size by
 * tools/perf/carouselCentring.js (Playwright): jsdom does no layout, so this
 * test pins the rules that make the centring independent of the content.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { rituals } from '@/data/rituals'

const read = (path: string) => readFileSync(join(process.cwd(), path), 'utf8')

/** Declarations of a top-level rule of a component's scoped styles. */
function rule(source: string, selector: string): string {
  const styles = source.slice(source.indexOf('<style'))
  const start = styles.search(new RegExp(`\\n${selector.replace('.', '\\.')}\\s*\\{`))
  if (start < 0) throw new Error(`no rule ${selector}`)
  const open = styles.indexOf('{', start)
  return styles.slice(open + 1, styles.indexOf('\n}', open))
}

/** Declarations only, without comments. */
const declarations = (block: string) => block.replace(/\/\/.*$/gm, '').replace(/\s+/g, ' ')

describe('carousel: texts and controls centred on the screen', () => {
  const scene = read('src/scenes/CollectionsScene.vue')
  const details = declarations(rule(scene, '.collections__details'))

  it('the details column is as wide as its box, never as its content', () => {
    expect(details).toContain('display: grid;')
    expect(details).toContain('grid-template-columns: minmax(0, 1fr);')
    expect(details).toContain('justify-items: center;')
    // Centred on the screen's axis by its own box, not by its content.
    expect(details).toContain('left: 50%;')
    expect(details).toContain('transform: translateX(-50%);')
    expect(details).toMatch(/width: min\(88vw, 560px\);/)
  })

  it('no rule puts a content-sized column back', () => {
    expect(details).not.toMatch(
      /grid-template-columns:\s*(auto|max-content|min-content|fit-content)/,
    )
    expect(details).not.toMatch(/grid-auto-columns/)
  })

  it('the name stays on one line at its own size (it overflows evenly instead)', () => {
    const name = declarations(
      rule(read('src/components/carousel/CarouselCaption.vue'), '.carousel-caption__name'),
    )
    expect(name).toContain('white-space: nowrap;')
    expect(name).toContain('font-size: max(34px, calc(54 * var(--u)));')
  })

  it('«Amsterdam Collection» is the longest name: the case the check covers', () => {
    const longest = [...rituals].sort((a, b) => b.shortName.length - a.shortName.length)[0]
    expect(longest?.shortName).toBe('Amsterdam Collection')
    expect(read('tools/perf/carouselCentring.js')).toContain('Amsterdam Collection')
  })

  it('the controls are symmetric: previous, button, next, centred with one gap', () => {
    const controls = read('src/components/carousel/CarouselControls.vue')
    const order = ['direction="previous"', 'data-discover', 'direction="next"'].map((mark) =>
      controls.indexOf(mark),
    )
    expect(order.every((index, i) => index > 0 && (i === 0 || index > (order[i - 1] ?? 0)))).toBe(
      true,
    )
    const row = declarations(rule(controls, '.carousel-controls'))
    expect(row).toContain('display: flex;')
    expect(row).toContain('justify-content: center;')
    expect(row).toMatch(/gap: clamp\(/)
  })
})
