import { expect, test, type Browser, type Page } from '@playwright/test'
import { contrastRatio, decodePng, maxChannelDelta, measureText, parseCssColor } from './contrast.mjs'
import { drawn, graphics, watchGraphics } from './field.mjs'
import { siteName } from '../src/lib/pageMetadata.mjs'

/*
  A drifting field of small green cells is a band across the top of the post
  listing (the home page and each topic's hub) that fades into the page's
  flat tone. Every other page is that tone alone. The field's code is fetched
  by the listing alone, once the page is up, and the field is taken down when
  the listing is left. It holds still under reduced motion, stops drawing out
  of view, and draws in the --sprout token of the scheme in force. The sheets
  are solid and nothing is frosted. The listing's hero, the site's name and
  its tagline, sits on the band with the field running on behind it: each
  line carries a halo and a scrim of the page's tone.
  /social-card, the link-preview card as a page, shows the same field, still.

  The field is drawn with WebGL2 where the browser has hardware graphics, and
  on a 2D canvas where it does not (tests/field.mjs): what it draws is checked
  on both paths.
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
const fieldCode = /\/assets\/listingField-[^/]*\.js$/
const renderers = [['2D', false], ['WebGL', true]] as const
/* The field's paths, by the width they are read at. With WebGL, a narrower
   field is drawn on a context the engine shares and copied onto a 2D canvas;
   a wider one, at 1920px or 1440px on a 2x screen, gets a WebGL context of
   its own. */
const paths = [['2D', false, 1440], ['WebGL', true, 1440], ['WebGL on its own context', true, 1920]] as const
// The least share of the band's upper part the field inks, by width.
const SHARE: Record<number, number> = { 1440: 0.03, 390: 0.008 }

test.beforeEach(async ({ context, baseURL }) => {
  const localOrigin = new URL(baseURL!).origin
  await context.route((url) => url.origin !== localOrigin, (route) => route.abort())
  await context.route('**/api/subscribe', (route) => route.abort())
})

type Preferences = { reducedMotion?: 'reduce' | 'no-preference', contrast?: 'more' | 'no-preference', forcedColors?: 'active' | 'none', hardware?: boolean }

async function open(browser: Browser, baseURL: string, colorScheme: 'dark' | 'light', width: number, height: number, preferences: Preferences = {}) {
  const { reducedMotion = 'no-preference', contrast = 'no-preference', forcedColors = 'none', hardware = false } = preferences
  const context = await browser.newContext({ baseURL, colorScheme, reducedMotion, contrast, forcedColors, viewport: { width, height } })
  await context.route((url) => url.origin !== new URL(baseURL).origin, (route) => route.abort())
  await watchGraphics(context, { hardware })
  return context
}

async function arrive(page: Page, path: string) {
  await page.goto(path)
  await expect(page.locator(ready[path])).toBeVisible()
  await page.addStyleTag({ content: '*,*::before,*::after{animation:none !important;transition:none !important}' })
  await page.evaluate(() => document.fonts.ready)
  if (banded.includes(path)) await expect.poll(async () => (await drawn(page)).lit, `the field on ${path}`).toBeGreaterThan(0)
}

/* The field drew on the path asked for: WebGL draw calls on the one, none on
   the other. */
async function expectRenderer(page: Page, hardware: boolean) {
  const { draws } = await graphics(page)
  if (hardware) expect(draws, 'WebGL draw calls').toBeGreaterThan(0)
  else expect(draws, 'WebGL draw calls').toBe(0)
}

/* Whether the field draws over `ms`: its WebGL draw calls and its 2D paints
   (tests/field.mjs), and whether its frame changed. */
async function drawing(page: Page, ms = 1200) {
  const before = { counts: await graphics(page), frame: await drawn(page) }
  await page.waitForTimeout(ms)
  const after = { counts: await graphics(page), frame: await drawn(page) }
  const calls = (counts: typeof after.counts) => counts.draws + counts.paints
  return { calls: calls(after.counts) - calls(before.counts), moved: after.frame.print !== before.frame.print, lit: after.frame.lit }
}

/* The field holds a frame with ink in it, and draws nothing. A frame drawn
   just before is let land first. */
async function expectHeld(page: Page, where: string) {
  await page.waitForTimeout(400)
  const { calls, moved, lit } = await drawing(page)
  expect(lit, `${where}: the frame has ink`).toBeGreaterThan(0)
  expect(moved, `${where}: the frame holds`).toBe(false)
  expect(calls, `${where}: draw calls and paints`).toBe(0)
}

async function expectDrifting(page: Page, where: string) {
  await expect.poll(async () => {
    const { calls, moved } = await drawing(page, 600)
    return calls > 0 && moved
  }, `${where}: drifting`).toBe(true)
}

/* From the link home, Tab past the rest of the header: the next stop. */
async function tabPastNavigation(page: Page) {
  await page.getByRole('navigation', { name: 'Primary navigation' }).getByRole('link', { name: siteName, exact: true }).focus()
  for (let step = 0; step < 12 && await page.evaluate(() => Boolean(document.activeElement?.closest('.site-header'))); step += 1) {
    await page.keyboard.press('Tab')
  }
}

const pauseButton = (page: Page) => page.getByRole('button', { name: 'Pause background animation' })
const playButton = (page: Page) => page.getByRole('button', { name: 'Play background animation' })
const fieldButton = (page: Page) => page.getByRole('button', { name: /background animation$/ })

/* Every error and warning the page reports. The site's analytics are not
   reachable from the tests: they are answered with an empty script, so that
   nothing but the page's own failures is reported. SwiftShader's notes on
   its own speed (a "GL Driver Message" of type Performance) are not the
   page's. */
async function watchErrors(page: Page, baseURL: string) {
  const origin = new URL(baseURL).origin
  await page.route((url) => url.origin !== origin || url.pathname.startsWith('/_vercel/'), (route) => route.fulfill({ contentType: 'text/javascript', body: '' }))
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (!['error', 'warning'].includes(message.type())) return
    if (/GL Driver Message \(OpenGL, Performance/.test(message.text())) return
    errors.push(message.text())
  })
  return errors
}

function pixel(image: ReturnType<typeof decodePng>, x: number, y: number) {
  const index = (Math.round(y) * image.width + Math.round(x)) * 4
  return [...image.pixels.slice(index, index + 3)]
}

const tone = (page: Page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor).then((value) => parseCssColor(value).slice(0, 3))

