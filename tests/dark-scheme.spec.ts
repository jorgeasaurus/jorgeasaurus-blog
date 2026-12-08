import { expect, test, type Page } from '@playwright/test'
import { contrastRatio, decodePng, measureText, parseCssColor } from './contrast.mjs'

/*
  The dark interface (the suite's default scheme). Code sits in a well of its
  own, cool like the lake and darker than the green sheet. One green, the
  accent, marks what leads somewhere or where the reader is: links in an
  article and on /about, an article's heading markers and the outline's
  current item. The author's name is the page's chrome, so it keeps the
  neutral ink. How far each sheet stands off the page is checked in
  tests/backdrop-band.spec.ts.
*/

const post = '/powershell-try-catch-misses-errors'

test.beforeEach(async ({ context, baseURL }) => {
  const localOrigin = new URL(baseURL!).origin
  await context.route((url) => url.origin !== localOrigin, (route) => route.abort())
  await context.route('**/api/subscribe', (route) => route.abort())
})

async function arrive(page: Page, path: string, ready: string) {
  await page.goto(path)
  await expect(page.locator(ready)).toBeVisible()
  await page.addStyleTag({ content: '*,*::before,*::after{animation:none !important;transition:none !important}' })
  await page.evaluate(() => document.fonts.ready)
}

const rgb = (value: string) => parseCssColor(value).slice(0, 3)

function pixel(image: ReturnType<typeof decodePng>, x: number, y: number) {
  const index = (Math.round(y) * image.width + Math.round(x)) * 4
  return [...image.pixels.slice(index, index + 3)]
}

test('one accent marks an article\'s links, its heading markers and the outline\'s current item, each at AA', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await arrive(page, post, '.post-content')
  await expect(page.locator('.wayfinder__list a[aria-current="location"]')).toBeVisible()
  const read = await page.evaluate(() => {
    const style = (selector: string, pseudo?: string) => getComputedStyle(document.querySelector(selector)!, pseudo)
    const current = style('.wayfinder__list a[aria-current="location"]')
    return {
      body: style('.post-content > p').color,
      sheet: style('.post-frame').backgroundColor,
      link: style('.post-content p a').color,
      marker: style('.post-content h2', '::before').color,
      current: current.color,
      bar: current.boxShadow,
      other: style('.wayfinder__list a:not([aria-current])').color,
      names: ['.post-byline__author a', '.author-card__name a'].map((selector) => ({
        selector,
        ink: style(selector).color,
        underline: style(selector).textDecorationColor,
      })),
    }
  })
  const accent = rgb(read.link)
  expect(rgb(read.marker), 'a heading marker').toEqual(accent)
  expect(rgb(read.current), 'the outline\'s current item').toEqual(accent)
  expect(rgb(read.bar), 'the bar beside the current item').toEqual(accent)
  // The accent is told from the text around it by its colour, not only by an
  // underline, and the outline's other items are not lit.
  expect(contrastRatio(accent, rgb(read.body)), 'the accent against the body text').toBeGreaterThanOrEqual(1.4)
  expect(rgb(read.other), 'an outline item the reader is not in').not.toEqual(accent)
  // The author's name, under the title and at the end, keeps the body's ink
  // and an underline that is not the accent.
  for (const name of read.names) {
    expect(name.ink, name.selector).toBe(read.body)
    expect(rgb(name.underline), `${name.selector} underline`).not.toEqual(accent)
  }

  // At AA on what is drawn under each, read from the screen.
  const current = await measureText(page, '.wayfinder__list a[aria-current="location"]')
  expect(current.ratio, `the current item on rgb(${current.background})`).toBeGreaterThanOrEqual(4.5)
  await page.locator('.post-content p a').first().scrollIntoViewIfNeeded()
  const link = await measureText(page, '.post-content p a')
  expect(link.ratio, `a link on rgb(${link.background})`).toBeGreaterThanOrEqual(4.5)
  expect(contrastRatio(accent, rgb(read.sheet)), 'a heading marker on the sheet').toBeGreaterThanOrEqual(4.5)

  await arrive(page, '/about', '.about-panel')
  expect(rgb(await page.locator('.about-content a').first().evaluate((element) => getComputedStyle(element).color)), 'a link on /about').toEqual(accent)
  await page.locator('.about-content a').first().scrollIntoViewIfNeeded()
  const about = await measureText(page, '.about-content a')
  expect(about.ratio, `a link on /about on rgb(${about.background})`).toBeGreaterThanOrEqual(4.5)
})

for (const [width, height] of [[1440, 900], [390, 844]] as const) {
  test(`code sits in a cool well of its own, darker than the green sheet, at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await arrive(page, post, '.post-content')
    await page.locator('.post-content .code-block').first().evaluate((element) => element.scrollIntoView({ block: 'center' }))
    const read = await page.evaluate(() => {
      const block = document.querySelector('.post-content .code-block')!
      const inline = getComputedStyle(document.querySelector('.post-content :not(pre) > code')!)
      return {
        block: block.getBoundingClientRect().toJSON(),
        label: block.querySelector('.code-block__header')!.getBoundingClientRect().bottom,
        sheet: getComputedStyle(document.querySelector('.post-frame')!).backgroundColor,
        inline: inline.backgroundColor,
      }
    })
    const image = decodePng(await page.screenshot({ type: 'png' }))
    // In the well's left padding, below its label, clear of its edge and text.
    const well = pixel(image, read.block.left + 6, (read.label + read.block.bottom) / 2)
    const sheet = rgb(read.sheet)
    const [red, green, blue] = well
    expect(blue, `the well rgb(${well}) is cool`).toBeGreaterThan(Math.max(red, green))
    expect(sheet[1], `the sheet rgb(${sheet}) is green`).toBeGreaterThan(Math.max(sheet[0], sheet[2]))
    expect(contrastRatio(sheet, well), `the well rgb(${well}) against the sheet`).toBeGreaterThanOrEqual(1.1)
    // Inline code sits in the same well.
    const [r, g, b, alpha] = parseCssColor(read.inline)
    const inline = [r, g, b].map((channel, index) => Math.round(channel * alpha + sheet[index] * (1 - alpha)))
    expect(Math.max(...inline.map((channel, index) => Math.abs(channel - well[index]))), `inline code on rgb(${inline})`).toBeLessThanOrEqual(1)
  })
}
