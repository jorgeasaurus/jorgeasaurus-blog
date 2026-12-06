import { expect, test, type Page } from '@playwright/test'
import posts from '../src/content/posts'

/*
  Audit baseline 2026-12-05, phase 5: CON-2 (a noindex post), A11Y-3
  (skip link and landmarks) and CRO-3 (what the newsletter promises, and a
  signup near the top of a long post). The checks on the sources and on the built HTML
  of every page are in scripts/audit-phase-5.test.mjs, which runs in the
  build this suite starts from.
*/

const origin = 'https://www.jorgeasaur.us'

test.beforeEach(async ({ context, page, baseURL }) => {
  const localOrigin = new URL(baseURL!).origin
  await context.route((url) => url.origin !== localOrigin, (route) => route.abort())
  await page.addInitScript(() => localStorage.setItem('newsletter-popup-subscribed', 'true'))
})

test('CON-2: /hello-world still answers 200, noindex, and is in neither the sitemap nor the feed', async ({ page, request }) => {
  const hidden = posts.filter((post) => post.noindex)
  expect(hidden.map((post) => post.slug)).toEqual(['hello-world'])
  const response = await page.goto('/hello-world')
  expect(response?.status()).toBe(200)
  await expect(page.getByRole('heading', { level: 1, name: 'Hello, World' })).toBeVisible()
  await expect(page.locator('head meta[name="robots"]')).toHaveAttribute('content', 'noindex,follow')
  await expect(page.locator('head link[rel="canonical"]')).toHaveAttribute('href', `${origin}/hello-world`)
  for (const file of ['/sitemap.xml', '/rss.xml']) {
    const body = await (await request.get(file)).text()
    expect(body, file).not.toContain('/hello-world')
    expect(body, file).toContain(`${origin}/powershell-try-catch-misses-errors`)
  }
})

const landmarkPages = ['/', '/powershell-try-catch-misses-errors', '/about', '/projects', '/topics/intune', '/missing/route']

// Once React owns the page: before that, the skip link is a plain link to #main.
async function hydrated(page: Page) {
  await expect.poll(() => page.evaluate(() =>
    Object.keys(document.querySelector('main#main') ?? {}).some((key) => key.startsWith('__reactFiber$')),
  )).toBe(true)
}

for (const colorScheme of ['dark', 'light'] as const) {
  for (const width of [320, 1280]) {
    test(`A11Y-3: the skip link is the first stop, shows on focus and moves focus to main (${colorScheme}, ${width}px)`, async ({ page }) => {
      await page.emulateMedia({ colorScheme })
      await page.setViewportSize({ width, height: 800 })
      for (const path of landmarkPages) {
        await page.goto(path)
        await expect(page.locator('.loading-inline')).toHaveCount(0)
        await hydrated(page)
        const skip = page.getByRole('link', { name: 'Skip to content' })
        expect((await skip.boundingBox())!.width, `${path}: hidden until focused`).toBeLessThanOrEqual(1)
        await page.keyboard.press('Tab')
        await expect(skip, path).toBeFocused()
        await expect(skip, path).toBeInViewport({ ratio: 1 })
        const box = await skip.boundingBox()
        expect(box!.height, path).toBeGreaterThanOrEqual(40)
        await page.keyboard.press('Enter')
        await expect(page.locator('main#main'), path).toBeFocused()
        expect(new URL(page.url()).hash, path).toBe('')
        await page.keyboard.press('Tab')
        expect(await page.evaluate(() => Boolean(document.activeElement?.closest('main#main'))), `${path}: next stop`).toBe(true)
      }
    })
  }
}

test('A11Y-3: one banner, one main and one contentinfo, top level, and every navigation named apart', async ({ page }) => {
  for (const path of landmarkPages) {
    await page.goto(path)
    await expect(page.locator('.loading-inline')).toHaveCount(0)
    await expect(page.getByRole('banner'), path).toHaveCount(1)
    await expect(page.getByRole('main'), path).toHaveCount(1)
    await expect(page.getByRole('contentinfo'), path).toHaveCount(1)
    await expect(page.getByRole('banner').getByRole('navigation', { name: 'Primary navigation' }), path).toHaveCount(1)
    await expect(page.getByRole('contentinfo').getByRole('link', { name: 'Colchuck Lake' }), path).toHaveCount(1)
    expect(await page.evaluate(() => ['header.site-header', 'footer.site-footer']
      .map((selector) => document.querySelector(selector)?.closest('main, article, aside, nav, section') ?? null)), path).toEqual([null, null])
    const names = await page.getByRole('navigation').evaluateAll((navs) => navs.map((nav) => nav.getAttribute('aria-label')))
    expect(names.every(Boolean), `${path}: ${names.join(', ')}`).toBe(true)
    expect(new Set(names).size, `${path}: ${names.join(', ')}`).toBe(names.length)
  }
})

