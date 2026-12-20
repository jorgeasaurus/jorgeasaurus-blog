import { expect, test } from '@playwright/test'

test('footer visit counter increments once per session, persists across navigation, and fits cleanly', async ({ page }) => {
  const methods: string[] = []
  let total = 1203

  await page.route('**/api/visits', async (route) => {
    const method = route.request().method()
    methods.push(method)
    if (method === 'POST') total += 1
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ count: total }),
    })
  })

  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/')

  const counter = page.locator('footer.site-footer .site-footer__visits')
  await expect(counter).toBeVisible()
  await expect(counter).toHaveText('1,204 visits')
  await expect(counter).toHaveAttribute('aria-label', '1,204 site visits')
  expect(methods).toEqual(['POST'])

  // Navigating inside the app reuses the cached count without posting again.
  await page.getByRole('navigation', { name: 'Primary navigation' }).getByRole('link', { name: 'About' }).click()
  await expect(page).toHaveURL(/\/about$/)
  await expect(counter).toHaveText('1,204 visits')
  expect(methods).toEqual(['POST'])

  // Reloading in the same browser session reads via GET instead of double-counting.
  await page.reload()
  await expect(counter).toBeVisible()
  await expect(counter).toHaveText('1,204 visits')
  expect(methods).toEqual(['POST', 'GET'])

  // On an article at 1440px, the wider footer still clears the reading status pill.
  await page.goto('/ai-agents-changed-how-i-build-things')
  await expect(counter).toBeVisible()
  await expect(page.locator('.reading-status')).toBeVisible()
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
  await page.waitForTimeout(100)
  const layout = await page.evaluate(() => {
    const footer = document.querySelector('.site-footer')!.getBoundingClientRect()
    const status = document.querySelector('.reading-status')!.getBoundingClientRect()
    const visits = document.querySelector('.site-footer__visits')!.getBoundingClientRect()
    const clear = footer.right <= status.left + 1 || footer.left >= status.right - 1 || footer.bottom <= status.top + 1 || footer.top >= status.bottom - 1
    const inside = visits.left >= footer.left - 1 && visits.right <= footer.right + 1 && visits.top >= footer.top - 1 && visits.bottom <= footer.bottom + 1
    const noOverflow = document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1
    return { clear, inside, noOverflow }
  })
  expect(layout).toEqual({ clear: true, inside: true, noOverflow: true })

  // Narrow phone viewport keeps the counter inside the footer with zero sideways scroll.
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await expect(counter).toBeVisible()
  const mobile = await page.evaluate(() => ({
    noOverflow: document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1,
  }))
  expect(mobile.noOverflow).toBe(true)
})

test('footer visit counter stays quietly hidden when backend is unconfigured', async ({ page }) => {
  await page.route('**/api/visits', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ count: null, configured: false }),
    })
  })

  await page.goto('/')
  await expect(page.locator('footer.site-footer')).toBeVisible()
  await expect(page.locator('footer.site-footer .site-footer__visits')).toHaveCount(0)
})