/* The page as drawn: the flat tone, never lighter, and darker by at most
   `shade` levels. In dark the soft shade under a sheet reaches about 30px
   past its side and darkens the page beside it by a few levels. */
function expectPage(drawn: number[], page_: number[], shade: number, where: string) {
  const below = drawn.map((channel, index) => page_[index] - channel)
  expect(Math.min(...below), `${drawn} on ${where} is no lighter than the page`).toBeGreaterThanOrEqual(0)
  expect(Math.max(...below), `${drawn} on ${where} is the page`).toBeLessThanOrEqual(shade)
}

/* Every element and pseudo-element whose backdrop is filtered. */
function frosted(page: Page) {
  return page.evaluate(() => [...document.querySelectorAll('*')].flatMap((element) =>
    [null, '::before', '::after', '::backdrop']
      .filter((pseudo) => getComputedStyle(element, pseudo).backdropFilter !== 'none')
      .map((pseudo) => `${element.tagName.toLowerCase()}.${[...element.classList].join('.')}${pseudo ?? ''}`),
  ))
}

for (const [width, height] of [[1440, 900], [390, 844]] as const) {
  test(`only the listing fetches the field's code and draws the field, and no page credits a photograph, at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    const requested: string[] = []
    page.on('request', (request) => requested.push(new URL(request.url()).pathname))
    const photographs = () => requested.filter((path) => path.startsWith('/images/site/'))
    const code = () => requested.filter((path) => fieldCode.test(path))

    for (const path of [...elsewhere, '/404.html']) {
      requested.length = 0
      await arrive(page, path)
      await page.waitForTimeout(200)
      expect(photographs(), path).toEqual([])
      expect(code(), path).toEqual([])
      await expect(page.locator('.listing-field'), path).toHaveCount(0)
      await expect(page.locator('canvas'), path).toHaveCount(0)
      await expect(fieldButton(page), path).toHaveCount(0)
      await expect(page.locator('footer.site-footer'), path).toHaveCount(1)
      await expect(page.locator('.backdrop-credit'), path).toHaveCount(0)
    }

    requested.length = 0
    await arrive(page, '/')
    await expect(page.locator('.listing-field canvas')).toHaveCount(1)
    await expect(page.locator('canvas')).toHaveCount(1)
    await expect(fieldButton(page)).toHaveCount(1)
    expect(code()).toHaveLength(1)
    expect(photographs()).toEqual([])
    await expect(page.locator('.backdrop-credit')).toHaveCount(0)

    // A pill leads to a hub on the same listing: the field stays, and so does
    // All's way back.
    const pills = page.getByRole('group', { name: 'Category quick filters' })
    await pills.getByRole('link', { name: /^Intune\b/ }).click()
    await expect(page).toHaveURL(/\/topics\/intune$/)
    await expect(page.locator('canvas')).toHaveCount(1)
    requested.length = 0
    await arrive(page, '/topics/intune')
    await expect(page.locator('.listing-field canvas')).toHaveCount(1)
    expect(code()).toHaveLength(1)
    await pills.getByRole('link', { name: /^All\b/ }).click()
    await expect(page).toHaveURL(/\/$/)
    await expect(page.locator('.listing-field canvas')).toHaveCount(1)
    await expect(page.locator('.backdrop-credit')).toHaveCount(0)
  })
}

for (const [renderer, hardware, width] of paths) {
  /*
    Leaving the listing takes the field down: its canvas leaves the page and
    a WebGL context of its own is lost, so the browser's cap on live contexts
    (16 in Chrome) is never reached. Coming back mounts one field again.
    Nothing on the way reports an error or a warning.
  */
  test(`leaving the listing takes the field down, and twenty round trips to a post leave one canvas and no more live contexts, on the ${renderer} path`, async ({ browser, baseURL }) => {
    test.setTimeout(120_000)
    const context = await open(browser, baseURL!, 'dark', width, 900, { hardware })
    const page = await context.newPage()
    const errors = await watchErrors(page, baseURL!)
    await arrive(page, '/')
    const first = await graphics(page)
    expect(first.live, 'live WebGL contexts once the field is up').toBeLessThanOrEqual(2)

    for (let trip = 1; trip <= 20; trip += 1) {
      await page.locator('.post-card--featured .post-card-link').click()
      await expect(page.locator('.post-frame'), `trip ${trip}`).toBeVisible()
      await expect(page.locator('canvas'), `on the post, trip ${trip}`).toHaveCount(0)
      await page.goBack()
      await expect(page.locator(ready['/']), `trip ${trip}`).toBeVisible()
      await expect(page.locator('canvas'), `home again, trip ${trip}`).toHaveCount(1)
      expect((await graphics(page)).live, `live WebGL contexts, trip ${trip}`).toBeLessThanOrEqual(first.live)
    }
    await expect.poll(async () => (await drawn(page)).lit, 'the field draws again').toBeGreaterThan(0)

    // By a pill to a hub, the field stays; by the bar to the about page, it goes.
    await page.getByRole('group', { name: 'Category quick filters' }).getByRole('link', { name: /^Intune\b/ }).click()
    await expect(page.locator(ready['/topics/intune'])).toBeVisible()
    await expect(page.locator('.listing-field canvas')).toHaveCount(1)
    await page.getByRole('navigation', { name: 'Primary navigation' }).getByRole('link', { name: 'About' }).click()
    await expect(page.locator(ready['/about'])).toBeVisible()
    await expect(page.locator('canvas')).toHaveCount(0)

    expect((await graphics(page)).live, 'live WebGL contexts after the round trips').toBeLessThanOrEqual(first.live)
    await expectRenderer(page, hardware)
    expect(errors).toEqual([])
    await context.close()
  })

  /*
    Reduced motion asks for a still frame: it is drawn, and stays. The field
    otherwise drifts, and stops drawing once scrolled out of view.
  */
  test(`the field drifts, holds a still frame under reduced motion, and stops drawing out of view, on the ${renderer} path`, async ({ browser, baseURL }) => {
    test.setTimeout(60_000)
    const still = await open(browser, baseURL!, 'dark', width, 900, { hardware, reducedMotion: 'reduce' })
    let page = await still.newPage()
    await arrive(page, '/')
    const frame = await drawn(page)
    expect(frame.lit, 'a frame is drawn').toBeGreaterThan(0)
    await page.waitForTimeout(1000)
    expect(await drawn(page), 'a still frame').toEqual(frame)
    // Motion asked for again, it drifts.
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await expect.poll(async () => (await drawn(page)).print, 'drifting once motion is allowed').not.toBe(frame.print)
    await expectRenderer(page, hardware)
    await still.close()

    const moving = await open(browser, baseURL!, 'dark', width, 900, { hardware })
    page = await moving.newPage()
    await arrive(page, '/')
    const start = await drawn(page)
    await expect.poll(async () => (await drawn(page)).print, 'drifting').not.toBe(start.print)

    const bottom = await page.locator('.listing-field').evaluate((band) => band.getBoundingClientRect().bottom)
    await page.evaluate((y) => window.scrollTo(0, y), bottom + 300)
    await page.waitForTimeout(500)
    const away = { frame: await drawn(page), draws: (await graphics(page)).draws }
    await page.waitForTimeout(1200)
    expect(await drawn(page), 'out of view, the frame stays').toEqual(away.frame)
    expect((await graphics(page)).draws, 'out of view, no WebGL draw calls').toBe(away.draws)

    await page.evaluate(() => window.scrollTo(0, 0))
    await expect.poll(async () => (await drawn(page)).print, 'drifting again in view').not.toBe(away.frame.print)
    await moving.close()
  })

  /*
    The band's button pauses the field and plays it again (WCAG 2.2.2). The
    keyboard reaches it after the navigation, and the content after it.
    Paused, the field holds the frame it shows and stops drawing; through a
    resize and a change of scheme it keeps a frame, inked in the new scheme's
    --sprout, and still draws nothing more. Played, it drifts again.
  */
  test(`the band's button pauses the field on its frame and plays it again, on the ${renderer} path`, async ({ browser, baseURL }) => {
    test.setTimeout(60_000)
    const context = await open(browser, baseURL!, 'dark', width, 900, { hardware })
    const page = await context.newPage()
    await arrive(page, '/')
    await expectDrifting(page, 'on arrival')

    await tabPastNavigation(page)
    await expect(pauseButton(page)).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(playButton(page)).toBeFocused()
    await expectHeld(page, 'paused')

    await page.setViewportSize({ width: width - 160, height: 900 })
    await expectHeld(page, 'paused, after a resize')
    await page.emulateMedia({ colorScheme: 'light' })
    const token = await page.evaluate(() => {
      const hex = getComputedStyle(document.documentElement).getPropertyValue('--sprout').trim()
      return [1, 3, 5].map((start) => Number.parseInt(hex.slice(start, start + 2), 16))
    })
    await expect.poll(async () => {
      const { ink } = await drawn(page)
      return Math.max(...ink.map((channel, index) => Math.abs(channel - token[index])))
    }, `paused, the ink in light against --sprout ${token}`).toBeLessThanOrEqual(3)
    await expectHeld(page, 'paused, after a change of scheme')

    await page.keyboard.press('Space')
    await expect(pauseButton(page)).toBeFocused()
    await expectDrifting(page, 'played')
    await page.keyboard.press('Tab')
    expect(await page.evaluate(() => Boolean(document.activeElement?.closest('main'))), 'the next stop is in the content').toBe(true)
    await expectRenderer(page, hardware)
    await context.close()
  })

  /*
    The field's ink is the --sprout token of the scheme in force, read again
    when the scheme changes while the page is open.
  */
  test(`the field draws in the --sprout token and follows the scheme as it changes, on the ${renderer} path`, async ({ browser, baseURL }) => {
    const context = await open(browser, baseURL!, 'dark', width, 900, { hardware })
    const page = await context.newPage()
    await arrive(page, '/')
    for (const colorScheme of ['dark', 'light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme })
      const token = await page.evaluate(() => {
        const hex = getComputedStyle(document.documentElement).getPropertyValue('--sprout').trim()
        return [1, 3, 5].map((start) => Number.parseInt(hex.slice(start, start + 2), 16))
      })
      await expect.poll(async () => {
        const { ink } = await drawn(page)
        return Math.max(...ink.map((channel, index) => Math.abs(channel - token[index])))
      }, `the ink in ${colorScheme} against --sprout ${token}`).toBeLessThanOrEqual(3)
    }
    await expectRenderer(page, hardware)
    await context.close()
  })
}

