import { expect, test, type Browser, type Page } from '@playwright/test'
import { contrastRatio, decodePng, parseCssColor } from './contrast.mjs'

/*
  The Colchuck Lake photograph is a band across the top of the post listing
  (the home page and each topic's hub) that fades into the page's flat tone.
  Every other page is that tone alone. The
  sheets are solid, nothing is frosted, and the photograph's credit is in the
  footer only where the photograph shows.
*/

const post = '/powershell-try-catch-misses-errors'
const missing = '/no-such-page'
// Each page, and the sheet that shows it has arrived. The preview answers a
// missing path with the home page's HTML until the script draws the page.
const ready: Record<string, string> = {
  '/': '.post-card--featured',
  [post]: '.post-frame',
  '/topics/intune': '.topic-intro',
  '/topics': '.topic-intro',
  '/about': '.about-panel',
  '/projects': '.projects-sheet',
  [missing]: 'main .content-panel',
  '/404.html': 'main .content-panel',
}
// The listing, which carries the band, and every other page.
const banded = ['/', '/topics/intune']
const elsewhere = Object.keys(ready).filter((path) => !banded.includes(path) && path !== '/404.html')
const sheets = 'main .post-sheet, main .post-frame, main .about-panel, main .projects-sheet, main .content-panel'

test.beforeEach(async ({ context, baseURL }) => {
  const localOrigin = new URL(baseURL!).origin
  await context.route((url) => url.origin !== localOrigin, (route) => route.abort())
  await context.route('**/api/subscribe', (route) => route.abort())
})

async function open(browser: Browser, baseURL: string, colorScheme: 'dark' | 'light', width: number, height: number) {
  const context = await browser.newContext({ baseURL, colorScheme, viewport: { width, height } })
  await context.route((url) => url.origin !== new URL(baseURL).origin, (route) => route.abort())
  return context
}

