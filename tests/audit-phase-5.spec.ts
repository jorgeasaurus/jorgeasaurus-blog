import { expect, test } from '@playwright/test'
import posts from '../src/content/posts'

/*
  Audit baseline 2026-12-05, phase 5: CON-2 (a noindex post). The checks on
  the sources and on the built HTML of every page are in
  scripts/audit-phase-5.test.mjs, which runs in the build this suite starts
  from.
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