for (const [renderer, hardware] of renderers) {
  /*
    The reader's choice holds: paused, the field comes back still after a
    reload, after a post and back, and on a hub; played again, it drifts
    after a reload. Under reduced motion the field starts still and the
    button offers to play it; played, it stays playing after a reload.
    Paused again there, the choice matches the system's and is not kept, so
    the field follows the system as it changes.
  */
  test(`the reader's choice holds across a reload and a navigation, and the field starts still under reduced motion, on the ${renderer} path`, async ({ browser, baseURL }) => {
    test.setTimeout(90_000)
    const moving = await open(browser, baseURL!, 'dark', 1440, 900, { hardware })
    let page = await moving.newPage()
    await arrive(page, '/')
    await pauseButton(page).click()
    await expectHeld(page, 'paused')
    await page.reload()
    await arrive(page, '/')
    await expect(playButton(page), 'after a reload').toBeVisible()
    await expectHeld(page, 'after a reload')
    await page.locator('.post-card--featured .post-card-link').click()
    await expect(page.locator('.post-frame')).toBeVisible()
    await expect(fieldButton(page), 'on a post').toHaveCount(0)
    await page.goBack()
    await arrive(page, '/')
    await expect(playButton(page), 'back from a post').toBeVisible()
    await expectHeld(page, 'back from a post')
    await page.getByRole('group', { name: 'Category quick filters' }).getByRole('link', { name: /^Intune\b/ }).click()
    await expect(page.locator(ready['/topics/intune'])).toBeVisible()
    await expect(playButton(page), 'on a hub').toBeVisible()
    await expectHeld(page, 'on a hub')
    await playButton(page).click()
    await expectDrifting(page, 'played')
    await page.reload()
    await arrive(page, '/topics/intune')
    await expect(pauseButton(page), 'played, after a reload').toBeVisible()
    await expectDrifting(page, 'played, after a reload')
    await expectRenderer(page, hardware)
    await moving.close()

    const still = await open(browser, baseURL!, 'dark', 1440, 900, { hardware, reducedMotion: 'reduce' })
    page = await still.newPage()
    await arrive(page, '/')
    await expect(playButton(page), 'under reduced motion').toBeVisible()
    await expectHeld(page, 'under reduced motion')
    await playButton(page).click()
    await expectDrifting(page, 'played under reduced motion')
    await page.reload()
    await arrive(page, '/')
    await expect(pauseButton(page), 'played under reduced motion, after a reload').toBeVisible()
    await expectDrifting(page, 'played under reduced motion, after a reload')
    await pauseButton(page).click()
    await expectHeld(page, 'paused under reduced motion')
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await expect(pauseButton(page), 'the system allows motion again').toBeVisible()
    await expectDrifting(page, 'the system allows motion again')
    await expectRenderer(page, hardware)
    await still.close()
  })

  /*
    A choice lasts only until the system's setting changes: played under
    reduced motion, then the system allows motion and asks for stillness
    again, the field goes still and the old "play" is no longer kept.
  */
  test(`a change in the system's setting ends the reader's choice, on the ${renderer} path`, async ({ browser, baseURL }) => {
    test.setTimeout(60_000)
    const context = await open(browser, baseURL!, 'dark', 1440, 900, { hardware, reducedMotion: 'reduce' })
    const page = await context.newPage()
    await arrive(page, '/')
    await playButton(page).click()
    await expectDrifting(page, 'played under reduced motion')
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await expect(pauseButton(page), 'the system allows motion').toBeVisible()
    await expectDrifting(page, 'the system allows motion')
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await expect(playButton(page), 'reduced motion again').toBeVisible()
    await expectHeld(page, 'reduced motion again')
    expect(await page.evaluate(() => localStorage.getItem('listing-field-motion')), 'no choice is kept').toBeNull()
    await page.reload()
    await arrive(page, '/')
    await expect(playButton(page), 'reduced motion again, after a reload').toBeVisible()
    await expectHeld(page, 'reduced motion again, after a reload')
    await expectRenderer(page, hardware)
    await context.close()
  })
}