async function arrive(page: Page, path: string) {
  await page.goto(path)
  await expect(page.locator(ready[path])).toBeVisible()
  await page.addStyleTag({ content: '*,*::before,*::after{animation:none !important;transition:none !important}' })
  await page.evaluate(async () => {
    await document.fonts.ready
    const stage = document.querySelector('.wallpaper-stage')
    const match = stage && getComputedStyle(stage).backgroundImage.match(/url\(["']?(.*?)["']?\)/)
    if (!match) return
    const image = new Image()
    image.src = match[1]
    await image.decode()
  })
}

function pixel(image: ReturnType<typeof decodePng>, x: number, y: number) {
  const index = (Math.round(y) * image.width + Math.round(x)) * 4
  return [...image.pixels.slice(index, index + 3)]
}

const tone = (page: Page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor).then((value) => parseCssColor(value).slice(0, 3))

/* Every element and pseudo-element whose backdrop is filtered. */
function frosted(page: Page) {
  return page.evaluate(() => [...document.querySelectorAll('*')].flatMap((element) =>
    [null, '::before', '::after', '::backdrop']
      .filter((pseudo) => getComputedStyle(element, pseudo).backdropFilter !== 'none')
      .map((pseudo) => `${element.tagName.toLowerCase()}.${[...element.classList].join('.')}${pseudo ?? ''}`),
  ))
}

for (const [width, height] of [[1440, 900], [390, 844]] as const) {
  test(`only the listing fetches and draws the photograph, and only it credits it, at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    const requested: string[] = []
    page.on('request', (request) => requested.push(new URL(request.url()).pathname))
    const photographs = () => requested.filter((path) => path.startsWith('/images/site/'))

    for (const path of elsewhere) {
      requested.length = 0
      await arrive(page, path)
      await page.waitForTimeout(200)
      // Vercel answers a missing path with 404.html, checked below.
      if (path !== missing) expect(photographs(), path).toEqual([])
      await expect(page.locator('.wallpaper-stage'), path).toHaveCount(0)
      await expect(page.locator('footer.site-footer'), path).toHaveCount(1)
      await expect(page.locator('.backdrop-credit'), path).toHaveCount(0)
    }
    requested.length = 0
    await arrive(page, '/404.html')
    await page.waitForTimeout(200)
    expect(photographs(), '/404.html').toEqual([])

    requested.length = 0
    await arrive(page, '/')
    await expect(page.locator('.wallpaper-stage')).toHaveCount(1)
    await expect.poll(photographs).toHaveLength(1)
    await expect(page.locator('footer.site-footer .backdrop-credit')).toHaveCount(1)

    // A pill leads to a hub on the same listing: the band and its credit stay,
    // and so does All's way back.
    const pills = page.getByRole('group', { name: 'Category quick filters' })
    await pills.getByRole('link', { name: /^Intune\b/ }).click()
    await expect(page).toHaveURL(/\/topics\/intune$/)
    await expect(page.locator('.wallpaper-stage')).toHaveCount(1)
    await expect(page.locator('footer.site-footer .backdrop-credit')).toHaveCount(1)
    requested.length = 0
    await arrive(page, '/topics/intune')
    await expect.poll(photographs).toHaveLength(1)
    await pills.getByRole('link', { name: /^All\b/ }).click()
    await expect(page).toHaveURL(/\/$/)
    await expect(page.locator('.wallpaper-stage')).toHaveCount(1)
    await expect(page.locator('.backdrop-credit')).toHaveCount(1)
  })
}

for (const scheme of ['dark', 'light'] as const) {
  test(`nothing is frosted on any page, its menu or its lightbox in ${scheme}`, async ({ browser, baseURL }) => {
    test.setTimeout(90_000)
    for (const [width, height] of [[1440, 900], [390, 844]] as const) {
      const context = await open(browser, baseURL!, scheme, width, height)
      const page = await context.newPage()
      for (const path of [...banded, ...elsewhere]) {
        await arrive(page, path)
        expect(await frosted(page), `${path} at ${width}`).toEqual([])
      }
      if (width === 390) {
        await arrive(page, '/')
        await page.getByRole('button', { name: 'Menu' }).click()
        await expect(page.locator('#primary-menu')).toBeVisible()
        expect(await frosted(page), 'the compact menu').toEqual([])
      }
      await page.goto('/bitlocker-startup-pin-after-autopilot')
      // The reading status shows where the window leaves room beside the column.
      if (width === 1440) await expect(page.locator('.reading-status')).toBeVisible()
      const trigger = page.locator('.post-content .image-expand-trigger').first()
      await trigger.scrollIntoViewIfNeeded()
      await trigger.click()
      await expect(page.locator('.image-lightbox__image')).toBeVisible()
      expect(await frosted(page), `the reading status and lightbox at ${width}`).toEqual([])
      await context.close()
    }
  })

  for (const [width, height] of [[1440, 900], [390, 844]] as const) {
    test(`the home band fades into the page tone and scrolls away at ${width}px in ${scheme}`, async ({ browser, baseURL }) => {
      const context = await open(browser, baseURL!, scheme, width, height)
      const page = await context.newPage()
      await arrive(page, '/')
      const page_ = await tone(page)
      const read = await page.evaluate(() => {
        const box = (selector: string) => document.querySelector(selector)!.getBoundingClientRect()
        return { band: box('.wallpaper-stage').toJSON(), bar: box('.topbar').toJSON(), sheet: box('.post-sheet').toJSON() }
      })
      // A band at the top of the page, shorter than the window: not a backdrop.
      expect(read.band.top).toBe(0)
      expect(read.band.bottom).toBeLessThan(height - 48)

      // In the margin beside the sheet, clear of the bar and every sheet: the
      // photograph between the bar and the sheet, the tone at the band's foot
      // and below it.
      const x = 3
      const image = decodePng(await page.screenshot({ type: 'png' }))
      const photograph = [] as number[]
      for (let y = read.bar.bottom + 8; y < read.sheet.top; y += 4) {
        photograph.push(Math.max(...pixel(image, x, y).map((channel, index) => Math.abs(channel - page_[index]))))
      }
      expect(Math.max(...photograph), 'the photograph shows above the sheet').toBeGreaterThan(24)
      const foot = pixel(image, x, read.band.bottom - 1)
      expect(Math.max(...foot.map((channel, index) => Math.abs(channel - page_[index]))), `the band's foot ${foot}`).toBeLessThanOrEqual(3)
      expect(pixel(image, x, read.band.bottom + 24)).toEqual(page_)

      // It belongs to the top of the page: scrolled past, the margin is flat.
      await page.evaluate((bottom) => window.scrollTo(0, bottom + 40), read.band.bottom)
      await page.waitForTimeout(100)
      const scrolled = decodePng(await page.screenshot({ type: 'png' }))
      for (const y of [read.bar.bottom + 40, height / 2, height - 24]) {
        expect(pixel(scrolled, x, y), `y ${y} after scrolling`).toEqual(page_)
      }
      await context.close()
    })
  }

  /*
    The page around every sheet is the flat tone, and the sheet stands apart
    from it. Its fill alone is about 1.12:1 against the tone in dark; the 1px
    edge each dark sheet carries lifts its outline to about 1.3:1. The floors
    below sit just under those values, so a page tone or sheet colour that
    drifts toward the other fails here.
  */
  test(`every sheet stands apart from the flat page in ${scheme}`, async ({ browser, baseURL }) => {
    test.setTimeout(90_000)
    for (const [width, height] of [[1440, 900], [390, 844]] as const) {
      const context = await open(browser, baseURL!, scheme, width, height)
      const page = await context.newPage()
      for (const path of [...banded, ...elsewhere]) {
        await arrive(page, path)
        const page_ = await tone(page)
        const read = await page.evaluate((selector) => {
          const sheet = document.querySelector(selector)!
          const segment = sheet.matches('.post-sheet') ? sheet.firstElementChild! : sheet
          return {
            box: sheet.getBoundingClientRect().toJSON(),
            radius: Number.parseFloat(getComputedStyle(sheet).borderTopLeftRadius),
            fill: getComputedStyle(segment).backgroundColor,
            band: document.querySelector('.wallpaper-stage')?.getBoundingClientRect().bottom ?? 0,
          }
        }, sheets)
        const fill = parseCssColor(read.fill).slice(0, 3)
        const y = Math.min(Math.max(read.box.top + read.radius + 24, read.band + 8), read.box.bottom - read.radius - 8, height - 24)
        const image = decodePng(await page.screenshot({ type: 'png' }))
        const left = Math.ceil(read.box.left)
        const where = `${path} at ${width}, y ${Math.round(y)}`
        expect(pixel(image, left - 3, y), `page beside the sheet on ${where}`).toEqual(page_)
        expect(contrastRatio(fill, page_), `fill against the page on ${where}`).toBeGreaterThanOrEqual(1.08)
        if (scheme === 'dark') {
          const edge = pixel(image, left, y)
          expect(contrastRatio(edge, page_), `edge ${edge} against the page on ${where}`).toBeGreaterThanOrEqual(1.25)
          expect(contrastRatio(fill, page_), `fill against the page on ${where}`).toBeGreaterThanOrEqual(1.1)
        }
      }
      await context.close()
    }
  })

  // A listing's segments meet at a hairline drawn on the sheet: nothing
  // behind the sheet, the photograph or the page, shows through the seam.
  test(`a listing's segments meet at a hairline drawn on the sheet in ${scheme}`, async ({ browser, baseURL }) => {
    for (const [width, height] of [[1440, 900], [390, 844]] as const) {
      const context = await open(browser, baseURL!, scheme, width, height)
      const page = await context.newPage()
      for (const path of ['/', '/topics/intune']) {
        await arrive(page, path)
        const seams = await page.evaluate(() => [...document.querySelectorAll('.post-sheet > * + *')]
          .map((segment) => {
            const box = segment.getBoundingClientRect()
            const style = getComputedStyle(segment)
            return { top: box.top, left: box.left, right: box.right, line: style.borderTopColor, fill: style.backgroundColor }
          })
          .filter((seam) => seam.top < innerHeight))
        expect(seams.length, `${path} at ${width}`).toBeGreaterThan(0)
        const image = decodePng(await page.screenshot({ type: 'png' }))
        for (const seam of seams) {
          const [red, green, blue, alpha] = parseCssColor(seam.line)
          const fill = parseCssColor(seam.fill)
          const hairline = [red, green, blue].map((channel, index) => channel * alpha + fill[index] * (1 - alpha))
          for (const x of [seam.left + 8, (seam.left + seam.right) / 2, seam.right - 8]) {
            const drawn = pixel(image, x, seam.top)
            expect(Math.max(...drawn.map((channel, index) => Math.abs(channel - hairline[index]))), `${drawn} on ${path} at ${width}, x ${Math.round(x)}, y ${Math.round(seam.top)}`).toBeLessThanOrEqual(2)
          }
        }
      }
      await context.close()
    }
  })
}

test('on a phone the listing\'s tagline drops to show the band, and a page without it keeps no empty strip', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const gap = async (path: string) => {
    await page.goto(path)
    await page.locator(ready[path]).first().waitFor()
    return page.evaluate(() =>
      document.querySelector('.site-tagline')!.getBoundingClientRect().top -
      document.querySelector('.topbar')!.getBoundingClientRect().bottom)
  }
  for (const path of banded) expect(await gap(path), path).toBeGreaterThanOrEqual(80)
  expect(await gap('/topics'), '/topics').toBeLessThan(40)
})