const expectations = 'No spam. Just new posts when they ship.'
const longPost = '/powershell-try-catch-misses-errors'
const shortPost = '/find-registry-uninstall-keys-with-powershell'

test('CRO-3: the line under "Get new field notes" says what a subscriber gets', async ({ page }) => {
  for (const [path, selector] of [['/', '.newsletter-signup--panel'], [shortPost, '.newsletter-signup--inline'], [longPost, '.newsletter-signup--inline']]) {
    await page.goto(path)
    await hydrated(page)
    const signup = page.locator(selector)
    const heading = signup.getByRole('heading', { name: 'Get new field notes' })
    const note = signup.getByText(expectations, { exact: true })
    await note.scrollIntoViewIfNeeded()
    await expect(note, path).toBeVisible()
    const [headingBox, noteBox] = [await heading.boundingBox(), await note.boundingBox()]
    expect(noteBox!.y, `${path}: under the heading`).toBeGreaterThanOrEqual(headingBox!.y + headingBox!.height)
    expect(noteBox!.y - (headingBox!.y + headingBox!.height), `${path}: right under it`).toBeLessThan(24)
    await expect(signup.getByRole('textbox', { name: 'Email address', exact: true }), path).toHaveAccessibleDescription(expectations)
  }
})

for (const colorScheme of ['dark', 'light'] as const) {
  for (const width of [320, 1280]) {
    test(`CRO-3: a long post opens with a compact signup that subscribes through /api/subscribe (${colorScheme}, ${width}px)`, async ({ page }) => {
      await page.emulateMedia({ colorScheme })
      await page.setViewportSize({ width, height: 800 })
      const requests: unknown[] = []
      await page.route('**/api/subscribe', async (route) => {
        requests.push(route.request().postDataJSON())
        await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ message: "You're on the list." }) })
      })

      await page.goto(shortPost)
      await hydrated(page)
      await expect(page.locator('.newsletter-signup')).toHaveCount(1)

      await page.goto(longPost)
      await hydrated(page)
      await expect(page.locator('.newsletter-signup')).toHaveCount(2)
      const compact = page.locator('.newsletter-signup--compact')
      await expect(compact).toBeVisible()
      await expect(compact.getByText('Get new field notes.', { exact: true })).toBeVisible()
      await expect(compact.getByText(/No spam/)).toHaveText(`Get new field notes. ${expectations}`)
      // Before the body, after the title, and in reach: inside the first two
      // screens on a phone, the first on a desktop.
      const [title, box, body] = await Promise.all([
        page.getByRole('heading', { level: 1 }).boundingBox(),
        compact.boundingBox(),
        page.locator('.post-content').boundingBox(),
      ])
      expect(box!.y).toBeGreaterThan(title!.y + title!.height)
      expect(box!.y + box!.height).toBeLessThanOrEqual(body!.y)
      expect(box!.y + box!.height).toBeLessThan(width < 600 ? 1600 : 800)
      expect(box!.x).toBeGreaterThanOrEqual(0)
      expect(box!.x + box!.width).toBeLessThanOrEqual(width)
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)

      const email = compact.getByRole('textbox', { name: 'Email address', exact: true })
      await expect(email).toHaveAccessibleDescription(`Get new field notes. ${expectations}`)
      await email.fill('reader@example.com')
      await compact.getByRole('button', { name: 'Notify me', exact: true }).click()
      await expect(compact.getByRole('status')).toHaveText("You're on the list.")
      expect(requests).toEqual([{ email: 'reader@example.com', website: '' }])
      // The signup at the end of the post is its own form.
      await expect(page.locator('.newsletter-signup--inline').getByRole('status')).toHaveText('')
    })
  }
}