/*
  The band lies under the page, so the pointer reaches the field through the
  shell, which passes its moves on: the cells round a pointer resting on the
  band light up (the lantern), and cells far from it do not change. Read on
  the still frame drawn under reduced motion, so the drift does not move them.
*/
test('a pointer resting on the band lights the field\'s cells round it', async ({ browser, baseURL }) => {
  const context = await open(browser, baseURL!, 'dark', 1440, 900, { hardware: true, reducedMotion: 'reduce' })
  const page = await context.newPage()
  await arrive(page, '/')
  const resting = { x: 1320, y: 200 }
  const far = { x: 80, y: 200 }
  const before = decodePng(await page.screenshot({ type: 'png' }))
  await page.mouse.move(resting.x - 40, resting.y)
  await page.mouse.move(resting.x, resting.y, { steps: 8 })
  await page.waitForTimeout(800)
  const after = decodePng(await page.screenshot({ type: 'png' }))
  expect(maxChannelDelta(before, after, resting, 48), 'the cells round the pointer').toBeGreaterThan(60)
  expect(maxChannelDelta(before, after, far, 48), 'cells far from the pointer').toBe(0)
  await expectRenderer(page, true)
  await context.close()
})

/*
  A listing left before the field's code arrives never mounts it, and the
  field mounts when the listing is back.
*/
test('a listing left before the field\'s code arrives does not mount the field', async ({ page }) => {
  let release = () => {}
  const held = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route(fieldCode, async (route) => {
    await held
    await route.continue()
  })
  const asked = page.waitForRequest(fieldCode, { timeout: 10_000 })
  await page.goto('/')
  await expect(page.locator(ready['/'])).toBeVisible()
  await asked
  await expect(fieldButton(page), 'the button, before the field').toHaveCount(0)
  await page.locator('.post-card--featured .post-card-link').click()
  await expect(page.locator(ready[post])).toBeVisible()
  const answered = page.waitForResponse(fieldCode)
  release()
  await answered
  await page.waitForTimeout(500)
  await expect(page.locator('.listing-field')).toHaveCount(0)
  await expect(page.locator('canvas')).toHaveCount(0)

  await page.goBack()
  await expect(page.locator('.listing-field canvas')).toHaveCount(1)
  await expect(fieldButton(page)).toHaveCount(1)
})

/* The built pages carry the band empty and no button: the button comes with
   the field, after hydration. */
