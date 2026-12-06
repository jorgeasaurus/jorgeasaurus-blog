import { expect, test, type Page } from '@playwright/test'
import posts from '../src/content/posts'

/*
  Audit baseline 2026-12-05, phase 5: CON-2 (a noindex post) and A11Y-3
  (skip link and landmarks). The checks on the sources and on the built HTML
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
