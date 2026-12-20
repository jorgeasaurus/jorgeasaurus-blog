import { expect, test, type Browser, type Page } from '@playwright/test'
import { contrastRatio, decodePng, maxChannelDelta, measureText, parseCssColor } from './contrast.mjs'
import { drawn, graphics, preserveFieldBuffer, toListing, watchGraphics } from './field.mjs'
import { siteName } from '../src/lib/pageMetadata.mjs'

/*
  A drifting field of small green cells fills the window behind every page
  of the site: the post listing (the home page and each topic's hub), every
  post, the other pages the top bar leads to, and the not-found page,
  whatever address it answers. It reaches the window's sides and foot with
  no fade, and stays put as the page scrolls over it. The field's code is
  fetched once the page is up, and the field stays up from one page to the
  next. It holds still under reduced motion and draws in the --sprout token
  of the scheme in force. The sheets are solid and nothing is frosted. The
  listing's hero, the site's name and its tagline, sits on the field with it
  running on behind: each line carries a halo and a scrim of the page's
  tone; every other line of text is on a sheet or a plate.
  /social-card, the link-preview card as a page, is a picture rather than a
  page of the site: it draws its own field, still, and the site's is not
  laid behind it.

  The field is drawn with WebGL2 where the browser has hardware graphics, and
  on a 2D canvas where it does not (tests/field.mjs): what it draws is checked
  on both paths.
*/

const post = '/powershell-try-catch-misses-errors'
const startHere = '/learn-intune-powershell-automation'
const missing = '/no-such-page'
const noTopic = '/topics/no-such-topic'
// Posts that differ in what they hold beyond plain text: many code blocks,
// screenshots, a long outline, a walkthrough on YouTube.
const withCode = '/using-net-methods-in-powershell-with-practical-examples-youll-actually-reuse'
const images = '/bitlocker-startup-pin-after-autopilot'
const long = '/intune-device-queries-to-level-up-your-device-management'
const video = '/microsoft-graph-delegated-vs-application-permissions'
// Each page, and the sheet that shows it has arrived. The preview answers a
// missing path with the home page's HTML until the script draws the page.
const ready: Record<string, string> = {
  '/': '.post-card--featured',
  [post]: '.post-frame',
  '/topics/intune': '.topic-intro',
  [startHere]: '.post-frame',
  '/topics': '.topic-intro',
  '/about': '.about-panel',
  '/projects': '.projects-sheet',
  [missing]: 'main .content-panel',
  [noTopic]: 'main .content-panel',
  '/404.html': 'main .content-panel',
  [withCode]: '.post-frame',
  [images]: '.post-frame',
  [long]: '.post-frame',
  [video]: '.post-frame',
  '/social-card': '.social-card-panel',
}
// The listing, whose hero sits on the field; a page of each kind the field
// lies behind; more posts; and the one page it does not.
const listing = ['/', '/topics/intune']
const fielded = [...listing, startHere, post, '/topics', '/projects', '/about', missing, noTopic, '/404.html']
const posts = [withCode, images, long, video]
const elsewhere = ['/social-card']
const sheets = 'main .post-sheet, main .post-frame, main .about-panel, main .projects-sheet, main .content-panel'
const fieldCode = /\/assets\/listingField-[^/]*\.js$/
const renderers = [['2D', false], ['WebGL', true]] as const
/* The field's paths, by the window they are read in. With WebGL, a field of
   fewer than 1280 x 720 device pixels is drawn on a context the engine
   shares and copied onto a 2D canvas; a larger one gets a WebGL context of
   its own. */
const paths = [['2D', false, 1440, 900], ['WebGL', true, 1024, 768], ['WebGL on its own context', true, 1440, 900]] as const

test.beforeEach(async ({ context, baseURL }) => {
  const localOrigin = new URL(baseURL!).origin
  await context.route((url) => url.origin !== localOrigin, (route) => route.abort())
  await context.route('**/api/subscribe', (route) => route.abort())
  await preserveFieldBuffer(context)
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
  if (path === '/') await toListing(page)
  await page.addStyleTag({ content: '*,*::before,*::after{animation:none !important;transition:none !important}' })
  await page.evaluate(() => document.fonts.ready)
  if (!elsewhere.includes(path)) await expect.poll(async () => (await drawn(page)).lit, `the field on ${path}`).toBeGreaterThan(0)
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

/* Wait until the field stops drawing across two consecutive animation frames
   plus a short quiet window, with ink already on screen. */
async function waitForFieldToSettle(page: Page, where: string) {
  await expect.poll(async () => {
    const quiet = await page.evaluate(() => new Promise<boolean>((resolve) => {
      const calls = () => {
        const counts = (window as unknown as { __graphics: () => { draws: number; paints: number } }).__graphics()
        return counts.draws + counts.paints
      }
      const start = calls()
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          if (calls() !== start) {
            resolve(false)
            return
          }
          setTimeout(() => resolve(calls() === start), 150)
        })
      })
    }))
    return quiet && (await drawn(page)).lit > 0
  }, { message: `${where}: field settles`, timeout: 5000 }).toBe(true)
}

/* The field holds a frame with ink in it, and draws nothing. Any frame still
   in flight is let settle before the hold window starts. */