test('the built listing carries the band but not its button', async ({ request }) => {
  for (const path of banded) {
    const html = await (await request.get(path)).text()
    expect(html, path).toContain('class="listing-field"')
    expect(html, path).not.toContain('background animation')
  }
})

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
    test(`the home band shows the field, fades into the page tone and scrolls away at ${width}px in ${scheme}`, async ({ browser, baseURL }) => {
      const context = await open(browser, baseURL!, scheme, width, height)
      const page = await context.newPage()
      await arrive(page, '/')
      const page_ = await tone(page)
      const read = await page.evaluate(() => {
        const box = (selector: string) => document.querySelector(selector)!.getBoundingClientRect()
        return { band: box('.listing-field').toJSON(), bar: box('.topbar').toJSON(), sheet: box('.post-sheet').toJSON() }
      })
      // A band at the top of the page, shorter than the window: not a backdrop.
      expect(read.band.top).toBe(0)
      expect(read.band.bottom).toBeLessThan(height - 48)

      // With the bar and the page's content hidden, the band's upper part is
      // the field: a share of its pixels are ink, well off the page's tone.
      const hidden = await page.addStyleTag({ content: '.site-header, main, .site-footer { visibility: hidden !important }' })
      const bare = decodePng(await page.screenshot({ type: 'png' }))
      await hidden.evaluate((style) => style.remove())
      let inked = 0
      let counted = 0
      for (let y = 0; y < read.band.bottom * 0.6; y += 2) {
        for (let x = 0; x < width; x += 2) {
          counted += 1
          if (Math.max(...pixel(bare, x, y).map((channel, index) => Math.abs(channel - page_[index]))) > 24) inked += 1
        }
      }
      const share = inked / counted
      test.info().annotations.push({ type: 'ink', description: share.toFixed(3) })
      expect(share, 'the share of the band\'s upper part in ink').toBeGreaterThan(SHARE[width])

      // In the margin beside the sheet: the tone at the band's foot and below it.
      const x = 3
      const image = decodePng(await page.screenshot({ type: 'png' }))
      const foot = pixel(image, x, read.band.bottom - 1)
      expect(Math.max(...foot.map((channel, index) => Math.abs(channel - page_[index]))), `the band's foot ${foot}`).toBeLessThanOrEqual(3)
      // On a phone the margin is within reach of the sheet's shade in dark.
      const reach = scheme === 'dark' && read.sheet.left - x < 32 ? 3 : 0
      expectPage(pixel(image, x, read.band.bottom + 24), page_, reach, 'the margin under the band')

      // It belongs to the top of the page: scrolled past, the margin is flat.
      await page.evaluate((bottom) => window.scrollTo(0, bottom + 40), read.band.bottom)
      await page.waitForTimeout(100)
      const scrolled = decodePng(await page.screenshot({ type: 'png' }))
      for (const y of [read.bar.bottom + 40, height / 2, height - 24]) {
        expectPage(pixel(scrolled, x, y), page_, reach, `y ${y} after scrolling`)
      }
      await context.close()
    })
  }

  /*
    The page around every sheet is the flat tone, and the sheet stands apart
    from it. Its fill alone is about 1.22:1 against the tone in dark; the 1px
    edge each dark sheet carries lifts its outline to about 1.5:1, and a soft
    shade under it darkens the page just below. The floors below sit just
    under those values, so a page tone or sheet colour that drifts toward the
    other fails here. Light paper stands apart by its colour alone.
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
            band: document.querySelector('.listing-field')?.getBoundingClientRect().bottom ?? 0,
          }
        }, sheets)
        const fill = parseCssColor(read.fill).slice(0, 3)
        const y = Math.min(Math.max(read.box.top + read.radius + 24, read.band + 8), read.box.bottom - read.radius - 8, height - 24)
        const image = decodePng(await page.screenshot({ type: 'png' }))
        const left = Math.ceil(read.box.left)
        const where = `${path} at ${width}, y ${Math.round(y)}`
        expectPage(pixel(image, left - 3, y), page_, scheme === 'dark' ? 3 : 0, `the page beside the sheet on ${where}`)
        expect(contrastRatio(fill, page_), `fill against the page on ${where}`).toBeGreaterThanOrEqual(1.08)
        if (scheme === 'dark') {
          const edge = pixel(image, left, y)
          expect(contrastRatio(edge, page_), `edge ${edge} against the page on ${where}`).toBeGreaterThanOrEqual(1.45)
          expect(contrastRatio(fill, page_), `fill against the page on ${where}`).toBeGreaterThanOrEqual(1.2)
        }

        // Just under the middle of the sheet's foot: in dark a soft shade
        // lifts the sheet off the page; light paper casts none.
        const foot = await page.evaluate((selector) => {
          const box = document.querySelector(selector)!.getBoundingClientRect()
          window.scrollBy(0, box.bottom - innerHeight / 2)
          const moved = document.querySelector(selector)!.getBoundingClientRect()
          return { x: (moved.left + moved.right) / 2, y: moved.bottom + 6 }
        }, sheets)
        const under = pixel(decodePng(await page.screenshot({ type: 'png' })), foot.x, foot.y)
        const shade = under.map((channel, index) => page_[index] - channel)
        const below = `${under} under the sheet on ${path} at ${width}`
        expect(Math.min(...shade), `${below} is no lighter than the page`).toBeGreaterThanOrEqual(0)
        if (scheme === 'dark') expect(Math.max(...shade), `${below} is in shade`).toBeGreaterThanOrEqual(2)
        else expect(under, `${below} is the page`).toEqual(page_)
      }
      await context.close()
    }
  })

  // A listing's segments meet at a hairline drawn on the sheet: nothing
  // behind the sheet, the field or the page, shows through the seam.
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

test('on a phone the listing\'s hero sits on the band below the bar, and a page without it keeps no empty strip', async ({ page }) => {
  for (const [width, height] of [[390, 844], [320, 740]] as const) {
    await page.setViewportSize({ width, height })
    const read = async (path: string) => {
      await page.goto(path)
      await page.locator(ready[path]).first().waitFor()
      return page.evaluate(() => {
        const box = (selector: string) => document.querySelector(selector)?.getBoundingClientRect().toJSON()
        return { bar: box('.topbar'), hero: box('.listing-hero'), tagline: box('.site-tagline'), band: box('.listing-field') }
      })
    }
    for (const path of banded) {
      const { bar, hero, tagline, band } = await read(path)
      expect(hero.top - bar.bottom, `${path} at ${width}`).toBeGreaterThanOrEqual(40)
      expect(tagline.bottom, `${path} at ${width}`).toBeLessThanOrEqual(band.bottom)
    }
    const { bar, tagline } = await read('/topics')
    expect(tagline.top - bar.bottom, `/topics at ${width}`).toBeLessThan(40)
  }
})

/*
  The home page opens with the site's name, its one h1, in display type on
  the band, and the tagline under it, both above the sheet.
*/
test('the home page\'s heading is the site\'s name, set on the band with the tagline under it', async ({ page }) => {
  for (const [width, height] of [[1440, 900], [390, 844], [320, 740]] as const) {
    await page.setViewportSize({ width, height })
    await arrive(page, '/')
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
    await expect(page.getByRole('main').getByRole('heading', { level: 1 })).toHaveText(siteName)
    const read = await page.evaluate(() => {
      const element = (selector: string) => document.querySelector(selector)!
      const box = (selector: string) => element(selector).getBoundingClientRect().toJSON()
      const size = (selector: string) => Number.parseFloat(getComputedStyle(element(selector)).fontSize)
      return {
        bar: box('.topbar'), band: box('.listing-field'), sheet: box('.post-sheet'),
        name: box('main h1'), tagline: box('main .site-tagline'),
        nameSize: size('main h1'), taglineSize: size('main .site-tagline'),
        overflow: document.documentElement.scrollWidth - innerWidth,
      }
    })
    const where = `at ${width}`
    expect(read.name.top, where).toBeGreaterThanOrEqual(read.bar.bottom)
    expect(read.tagline.top, where).toBeGreaterThanOrEqual(read.name.bottom)
    expect(read.tagline.bottom, where).toBeLessThanOrEqual(Math.min(read.sheet.top, read.band.bottom))
    expect(read.nameSize, where).toBeGreaterThanOrEqual(2 * read.taglineSize)
    expect(read.overflow, where).toBeLessThanOrEqual(0)
  }
})

/* Where the site's name is painted on the first screen: in the top bar's
   header, in the page's main, or elsewhere. */
function paintedNames(page: Page) {
  return page.evaluate((name) => [...document.querySelectorAll('body *')]
    .filter((element) => [...element.childNodes].some((node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim() === name))
    .filter((element) => element.getBoundingClientRect().top < innerHeight)
    .filter((element) => element.checkVisibility({ opacityProperty: true, visibilityProperty: true }))
    .map((element) => element.closest('header') ? 'header' : element.closest('main') ? 'main' : 'elsewhere'), siteName)
}

/*
  On the home page the hero carries the name, so the top bar does not paint
  its wordmark. The mark stays, and so does the link home, with the name as
  its accessible name. Focused from the keyboard, the link shows the name.
*/
test('on the home page the name is painted once, in the hero, and the bar keeps its named link home', async ({ page }) => {
  for (const [width, height] of [[1440, 900], [390, 844], [320, 740]] as const) {
    await page.setViewportSize({ width, height })
    await arrive(page, '/')
    expect(await paintedNames(page), `at ${width}`).toEqual(['main'])
    const nav = page.getByRole('navigation', { name: 'Primary navigation' })
    const home = nav.getByRole('link', { name: siteName, exact: true })
    await expect(home).toHaveAttribute('href', '/')
    expect(await nav.locator('.brand-prompt').evaluate((mark) => mark.checkVisibility({ opacityProperty: true })), `the mark at ${width}`).toBe(true)

    await page.keyboard.press('Tab')
    await page.keyboard.press('Tab')
    await expect(home).toBeFocused()
    expect(await paintedNames(page), `focused at ${width}`).toEqual(['header', 'main'])
  }
})

/*
  On a hub the topic's own h1 leads. The hero is the tagline alone, on the
  line it holds on the home page. The name's line stays, empty, so the
  tagline and the pills under it do not move when a pill is pressed. The
  name is in the bar.
*/
test('a hub\'s hero is the tagline alone, on its home-page line, and the topic\'s heading leads', async ({ page }) => {
  for (const [width, height] of [[1440, 900], [1024, 800], [390, 844], [320, 740]] as const) {
    await page.setViewportSize({ width, height })
    await arrive(page, '/')
    const tagline = () => page.locator('main .site-tagline').evaluate((element) => element.getBoundingClientRect().toJSON())
    const home = await tagline()
    expect(await paintedNames(page), `home at ${width}`).toEqual(['main'])

    await page.getByRole('group', { name: 'Category quick filters' }).getByRole('link', { name: /^Intune\b/ }).click()
    await expect(page).toHaveURL(/\/topics\/intune$/)
    await expect(page.locator('.topic-intro')).toBeVisible()
    expect(await paintedNames(page), `hub at ${width}`).toEqual(['header'])
    await expect(page.getByRole('main').getByText(siteName, { exact: true })).toBeHidden()
    const hub = await tagline()
    for (const key of ['x', 'y', 'width', 'height'] as const) {
      expect(Math.abs(hub[key] - home[key]), `tagline ${key} at ${width}: ${home[key]} -> ${hub[key]}`).toBeLessThanOrEqual(1)
    }

    // The page's one h1 is the topic's: its first heading, and nothing in
    // the page's main is set larger.
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
    await expect(page.getByRole('main').getByRole('heading', { level: 1 })).toHaveText('Intune')
    const read = await page.evaluate(() => {
      const size = (element: Element) => Number.parseFloat(getComputedStyle(element).fontSize)
      const painted = [...document.querySelectorAll('main *')]
        .filter((element) => [...element.childNodes].some((node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim()))
        .filter((element) => element.checkVisibility({ opacityProperty: true, visibilityProperty: true }))
      return {
        first: document.querySelector('main :is(h1, h2, h3, h4)')!.tagName,
        heading: size(document.querySelector('main h1')!),
        largest: Math.max(...painted.map(size)),
      }
    })
    expect(read.first, `at ${width}`).toBe('H1')
    expect(read.largest, `at ${width}`).toBe(read.heading)
  }
})

/*
  The bar is the same on every page: whether its wordmark is painted or not,
  the mark, the wordmark's place and the links beside it do not move.
*/
test('the top bar holds still between the home page, a hub and a post', async ({ page }) => {
  for (const [width, height] of [[1440, 900], [390, 844], [320, 740]] as const) {
    await page.setViewportSize({ width, height })
    const bars: Record<string, Record<string, number[]>> = {}
    for (const path of ['/', '/topics/intune', post]) {
      await arrive(page, path)
      bars[path] = await page.evaluate(() => Object.fromEntries(
        ['.topbar', '.brand-link', '.brand-prompt', '.brand-name', '.nav-toggle', '#primary-menu a']
          .flatMap((selector) => [...document.querySelectorAll(selector)].map((element, index) => {
            const box = element.getBoundingClientRect()
            return [`${selector} ${index}`, [box.x, box.y, box.width, box.height]]
          })),
      ))
    }
    for (const path of ['/topics/intune', post]) {
      for (const [element, box] of Object.entries(bars['/'])) {
        const other = bars[path][element]
        expect(other, `${element} on ${path} at ${width}`).toBeDefined()
        for (const [index, value] of box.entries()) {
          expect(Math.abs(other[index] - value), `${element} on ${path} at ${width}: ${box} -> ${other}`).toBeLessThanOrEqual(1)
        }
      }
    }
  }
})

/*
  The band's button over the field, in each scheme at 1440 and 390px: its
  mark against what lies under it, idle and hovered, and its focus ring
  against the colours on either side of it, each at 3:1 or more (WCAG
  1.4.11). Read on the WebGL path, where a pointer on the button lights the
  field's cells round it.
*/
for (const scheme of ['dark', 'light'] as const) {
  test(`the band's button reads at 3:1 over the field, idle, hovered and focused, in ${scheme}`, async ({ browser, baseURL }) => {
    test.setTimeout(60_000)
    const readings: string[] = []
    for (const [width, height] of [[1440, 900], [390, 844]] as const) {
      const context = await open(browser, baseURL!, scheme, width, height, { hardware: true })
      const page = await context.newPage()
      await arrive(page, '/')
      const button = pauseButton(page)
      const mark = async (state: string) => {
        const reading = await measureText(page, '.listing-field__toggle svg')
        readings.push(`${width} ${state} ${reading.ratio.toFixed(2)}`)
        expect(reading.ratio, `the mark ${state} at ${width} on rgb(${reading.background.join(',')})`).toBeGreaterThanOrEqual(3)
      }
      await mark('idle')
      await button.hover()
      await page.waitForTimeout(600)
      await mark('hovered')

      await page.mouse.move(width / 2, height - 1)
      await tabPastNavigation(page)
      await expect(button).toBeFocused()
      await page.waitForTimeout(300)
      const ring = await button.evaluate((element) => {
        const box = element.getBoundingClientRect()
        const style = getComputedStyle(element)
        return {
          x: box.x + box.width / 2, y: box.y + box.height / 2, radius: box.width / 2,
          offset: Number.parseFloat(style.outlineOffset), width: Number.parseFloat(style.outlineWidth), color: style.outlineColor,
        }
      })
      const image = decodePng(await page.screenshot({ type: 'png' }))
      const ink = parseCssColor(ring.color).slice(0, 3)
      const outer = ring.radius + ring.offset + ring.width
      for (const [side, from, to] of [['inside', ring.radius + 0.5, ring.radius + ring.offset - 0.5], ['outside', outer + 0.5, outer + 1.5]] as const) {
        let worst = Infinity
        for (let y = Math.floor(ring.y - to); y <= Math.ceil(ring.y + to); y += 1) {
          for (let x = Math.floor(ring.x - to); x <= Math.ceil(ring.x + to); x += 1) {
            const distance = Math.hypot(x + 0.5 - ring.x, y + 0.5 - ring.y)
            if (distance >= from && distance <= to) worst = Math.min(worst, contrastRatio(ink, pixel(image, x, y)))
          }
        }
        readings.push(`${width} ring ${side} ${worst.toFixed(2)}`)
        expect(worst, `the focus ring against the colours ${side} it at ${width}`).toBeGreaterThanOrEqual(3)
      }
      await context.close()
    }
    test.info().annotations.push({ type: 'contrast', description: readings.join('; ') })
    console.log(`the band's button, ${scheme}: ${readings.join('; ')}`)
  })
}

/*
  The field runs on behind the hero: it draws under the name's line on the
  home page and on a hub, where the line is kept but not painted. Read from
  the field's canvas, on the still frame drawn under reduced motion, with
  the pointer off the band.
*/
for (const [renderer, hardware] of renderers) {
  test(`the field draws under the hero's name on the home page and on a hub, on the ${renderer} path`, async ({ browser, baseURL }) => {
    const context = await open(browser, baseURL!, 'dark', 1440, 900, { hardware, reducedMotion: 'reduce' })
    const page = await context.newPage()
    for (const path of banded) {
      await arrive(page, path)
      const token = await page.evaluate(() => {
        const hex = getComputedStyle(document.documentElement).getPropertyValue('--sprout').trim()
        return [1, 3, 5].map((start) => Number.parseInt(hex.slice(start, start + 2), 16))
      })
      const under = await drawn(page, '.listing-field', 'main .listing-hero__name')
      test.info().annotations.push({ type: 'ink', description: `${path} ${under.share.toFixed(3)}` })
      expect(under.share, `the part of the name's box in ink on ${path}`).toBeGreaterThan(0.02)
      expect(Math.max(...under.ink.map((channel, index) => Math.abs(channel - token[index]))), `the ink ${under.ink} under the name on ${path}`).toBeLessThanOrEqual(3)
    }
    await expectRenderer(page, hardware)
    await context.close()
  })
}

/*
  The hero's type against the worst pixel of the field under it, which its
  halo and scrim hold back. The name, painted on the home page alone, is
  large text (3:1); the tagline is not (4.5:1). Each is read with the
  pointer resting on it, where the field's lantern lights the cells, over
  several frames as the field drifts, and again on the still frame drawn
  under reduced motion. The hub is reached by its pill, as a reader reaches
  it, so the field is the home page's own.

  Read on a phone, where the band is at its least height and the tagline's
  two lines span nearly all of it; at 1024px, where the band is at its full
  height and the hero still starts at the window's edge; and at 1440px,
  where the column, and the hero in it, stands in from the edge. More
  contrast changes nothing the field or the hero draws (the name and the
  tagline keep their inks, halo and scrim), so it is read once, at 1024px.
*/
type Reading = [label: string, selector: string, floor: number]
const hero: Record<string, Reading[]> = {
  '/': [['name', 'main h1.listing-hero__name', 3], ['tagline', 'main .listing-hero .site-tagline', 4.5]],
  '/topics/intune': [['tagline', 'main .listing-hero .site-tagline', 4.5]],
}

async function readHero(page: Page, path: string, frames: number, readings: string[], where: string, hideOthers = false) {
  for (const [label, selector, floor] of hero[path]) {
    const others = hideOthers ? hero[path].map(([, other]) => other).filter((other) => other !== selector) : []
    const hidden = others.length > 0 ? await page.addStyleTag({ content: `${others.join(', ')} { visibility: hidden !important }` }) : null
    const box = await page.locator(selector).evaluate((element) => element.getBoundingClientRect().toJSON())
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 4 })
    await page.waitForTimeout(300)
    const reading = await measureText(page, selector, { frames, interval: 300 })
    await hidden?.evaluate((style) => style.remove())
    readings.push(`${where} ${path} ${label} ${reading.ratio.toFixed(2)}`)
    expect(reading.ratio, `${label} on ${path} ${where} on rgb(${reading.background.join(',')})`).toBeGreaterThanOrEqual(floor)
  }
}