async function expectHeld(page: Page, where: string) {
  await waitForFieldToSettle(page, where)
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

/* From the link home, Tab through the header to the field's button, which
   sits as the last control inside the top bar before the main content. */
async function tabPastNavigation(page: Page) {
  await page.getByRole('navigation', { name: 'Primary navigation' }).getByRole('link', { name: siteName, exact: true }).focus()
  for (let step = 0; step < 12; step += 1) {
    await page.keyboard.press('Tab')
    if (await page.evaluate(() => Boolean(document.activeElement?.classList.contains('listing-field__toggle')))) return
    if (await page.evaluate(() => !document.activeElement?.closest('.site-header'))) return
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
  /*
    Every page of the site fetches the field's code once it is up; the
    social card, which draws its own field, does not, and shows that field
    alone. From one page to the next, by a pill, by the bar, from the
    listing to a post and from a post to another, the field stays up: its
    code is not fetched again and the page keeps one canvas, the same one.
    No page credits a photograph.
  */
  test(`every page fetches the field's code but the social card, the field stays up from one page to the next, and no page credits a photograph, at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    const requested: string[] = []
    page.on('request', (request) => requested.push(new URL(request.url()).pathname))
    const photographs = () => requested.filter((path) => path.startsWith('/images/site/'))
    const code = () => requested.filter((path) => fieldCode.test(path))

    for (const path of elsewhere) {
      requested.length = 0
      await arrive(page, path)
      await expect(page.locator('.social-card-field canvas'), path).toHaveCount(1)
      await page.waitForTimeout(200)
      await expect(page.locator('canvas'), path).toHaveCount(1)
      await expect(page.locator('.listing-field'), path).toHaveCount(0)
      expect(code(), path).toEqual([])
      expect(photographs(), path).toEqual([])
      await expect(page.locator('.backdrop-credit'), path).toHaveCount(0)
    }

    for (const path of fielded) {
      requested.length = 0
      await arrive(page, path)
      await expect(page.locator('.listing-field canvas'), path).toHaveCount(1)
      expect(code(), path).toHaveLength(1)
      expect(photographs(), path).toEqual([])
      await expect(page.locator('footer.site-footer'), path).toHaveCount(1)
      await expect(page.locator('.backdrop-credit'), path).toHaveCount(0)
    }

    // By a pill to a hub and back, then by the bar to each of its pages,
    // home, to a post and on to a related one.
    await arrive(page, '/')
    await page.locator('.listing-field canvas').evaluate((canvas) => canvas.setAttribute('data-first', ''))
    requested.length = 0
    const same = async (where: string) => {
      await expect(page.locator('.listing-field canvas'), where).toHaveCount(1)
      await expect(page.locator('.listing-field canvas[data-first]'), `${where}: the same canvas`).toHaveCount(1)
    }
    const pills = page.getByRole('group', { name: 'Category quick filters' })
    await pills.getByRole('link', { name: /^Intune\b/ }).click()
    await expect(page).toHaveURL(/\/topics\/intune$/)
    await pills.getByRole('link', { name: /^All\b/ }).click()
    await expect(page).toHaveURL(/\/$/)
    const nav = page.getByRole('navigation', { name: 'Primary navigation' })
    for (const [label, path] of [['Start here', startHere], ['Topics', '/topics'], ['Projects', '/projects'], ['About', '/about'], ['Home', '/']] as const) {
      if (width < 840 && !(await nav.locator('#primary-menu').isVisible())) await nav.getByRole('button', { name: 'Menu' }).click()
      await nav.getByRole('link', { name: label, exact: true }).click()
      await expect(page.locator(ready[path]), label).toBeVisible()
      await same(label)
    }
    await page.locator('.post-card--featured .post-card-link').click()
    await expect(page.locator('.post-frame'), 'a post').toBeVisible()
    await same('a post')
    const related = page.locator('.related-notes a').first()
    const next = await related.getAttribute('href')
    await related.click()
    await expect(page).toHaveURL(new RegExp(`${next}$`))
    await expect(page.locator('.post-frame'), 'a related post').toBeVisible()
    await same('a related post')
    expect(code(), 'fetched again on the way').toEqual([])
  })

  /*
    The field draws behind every page; the social card has its own field
    and not the site's.
  */
  test(`the field draws behind every page but the social card, at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    for (const path of fielded) {
      await arrive(page, path)
      const frame = await drawn(page)
      expect(frame.share, `the part of the field in ink on ${path}`).toBeGreaterThan(0.02)
    }
    for (const path of elsewhere) {
      await arrive(page, path)
      await expect(page.locator('.social-card-field canvas'), path).toHaveCount(1)
      await page.waitForTimeout(300)
      await expect(page.locator('.listing-field'), path).toHaveCount(0)
      await expect(page.locator('canvas'), path).toHaveCount(1)
    }
  })

  /*
    Every page has the button that pauses the field (WCAG 2.2.2) folded into
    the top bar, reachable in tab order before the content, without reserving
    a separate band above the content. The social card has no button.
  */
  test(`every page has the field's button inside the bar and clear of the content, and the social card has none, at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    for (const path of fielded) {
      await arrive(page, path)
      await expect(fieldButton(page), path).toHaveCount(1)
      await page.getByRole('navigation', { name: 'Primary navigation' }).getByRole('link', { name: siteName, exact: true }).focus()
      let reachedPause = false
      for (let step = 0; step < 12; step += 1) {
        await page.keyboard.press('Tab')
        if (await pauseButton(page).evaluate((el) => el === document.activeElement)) {
          reachedPause = true
          break
        }
      }
      expect(reachedPause, `${path}: pause button reachable by Tab`).toBe(true)
      const read = await page.evaluate(() => {
        const box = (element: Element | null) => element!.getBoundingClientRect().toJSON()
        const main = document.querySelector('main')!
        const content = Math.min(...[...main.children]
          // The landing runs edge to edge under the bar; its words start below it.
          .filter((child) => getComputedStyle(child).position !== 'fixed' && !child.matches('.landing'))
          .map((child) => child.getBoundingClientRect())
          .filter((rect) => rect.height > 0)
          .map((rect) => rect.top))
        return { bar: box(document.querySelector('.topbar')), button: box(document.querySelector('.listing-field__toggle')), content }
      })
      expect(read.button.top, `${path}: inside the bar top`).toBeGreaterThanOrEqual(read.bar.top - 1)
      expect(read.button.bottom, `${path}: inside the bar bottom`).toBeLessThanOrEqual(read.bar.bottom + 1)
      expect(read.button.right, `${path}: inside the bar right`).toBeLessThanOrEqual(read.bar.right + 1)
      expect(read.content - read.bar.bottom, `${path}: content clear below the bar`).toBeGreaterThanOrEqual(10)
    }
    for (const path of elsewhere) {
      await arrive(page, path)
      await page.waitForTimeout(300)
      await expect(fieldButton(page), path).toHaveCount(0)
    }
  })
}

for (const [renderer, hardware, width, height] of paths) {
  /*
    The field stays up from the listing to a post and back: twenty round
    trips leave the one canvas the page started with and make no WebGL
    context, so the browser's cap on live contexts (16 in Chrome) is never
    neared. From a post to a related one, by a pill, and by the bar to each
    of its pages, it stays up too, and drifts on. Nothing on the way reports
    an error or a warning.
  */
  test(`twenty round trips from the listing to a post keep one canvas and make no WebGL context, and so does every other way between pages, on the ${renderer} path`, async ({ browser, baseURL }) => {
    test.setTimeout(120_000)
    const context = await open(browser, baseURL!, 'dark', width, height, { hardware })
    const page = await context.newPage()
    const errors = await watchErrors(page, baseURL!)
    await arrive(page, '/')
    await page.locator('.listing-field canvas').evaluate((canvas) => canvas.setAttribute('data-first', ''))
    const first = await graphics(page)
    expect(first.live, 'live WebGL contexts once the field is up').toBeLessThanOrEqual(2)
    const same = async (where: string) => {
      await expect(page.locator('.listing-field canvas'), where).toHaveCount(1)
      await expect(page.locator('.listing-field canvas[data-first]'), `${where}: the same canvas`).toHaveCount(1)
    }

    for (let trip = 1; trip <= 20; trip += 1) {
      await page.locator('.post-card--featured .post-card-link').click()
      await expect(page.locator('.post-frame'), `trip ${trip}`).toBeVisible()
      await same(`on the post, trip ${trip}`)
      await page.goBack()
      await expect(page.locator(ready['/']), `trip ${trip}`).toBeVisible()
      await same(`home again, trip ${trip}`)
    }
    expect((await graphics(page)).contexts, 'WebGL contexts made on the round trips').toBe(first.contexts)
    await toListing(page)
    await expectDrifting(page, 'after the round trips')

    // From a post to a related one, by a pill to a hub, and by the bar to
    // each of its pages.
    const nav = page.getByRole('navigation', { name: 'Primary navigation' })
    await page.locator('.post-card--featured .post-card-link').click()
    await expect(page.locator('.post-frame')).toBeVisible()
    await page.locator('.related-notes a').first().click()
    await expect(page.locator('.post-frame')).toBeVisible()
    await same('a related post')
    await nav.getByRole('link', { name: 'Home', exact: true }).click()
    await page.getByRole('group', { name: 'Category quick filters' }).getByRole('link', { name: /^Intune\b/ }).click()
    await expect(page.locator(ready['/topics/intune'])).toBeVisible()
    for (const [label, path] of [['Start here', startHere], ['Topics', '/topics'], ['Projects', '/projects'], ['About', '/about'], ['Home', '/']] as const) {
      await nav.getByRole('link', { name: label, exact: true }).click()
      await expect(page.locator(ready[path]), label).toBeVisible()
      await same(label)
    }
    const after = await graphics(page)
    expect(after.contexts, 'WebGL contexts made from one page to the next').toBe(first.contexts)
    expect(after.live, 'live WebGL contexts').toBeLessThanOrEqual(first.live)
    await toListing(page)
    await expectDrifting(page, 'after the pages')
    await expectRenderer(page, hardware)
    expect(errors).toEqual([])
    await context.close()
  })

  /*
    Reduced motion asks for a still frame: it is drawn, and stays. The field
    otherwise drifts, and it lies behind the whole page: scrolled to the
    page's foot, it is still in view, filling the window, and drifting.
  */
  test(`the field drifts, holds a still frame under reduced motion, and drifts on behind the page scrolled to its foot, on the ${renderer} path`, async ({ browser, baseURL }) => {
    test.setTimeout(60_000)
    const still = await open(browser, baseURL!, 'dark', width, height, { hardware, reducedMotion: 'reduce' })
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

    const moving = await open(browser, baseURL!, 'dark', width, height, { hardware })
    page = await moving.newPage()
    await arrive(page, '/')
    const start = await drawn(page)
    await expect.poll(async () => (await drawn(page)).print, 'drifting').not.toBe(start.print)

    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
    await page.waitForTimeout(300)
    const read = await page.evaluate(() => ({ field: document.querySelector('.listing-field')!.getBoundingClientRect().toJSON(), scrolled: scrollY, width: document.documentElement.clientWidth }))
    expect(read.scrolled, 'scrolled down the page').toBeGreaterThan(height)
    expect(read.field.top, 'the field at the window\'s top').toBe(0)
    expect(read.field.left, 'the field at the window\'s side').toBe(0)
    expect(read.field.width, 'the field across the window').toBe(read.width)
    expect(read.field.height, 'the field down the window').toBeGreaterThanOrEqual(height)
    await expectDrifting(page, 'at the page\'s foot')
    await expectRenderer(page, hardware)
    await moving.close()
  })

  /*
    The field's button pauses the field and plays it again (WCAG 2.2.2). The
    keyboard reaches it after the navigation, and the content after it.
    Paused, the field holds the frame it shows and stops drawing; through a
    resize and a change of scheme it keeps a frame, inked in the new scheme's
    --sprout, and still draws nothing more. Played, it drifts again.
  */
  test(`the field's button pauses the field on its frame and plays it again, on the ${renderer} path`, async ({ browser, baseURL }) => {
    test.setTimeout(60_000)
    const context = await open(browser, baseURL!, 'dark', width, height, { hardware })
    const page = await context.newPage()
    await arrive(page, '/')
    await expectDrifting(page, 'on arrival')

    await tabPastNavigation(page)
    await expect(pauseButton(page)).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(playButton(page)).toBeFocused()
    await expectHeld(page, 'paused')

    await page.setViewportSize({ width: width - 160, height })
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
    const context = await open(browser, baseURL!, 'dark', width, height, { hardware })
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

  /*
    Manual theme toggle (data-color-scheme on <html>): flipping between dark
    and light with the topbar button must immediately re-read --sprout so the
    field never keeps dark-mode mint ink (#9df0b6) on the light background
    (or light-mode forest ink on dark), both while playing and while paused.
  */
  test(`toggling light/dark mode with the topbar button updates the field's --sprout ink, on the ${renderer} path`, async ({ browser, baseURL }) => {
    test.setTimeout(60_000)
    const context = await open(browser, baseURL!, 'dark', width, height, { hardware })
    const page = await context.newPage()
    await arrive(page, '/')

    const expectInkMatchesSprout = async (label: string) => {
      const token = await page.evaluate(() => {
        const hex = getComputedStyle(document.documentElement).getPropertyValue('--sprout').trim()
        return [1, 3, 5].map((start) => Number.parseInt(hex.slice(start, start + 2), 16))
      })
      await expect.poll(async () => {
        const { ink } = await drawn(page)
        return Math.max(...ink.map((channel, index) => Math.abs(channel - token[index])))
      }, `${label} against --sprout ${token}`).toBeLessThanOrEqual(3)
    }

    // Dark -> manual Light (playing)
    await page.getByRole('button', { name: 'Switch to light mode' }).click()
    await expect(page.locator('html')).toHaveAttribute('data-color-scheme', 'light')
    await expectInkMatchesSprout('manual toggle dark -> light')

    // Manual Light -> manual Dark (playing)
    await page.getByRole('button', { name: 'Switch to dark mode' }).click()
    await expect(page.locator('html')).toHaveAttribute('data-color-scheme', 'dark')
    await expectInkMatchesSprout('manual toggle light -> dark')

    // Pause, then toggle Dark -> Light: ink updates and field stays held
    await pauseButton(page).click()
    await expect(playButton(page)).toBeVisible()
    await expectHeld(page, 'paused before manual theme toggle')
    await page.getByRole('button', { name: 'Switch to light mode' }).click()
    await expect(page.locator('html')).toHaveAttribute('data-color-scheme', 'light')
    await expectInkMatchesSprout('paused manual toggle dark -> light')
    await expectHeld(page, 'paused after manual theme toggle')

    await expectRenderer(page, hardware)
    await context.close()
  })
}

for (const [renderer, hardware] of renderers) {
  /*
    The reader's choice holds: paused, the field comes back still after a
    reload, stays still on a post and back from it, on a hub and on About;
    played again, it drifts after a reload. Under reduced motion the field starts still and the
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
    await expect(playButton(page), 'on a post').toBeVisible()
    await expectHeld(page, 'on a post')
    await page.goBack()
    await arrive(page, '/')
    await expect(playButton(page), 'back from a post').toBeVisible()
    await expectHeld(page, 'back from a post')
    await page.getByRole('group', { name: 'Category quick filters' }).getByRole('link', { name: /^Intune\b/ }).click()
    await expect(page.locator(ready['/topics/intune'])).toBeVisible()
    await expect(playButton(page), 'on a hub').toBeVisible()
    await expectHeld(page, 'on a hub')
    await page.getByRole('navigation', { name: 'Primary navigation' }).getByRole('link', { name: 'About' }).click()
    await expect(page.locator(ready['/about'])).toBeVisible()
    await expect(playButton(page), 'on About').toBeVisible()
    await expectHeld(page, 'on About')
    await page.goBack()
    await expect(page.locator(ready['/topics/intune'])).toBeVisible()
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
  The field lies under the page, so the pointer reaches it through the page,
  which passes its moves on: the cells round a pointer resting over the field
  light up (the lantern), and cells far from it do not change. Read on the
  still frame drawn under reduced motion, so the drift does not move them.
*/
test('a pointer resting over the field lights its cells round it', async ({ browser, baseURL }) => {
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
  A page left for a post before the field's code arrives: the field and its
  button come up on the post once the code is in, one canvas, which stays
  when the reader goes back.
*/
test('a page left before the field\'s code arrives brings the field up on the next page', async ({ page }) => {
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
  await expect(fieldButton(page), 'on the post, the button before the field').toHaveCount(0)
  const answered = page.waitForResponse(fieldCode)
  release()
  await answered
  await expect(page.locator('.listing-field canvas')).toHaveCount(1)
  await expect(fieldButton(page)).toHaveCount(1)
  await page.locator('.listing-field canvas').evaluate((canvas) => canvas.setAttribute('data-first', ''))

  await page.goBack()
  await expect(page.locator(ready['/'])).toBeVisible()
  await expect(page.locator('.listing-field canvas')).toHaveCount(1)
  await expect(page.locator('.listing-field canvas[data-first]')).toHaveCount(1)
  await expect(fieldButton(page)).toHaveCount(1)
})

/* Every built page carries the field's element empty and no button: the
   button comes with the field, after hydration. The built social card
   carries neither. */
test('every built page carries the field\'s element but not its button, and the social card carries neither', async ({ request }) => {
  for (const path of [...fielded, ...posts]) {
    const html = await (await request.get(path)).text()
    expect(html, path).toContain('class="listing-field"')
    expect(html, path).not.toContain('background animation')
  }
  for (const path of elsewhere) {
    const html = await (await request.get(path)).text()
    expect(html, path).toContain('class="social-card-page"')
    expect(html, path).not.toContain('listing-field')
  }
})

for (const scheme of ['dark', 'light'] as const) {
  test(`nothing is frosted on any page, its menu or its lightbox in ${scheme}`, async ({ browser, baseURL }) => {
    test.setTimeout(90_000)
    for (const [width, height] of [[1440, 900], [390, 844]] as const) {
      const context = await open(browser, baseURL!, scheme, width, height)
      const page = await context.newPage()
      for (const path of [...fielded, ...elsewhere]) {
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
    /*
      The field fills the window, edge to edge and down to its foot, with no
      fade, and stays as the page scrolls over it. With the bar, the content
      and the button hidden, the strips along the window's foot and its two
      sides hold ink, and it is drawn just as the ink in the rest of the
      window is. A cell's strength is how far its colour has gone from the
      page's tone toward the --sprout token. On the WebGL path the field
      draws its cells at a few set strengths (half and full); a fade would
      dim the cells near the edge to strengths between those, so every inked
      pixel in a strip must sit at a strength the rest of the window holds.
      The clouds drift, so each strip is read over frames until it holds
      ink. So it is with the page scrolled to its foot.
    */
    test(`the field fills the window to its foot and sides with no fade, scrolled or not, at ${width}px in ${scheme}`, async ({ browser, baseURL }) => {
      test.setTimeout(60_000)
      const context = await open(browser, baseURL!, scheme, width, height, { hardware: true })
      const page = await context.newPage()
      await arrive(page, '/')
      const page_ = await tone(page)
      const token = await page.evaluate(() => {
        const hex = getComputedStyle(document.documentElement).getPropertyValue('--sprout').trim()
        return [1, 3, 5].map((start) => Number.parseInt(hex.slice(start, start + 2), 16))
      })
      await page.addStyleTag({ content: '.site-header, main, .site-footer, .listing-field__toggle { visibility: hidden !important }' })
      const strips = {
        foot: { x0: 0, x1: width, y0: Math.round(height * 0.9), y1: height },
        left: { x0: 0, x1: Math.round(width * 0.06), y0: 0, y1: height },
        right: { x0: Math.round(width * 0.94), x1: width, y0: 0, y1: height },
      }
      const toward = token.map((channel, index) => channel - page_[index])
      const reach = toward.reduce((sum, channel) => sum + channel * channel, 0)
      const strength = (drawn: number[]) => drawn.reduce((sum, channel, index) => sum + (channel - page_[index]) * toward[index], 0) / reach
      const step = (drawn: number[]) => Math.round(strength(drawn) * 50)
      for (const scrolled of [false, true]) {
        if (scrolled) {
          await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
          expect(await page.evaluate(() => scrollY), 'scrolled down the page').toBeGreaterThan(height)
        }
        for (const [name, strip] of Object.entries(strips)) {
          const where = `the window's ${name}${scrolled ? ', scrolled to the page\'s foot' : ''}`
          let read = { inked: 0, matched: 0, levels: [] as number[] }
          await expect.poll(async () => {
            const image = decodePng(await page.screenshot({ type: 'png' }))
            const edge: number[] = []
            const rest = new Map<number, number>()
            let counted = 0
            let inkedRest = 0
            for (let y = 0; y < height; y += 1) {
              for (let x = 0; x < width; x += 1) {
                const inside = x >= strip.x0 && x < strip.x1 && y >= strip.y0 && y < strip.y1
                if (inside) counted += 1
                const drawn = pixel(image, x, y)
                if (Math.max(...drawn.map((channel, index) => Math.abs(channel - page_[index]))) <= 6) continue
                if (inside) edge.push(step(drawn))
                else {
                  inkedRest += 1
                  rest.set(step(drawn), (rest.get(step(drawn)) ?? 0) + 1)
                }
              }
            }
            const levels = [...rest].filter(([, count]) => count > inkedRest * 0.01).map(([level]) => level)
            const matched = edge.filter((level) => levels.some((held) => Math.abs(held - level) <= 1)).length
            read = { inked: edge.length / counted, matched: matched / Math.max(1, edge.length), levels: levels.map((level) => level / 50) }
            return read.inked > 0.01 ? read.matched : 0
          }, { message: `ink in ${where}, all of it at strengths the rest of the window holds`, timeout: 15_000 }).toBeGreaterThan(0.98)
          test.info().annotations.push({ type: 'ink', description: `${where}: ${read.inked.toFixed(3)} inked, ${read.matched.toFixed(3)} of it at the strengths ${read.levels.join(', ')}` })
        }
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
    other fails here. Light paper stands apart by its colour alone. On a page
    the field lies behind, the tone is read with the field's canvas hidden.
  */
  test(`every sheet stands apart from the flat page in ${scheme}`, async ({ browser, baseURL }) => {
    test.setTimeout(120_000)
    for (const [width, height] of [[1440, 900], [390, 844]] as const) {
      const context = await open(browser, baseURL!, scheme, width, height)
      const page = await context.newPage()
      for (const path of fielded) {
        await arrive(page, path)
        await page.addStyleTag({ content: '.listing-field canvas { visibility: hidden !important }' })
        const page_ = await tone(page)
        const read = await page.evaluate((selector) => {
          const sheet = document.querySelector(selector)!
          const segment = sheet.matches('.post-sheet') ? sheet.firstElementChild! : sheet
          return {
            box: sheet.getBoundingClientRect().toJSON(),
            radius: Number.parseFloat(getComputedStyle(sheet).borderTopLeftRadius),
            fill: getComputedStyle(segment).backgroundColor,
          }
        }, sheets)
        const fill = parseCssColor(read.fill).slice(0, 3)
        const y = Math.min(read.box.top + read.radius + 24, read.box.bottom - read.radius - 8, height - 24)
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

/*
  On a phone the listing's hero sits below the bar and the field's button,
  on the first screen. A post keeps no empty strip above its sheet: the
  sheet starts just below the button.
*/
test('on a phone the listing\'s hero sits on the field below the bar, and a post keeps no empty strip above its sheet', async ({ page }) => {
  for (const [width, height] of [[390, 844], [320, 740]] as const) {
    await page.setViewportSize({ width, height })
    const read = async (path: string) => {
      await page.goto(path)
      await page.locator(ready[path]).first().waitFor()
      await page.locator('.listing-field__toggle').waitFor()
      if (path === '/') await toListing(page)
      return page.evaluate(() => {
        const box = (selector: string) => document.querySelector(selector)?.getBoundingClientRect().toJSON()
        return { bar: box('.topbar'), hero: box('.listing-hero'), tagline: box('.site-tagline'), sheet: box('main .post-frame'), button: box('.listing-field__toggle') }
      })
    }
    for (const path of listing) {
      const { bar, hero, tagline } = await read(path)
      expect(hero.top - bar.bottom, `${path} at ${width}`).toBeGreaterThanOrEqual(10)
      expect(tagline.bottom, `${path} at ${width}`).toBeLessThanOrEqual(height)
    }
    const { bar, sheet } = await read(post)
    expect(sheet.top - bar.bottom, `${post} at ${width}`).toBeLessThanOrEqual(24)
  }
})

/*
  On a phone the browser's bars slide away as the reader scrolls, and some
  browsers (Edge and Chrome on iOS) do it by resizing the viewport. The field
  keeps its size and its frame through that: it is not cleared, drawn again
  or rescaled. A turn of the phone, a new width, sizes it again.
*/
for (const [renderer, hardware] of renderers) {
  test(`on a phone the field holds its size and frame as the browser's bars come and go, on the ${renderer} path`, async ({ browser, baseURL }) => {
    const context = await browser.newContext({
      baseURL, viewport: { width: 390, height: 664 }, screen: { width: 390, height: 844 },
      isMobile: true, hasTouch: true, reducedMotion: 'reduce',
    })
    await context.route((url) => url.origin !== new URL(baseURL!).origin, (route) => route.abort())
    await watchGraphics(context, { hardware })
    const page = await context.newPage()
    await arrive(page, post)
    const size = () => page.evaluate(() => {
      const canvas = document.querySelector<HTMLCanvasElement>('.listing-field canvas')!
      return { canvas: `${canvas.width}x${canvas.height}`, host: document.querySelector('.listing-field')!.getBoundingClientRect().height }
    })
    // Measure below the fixed top bar and sticky contents bar so viewport-height
    // raster anti-aliasing on the top bar pill's rounded corners is excluded.
    const frame = () => page.screenshot({ clip: { x: 0, y: 150, width: 390, height: 450 } })
    const first = await size()
    expect(first.host, 'the field is as tall as the screen').toBe(844)
    const before = await frame()
    for (const height of [750, 600, 700, 664]) {
      await page.setViewportSize({ width: 390, height })
      await page.mouse.wheel(0, 200)
      await page.waitForTimeout(150)
      expect(await size(), `with the window ${height}px tall`).toEqual(first)
    }
    await page.evaluate(() => scrollTo(0, 0))
    await page.waitForTimeout(150)
    expect(maxChannelDelta(decodePng(before), decodePng(await frame()), { x: 195, y: 225 }, 400), 'the frame, after the bars came and went').toBe(0)

    // Playwright takes the screen to the new viewport here, so this checks
    // only that a new width sizes the field again.
    await page.setViewportSize({ width: 844, height: 340 })
    await expect.poll(async () => (await size()).canvas, 'turned, the field is drawn again at the new width').toMatch(/^844x/)
    await context.close()
  })
}

/*
  The home page's one h1 is its landing's. Its listing opens under a heading
  of its own, in display type on the field, and the tagline under it, both
  above the sheet.
*/
test('the home page\'s listing has its own heading, set on the field with the tagline under it', async ({ page }) => {
  for (const [width, height] of [[1440, 900], [390, 844], [320, 740]] as const) {
    await page.setViewportSize({ width, height })
    await arrive(page, '/')
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
    await expect(page.getByRole('main').getByRole('heading', { level: 1, name: 'Endpoint drift, reconciled.' })).toHaveCount(1)
    await expect(page.getByRole('main').getByRole('heading', { level: 2, name: 'Field notes', exact: true })).toHaveCount(1)
    const read = await page.evaluate(() => {
      const element = (selector: string) => document.querySelector(selector)!
      const box = (selector: string) => element(selector).getBoundingClientRect().toJSON()
      const size = (selector: string) => Number.parseFloat(getComputedStyle(element(selector)).fontSize)
      return {
        bar: box('.topbar'), band: box('.listing-field'), sheet: box('.post-sheet'),
        name: box('#field-notes-heading'), tagline: box('main .site-tagline'),
        nameSize: size('#field-notes-heading'), taglineSize: size('main .site-tagline'),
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
  On the home page the top bar keeps the site's name visible beside the mark
  so the link home never collapses to a bare ">" while scrolling.
*/
test('on the home page the name stays visible in the top bar and hero', async ({ page }) => {
  for (const [width, height] of [[1440, 900], [390, 844], [320, 740]] as const) {
    await page.setViewportSize({ width, height })
    await arrive(page, '/')
    expect(await paintedNames(page), `at ${width}`).toEqual(['header', 'main'])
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
  A hub opens as the home page's listing does: a line of display type on the
  field, the site's name here, with the tagline under it, each on the line it
  holds on the home page, so pressing a pill moves neither. The name is painted once, there,
  and not in the bar, whose link home keeps the name. The page's one h1 is
  the topic's, under the pills: the name is a line of display type, not a
  heading.
*/
test('a hub shows the site\'s name and tagline where the home page\'s listing has its heading and tagline, painted once, and the topic\'s heading is its h1', async ({ page }) => {
  for (const [width, height] of [[1440, 900], [1024, 800], [390, 844], [320, 740]] as const) {
    await page.setViewportSize({ width, height })
    await arrive(page, '/')
    const hero = () => page.evaluate(() => ['main .listing-hero__name', 'main .site-tagline']
      .map((selector) => document.querySelector(selector)!.getBoundingClientRect().toJSON()))
    const home = await hero()
    expect(await paintedNames(page), `home at ${width}`).toEqual(['header', 'main'])

    await page.getByRole('group', { name: 'Category quick filters' }).getByRole('link', { name: /^Intune\b/ }).click()
    await expect(page).toHaveURL(/\/topics\/intune$/)
    await expect(page.locator('.topic-intro')).toBeVisible()
    await expect(page.getByRole('main').getByText(siteName, { exact: true })).toBeVisible()
    expect(await paintedNames(page), `hub at ${width}`).toEqual(['header', 'main'])
    const hub = await hero()
    for (const [index, line] of ['name', 'tagline'].entries()) {
      // The name and the listing's heading are different words.
      for (const key of line === 'name' ? ['x', 'y', 'height'] as const : ['x', 'y', 'width', 'height'] as const) {
        expect(Math.abs(hub[index][key] - home[index][key]), `${line} ${key} at ${width}: ${home[index][key]} -> ${hub[index][key]}`).toBeLessThanOrEqual(1)
      }
    }
    const nav = page.getByRole('navigation', { name: 'Primary navigation' })
    await expect(nav.getByRole('link', { name: siteName, exact: true })).toHaveAttribute('href', '/')

    // The page's one h1 is the topic's, and its first heading.
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
    await expect(page.getByRole('main').getByRole('heading', { level: 1 })).toHaveText('Intune')
    expect(await page.evaluate(() => document.querySelector('main :is(h1, h2, h3, h4)')!.tagName), `at ${width}`).toBe('H1')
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
  The field's button over the field, on the home page and on About, in each
  scheme at 1440 and 390px: its mark against what lies under it, idle and
  hovered, and its focus ring against the colours on either side of it, each
  at 3:1 or more (WCAG 1.4.11). Read on the WebGL path, where a pointer on
  the button lights the field's cells round it.
*/
for (const scheme of ['dark', 'light'] as const) {
  test(`the field's button reads at 3:1 over the field, idle, hovered and focused, in ${scheme}`, async ({ browser, baseURL }) => {
    test.setTimeout(120_000)
    const readings: string[] = []
    for (const [path, width, height] of [['/', 1440, 900], ['/', 390, 844], ['/about', 1440, 900], ['/about', 390, 844]] as const) {
      const context = await open(browser, baseURL!, scheme, width, height, { hardware: true })
      const page = await context.newPage()
      await arrive(page, path)
      const button = pauseButton(page)
      const mark = async (state: string) => {
        const reading = await measureText(page, '.listing-field__toggle svg')
        readings.push(`${path} ${width} ${state} ${reading.ratio.toFixed(2)}`)
        expect(reading.ratio, `the mark ${state} on ${path} at ${width} on rgb(${reading.background.join(',')})`).toBeGreaterThanOrEqual(3)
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
        readings.push(`${path} ${width} ring ${side} ${worst.toFixed(2)}`)
        expect(worst, `the focus ring against the colours ${side} it on ${path} at ${width}`).toBeGreaterThanOrEqual(3)
      }
      await context.close()
    }
    test.info().annotations.push({ type: 'contrast', description: readings.join('; ') })
    console.log(`the field's button, ${scheme}: ${readings.join('; ')}`)
  })
}

/*
  Reading text never sits on the field. On every page, every visible line
  of text has an opaque sheet or plate under it, but for the listing's
  hero, the site's name and its tagline, which carry their own halo and
  scrim (read below). Opaque here is a solid background colour or a
  background image on the text's element or one round it. Read on a page
  of each kind and on posts that hold code, screenshots, a long outline
  and a walkthrough on YouTube.
*/
for (const scheme of ['dark', 'light'] as const) {
  test(`on every page, only the listing's hero sits on the field without a sheet or plate, in ${scheme}`, async ({ browser, baseURL }) => {
    test.setTimeout(90_000)
    for (const [width, height] of [[1440, 900], [390, 844]] as const) {
      const context = await open(browser, baseURL!, scheme, width, height)
      const page = await context.newPage()
      for (const path of [...fielded, ...posts]) {
        await arrive(page, path)
        const bare = await page.evaluate(() => {
          const opaque = (element: Element) => {
            const style = getComputedStyle(element)
            const match = style.backgroundColor.match(/rgba?\(([^)]+)\)/)
            const alpha = match ? Number(match[1].split(/[,\s/]+/).filter(Boolean)[3] ?? 1) : 0
            return alpha >= 0.99 || style.backgroundImage !== 'none'
          }
          const found = new Set<string>()
          const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
          for (let node = walker.nextNode(); node; node = walker.nextNode()) {
            const element = node.parentElement!
            if (!node.textContent?.trim() || element.closest('.visually-hidden')) continue
            if (!element.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue
            const rect = element.getBoundingClientRect()
            if (rect.width < 2 || rect.height < 2) continue
            let covered = false
            for (let at: Element | null = element; at && at !== document.body; at = at.parentElement) {
              if (opaque(at)) {
                covered = true
                break
              }
            }
            if (!covered) found.add(`${element.tagName.toLowerCase()}.${[...element.classList].join('.')}`)
          }
          return [...found].sort()
        })
        const expected = listing.includes(path)
          ? [`${path === '/' ? 'h2' : 'p'}.listing-hero__name`, 'p.site-tagline'].sort()
          : []
        expect(bare, `${path} at ${width}`).toEqual(expected)
      }
      await context.close()
    }
  })
}

/*
  The field runs on behind the hero: it draws under the name's line on the
  home page and on a hub. Read from the field's canvas, on the still frame
  drawn under reduced motion, with the pointer off the field.
*/
for (const [renderer, hardware] of renderers) {
  test(`the field draws under the hero's name on the home page and on a hub, on the ${renderer} path`, async ({ browser, baseURL }) => {
    const context = await open(browser, baseURL!, 'dark', 1440, 900, { hardware, reducedMotion: 'reduce' })
    const page = await context.newPage()
    for (const path of listing) {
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
  halo and scrim hold back. The name, on the home page and on a hub, is
  large text (3:1); the tagline is not (4.5:1). Each is read with the
  pointer resting on it, where the field's lantern lights the cells, over
  several frames as the field drifts, and again on the still frame drawn
  under reduced motion. The hub is reached by its pill, as a reader reaches
  it, so the field is the home page's own.

  Read on a phone, where the tagline takes two lines; at 1024px, where the
  hero still starts at the window's edge; and at 1440px, where the column,
  and the hero in it, stands in from the edge. More
  contrast changes nothing the field or the hero draws (the name and the
  tagline keep their inks, halo and scrim), so it is read once, at 1024px.
*/
type Reading = [label: string, selector: string, floor: number]
const hero: Record<string, Reading[]> = {
  '/': [['name', 'main h2.listing-hero__name', 3], ['tagline', 'main .listing-hero .site-tagline', 4.5]],
  '/topics/intune': [['name', 'main .listing-hero__name', 3], ['tagline', 'main .listing-hero .site-tagline', 4.5]],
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
        for (const path of listing) {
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
  least as bright (in dark) or as deep (in light) as any cell it draws. The
  ink is a compositing layer of its own, as the field's canvas is; over a
  layer the scrims let a little more of it through than over the page's own
  paint (about 0.2 off the name's ratio in dark). The halo and the scrims
  alone hold the name at 3:1 and the tagline at 4.5:1 over it, on the home
  page and on a hub, at 390, 1024 and 1440px, with the browser's font size
  doubled, and in forced colours, where the lines keep their halo and scrim
  in the system's colours. The canvas is hidden, so one path is read.
*/
const fullInk = { dark: [160, 244, 185], light: [35, 115, 71] }
for (const scheme of ['dark', 'light'] as const) {
  test(`over solid ink, the hero's name and tagline clear AA on the home page and a hub in ${scheme}`, async ({ browser, baseURL }) => {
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
      for (const path of listing) {
        await arrive(page, path)
        await page.addStyleTag({ content: `.listing-field canvas { visibility: hidden !important }
          .listing-field { background: rgb(${ink}) !important; forced-color-adjust: none !important; will-change: transform }` })
        await readHero(page, path, 1, readings, where, font !== 16)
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

/*
  Printed, a page leaves the field and its button off the paper: fixed, the
  field would repeat behind every printed page.
*/
test('printing leaves the field and its button off the page', async ({ page }) => {
  await arrive(page, startHere)
  await expect(page.locator('.listing-field canvas')).toHaveCount(1)
  await expect(page.locator('.listing-field__toggle')).toBeVisible()
  await page.emulateMedia({ media: 'print' })
  await expect(page.locator('.listing-field')).toBeHidden()
  await expect(page.locator('.listing-field__toggle')).toBeHidden()
})

/*
  The field and its button are on every post, at its address and at the
  /post/ one that leads to it, and on the not-found page, whatever address
  it answers: a slug no post has, a post's slug in other letters (a post is
  found by its exact slug), a hub for no topic and the built 404 page.
*/
test('every post and the not-found page, at any address, draw the field and have its button', async ({ page }) => {
  const title = 'PowerShell try/catch: why it misses errors'
  for (const [path, sheet, heading] of [
    [post, '.post-frame', title],
    [`/post${post}`, '.post-frame', title],
    [images, '.post-frame', null],
    [missing, 'main .content-panel', 'Page not found'],
    [startHere.replace('learn-intune', 'Learn-Intune'), 'main .content-panel', 'Page not found'],
    [noTopic, 'main .content-panel', 'Page not found'],
    ['/404.html', 'main .content-panel', null],
  ] as const) {
    await page.goto(path)
    await expect(page.locator(sheet), path).toBeVisible()
    if (heading) await expect(page.getByRole('main').getByRole('heading', { level: 1 }), path).toHaveText(heading)
    await expect.poll(async () => (await drawn(page)).lit, `the field on ${path}`).toBeGreaterThan(0)
    await expect(page.locator('.listing-field canvas'), path).toHaveCount(1)
    await expect(fieldButton(page), path).toHaveCount(1)
  }
})