const heroWidths = [390, 1024, 1440]
for (const [renderer, hardware] of renderers) {
  for (const scheme of ['dark', 'light'] as const) {
    test(`the hero's name and tagline clear AA over the field at 390, 1024 and 1440px, drifting, still and with more contrast, on the ${renderer} path in ${scheme}`, async ({ browser, baseURL }) => {
      test.setTimeout(240_000)
      const readings: string[] = []
      for (const [reducedMotion, contrast, widths] of [
        ['no-preference', 'no-preference', heroWidths],
        ['reduce', 'no-preference', heroWidths],
        ['no-preference', 'more', [1024]],
      ] as const) {
        for (const width of widths) {
          const context = await open(browser, baseURL!, scheme, width, 900, { hardware, reducedMotion, contrast })
          const page = await context.newPage()
          const where = `at ${width}${reducedMotion === 'reduce' ? ', still' : ''}${contrast === 'more' ? ', more contrast' : ''}`
          await arrive(page, '/')
          await readHero(page, '/', reducedMotion === 'reduce' ? 1 : 3, readings, where)
          await page.getByRole('group', { name: 'Category quick filters' }).getByRole('link', { name: /^Intune\b/ }).click()
          await expect(page.locator(ready['/topics/intune'])).toBeVisible()
          await readHero(page, '/topics/intune', reducedMotion === 'reduce' ? 1 : 3, readings, where)
          await expectRenderer(page, hardware)
          await context.close()
        }
      }
      test.info().annotations.push({ type: 'contrast', description: readings.join('; ') })
      console.log(`${renderer}, ${scheme}: ${readings.join('; ')}`)
    })
  }

  /*
    A reader may set a larger font size in the browser. The hero's type grows
    with it, and its halo with the type. The name and the tagline are each
    read with the other hidden: at this size the glyphs of one reach into
    the other's text box.
  */
  test(`with the browser's font size doubled, the hero's name and tagline clear AA over the field in dark and light, on the ${renderer} path`, async ({ browser, baseURL }) => {
    test.setTimeout(180_000)
    const readings: string[] = []
    for (const scheme of ['dark', 'light'] as const) {
      for (const width of [390, 1440]) {
        const context = await open(browser, baseURL!, scheme, width, 900, { hardware })
        const page = await context.newPage()
        // The browser's own font size setting: it sets the root's size and
        // what an em in a media query measures.
        const session = await context.newCDPSession(page)
        await session.send('Page.setFontSizes', { fontSizes: { standard: 32, fixed: 26 } })
        for (const path of banded) {
          await arrive(page, path)
          expect(await page.evaluate(() => getComputedStyle(document.documentElement).fontSize)).toBe('32px')
          await readHero(page, path, 3, readings, `${scheme} at ${width}`, true)
        }
        await expectRenderer(page, hardware)
        await context.close()
      }
    }
    test.info().annotations.push({ type: 'contrast', description: readings.join('; ') })
    console.log(`${renderer}, font size doubled: ${readings.join('; ')}`)
  })
}

/*
  The worst the field can do under the hero: every cell lit, in solid ink at
  least as bright (in dark) or as deep (in light) as any cell it draws, with
  the band's fade taken away. The ink is a compositing layer of its own, as
  the field's canvas is; over a layer the scrims let a little more of it
  through than over the page's own paint (about 0.2 off the name's ratio in
  dark). The halo and the scrims alone hold the name at 3:1 and the tagline
  at 4.5:1 over it, at 390, 1024 and 1440px, with the browser's font size
  doubled, and in forced colours, where the lines keep their halo and scrim
  in the system's colours. On a hub the name's line is not painted, and the
  ink shows there untouched. The canvas is hidden, so one path is read.
*/
const fullInk = { dark: [160, 244, 185], light: [35, 115, 71] }
for (const scheme of ['dark', 'light'] as const) {
  test(`over solid ink, the hero's name and tagline clear AA in ${scheme}, and a hub's unpainted name leaves the ink untouched`, async ({ browser, baseURL }) => {
    test.setTimeout(180_000)
    const ink = fullInk[scheme]
    const readings: string[] = []
    for (const [width, font, forcedColors] of [
      [390, 16, 'none'], [1024, 16, 'none'], [1440, 16, 'none'],
      [390, 32, 'none'], [1440, 32, 'none'],
      [1024, 16, 'active'],
    ] as const) {
      const context = await open(browser, baseURL!, scheme, width, 900, { reducedMotion: 'reduce', forcedColors })
      const page = await context.newPage()
      if (font !== 16) {
        const session = await context.newCDPSession(page)
        await session.send('Page.setFontSizes', { fontSizes: { standard: font, fixed: 26 } })
      }
      const where = `at ${width}${font !== 16 ? ', font size doubled' : ''}${forcedColors === 'active' ? ', forced colours' : ''}`
      for (const path of banded) {
        await arrive(page, path)
        await page.addStyleTag({ content: `.listing-field canvas { visibility: hidden !important }
          .listing-field { background: rgb(${ink}) !important; -webkit-mask-image: none !important; mask-image: none !important; forced-color-adjust: none !important; will-change: transform }` })
        await readHero(page, path, 1, readings, where, font !== 16)
        if (path === '/') continue
        // The upper half of the name's line, clear of the tagline's scrim.
        const box = await page.locator('main .listing-hero__name').evaluate((element) => element.getBoundingClientRect().toJSON())
        const image = decodePng(await page.screenshot({ type: 'png' }))
        let off = 0
        for (let y = Math.ceil(box.y); y < box.y + box.height / 2; y += 1) {
          for (let x = Math.ceil(box.x); x < Math.floor(box.x + box.width); x += 1) {
            if (Math.max(...pixel(image, x, y).map((channel, index) => Math.abs(channel - ink[index]))) > 2) off += 1
          }
        }
        expect(off, `pixels off the ink in the hub's unpainted name ${where}`).toBe(0)
      }
      await context.close()
    }
    test.info().annotations.push({ type: 'contrast', description: readings.join('; ') })
    console.log(`solid ink, ${scheme}: ${readings.join('; ')}`)
  })
}

/*
  /social-card is the site's link-preview card as a page: the listing's
  field in the dark scheme's --sprout, held still whatever the system asks,
  and quieted round the name and tagline, which read on the page's tone.
*/
for (const [renderer, hardware] of renderers) {
  test(`/social-card draws the listing's field, held still round its name and tagline, on the ${renderer} path`, async ({ browser, baseURL }) => {
    const context = await open(browser, baseURL!, 'dark', 1200, 630, { hardware })
    const page = await context.newPage()
    await page.goto('/social-card')
    await page.evaluate(() => document.fonts.ready)
    await expect.poll(async () => (await drawn(page, '.social-card-field')).lit, 'the field').toBeGreaterThan(0)
    const frame = await drawn(page, '.social-card-field')
    const sprout = [157, 240, 182]
    expect(Math.max(...frame.ink.map((channel, index) => Math.abs(channel - sprout[index]))), `the ink ${frame.ink} against --sprout`).toBeLessThanOrEqual(3)
    await page.waitForTimeout(1200)
    expect(await drawn(page, '.social-card-field'), 'a still frame').toEqual(frame)
    for (const selector of ['.social-card-brand span', '.social-card-brand h1', '.social-card-panel p']) {
      const text = await measureText(page, selector)
      expect(text.ratio, `${selector} on rgb(${text.background.join(',')})`).toBeGreaterThanOrEqual(4.5)
    }
    await expectRenderer(page, hardware)
    await context.close()
  })
}
