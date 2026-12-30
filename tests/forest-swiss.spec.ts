import { expect, test } from '@playwright/test'
import { siteYear } from '../src/lib/siteYear'

const postPath = '/powershell-try-catch-misses-errors'

test.beforeEach(async ({ context, baseURL }) => {
  const localOrigin = new URL(baseURL!).origin
  await context.route((url) => url.origin !== localOrigin, (route) => route.abort())
  await context.route('**/api/**', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '{"count":null,"configured":false}' }))
  await context.route('**/_vercel/**', (route) => route.fulfill({ status: 200, contentType: 'application/javascript', body: '' }))
})

test('opens on pure white Forest Green ground even when OS prefers dark, and toggles dark mode explicitly', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/')
  await expect(page.locator('.listing-hero')).toBeVisible()

  // Default canvas stays pure white regardless of OS dark preference.
  expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe('rgb(255, 255, 255)')
  expect(await page.locator('.listing-hero__name').evaluate((el) => getComputedStyle(el).color)).toBe('rgb(22, 91, 55)')

  // Clicking the topbar theme toggle switches to Deep Forest Pine dark mode.
  const themeToggle = page.locator('.theme-toggle')
  await expect(themeToggle).toBeVisible()
  await themeToggle.click()
  await expect(page.locator('html')).toHaveAttribute('data-color-scheme', 'dark')
  expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe('rgb(10, 31, 20)')
  expect(await page.locator('.listing-hero__name').evaluate((el) => getComputedStyle(el).color)).toBe('rgb(108, 229, 158)')

  // Persists across reload and toggles cleanly back to white.
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-color-scheme', 'dark')
  await page.locator('.theme-toggle').click()
  await expect(page.locator('html')).toHaveAttribute('data-color-scheme', 'light')
  expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe('rgb(255, 255, 255)')
})

test('hero-contained ASCII field and pause/play toggle appear only on listing hero pages at desktop widths', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/')

  const hero = page.locator('.listing-hero')
  const field = hero.locator('.listing-field')
  const canvas = field.locator('canvas')
  const toggle = page.locator('.listing-field__toggle')

  await expect(canvas).toBeVisible({ timeout: 5000 })
  await expect(toggle).toBeVisible()
  await expect(toggle).toHaveAttribute('aria-label', 'Pause background animation')

  // Field canvas stays strictly contained inside .listing-hero.
  const heroBox = await hero.boundingBox()
  const canvasBox = await canvas.boundingBox()
  expect(heroBox).not.toBeNull()
  expect(canvasBox).not.toBeNull()
  expect(canvasBox!.y).toBeGreaterThanOrEqual(heroBox!.y - 1)
  expect(canvasBox!.y + canvasBox!.height).toBeLessThanOrEqual(heroBox!.y + heroBox!.height + 1)

  // Pause/play toggles cleanly and updates aria-label.
  await toggle.click()
  await expect(toggle).toHaveAttribute('aria-label', 'Play background animation')
  await toggle.click()
  await expect(toggle).toHaveAttribute('aria-label', 'Pause background animation')

  // Non-listing pages do not mount the hero field or show the field toggle.
  for (const path of [postPath, '/projects', '/about', '/topics']) {
    await page.goto(path)
    await expect(page.locator('h1').first()).toBeVisible()
    await expect(page.locator('.listing-field')).toHaveCount(0)
    await expect(page.locator('.listing-field__toggle')).toHaveCount(0)
  }

  // Mobile viewports (<768px) skip the hero field and field toggle.
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await expect(page.locator('.listing-hero')).toBeVisible()
  await expect(page.locator('.listing-field canvas')).toHaveCount(0)
  await expect(page.locator('.listing-field__toggle')).toHaveCount(0)
})

test('converged visual hierarchy: tonal idle pills, inverted Deep Forest code blocks, deterministic colophon year, zero overflow', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/')

  // Colophon year is derived from the latest post.
  await expect(page.locator('.listing-hero__edition')).toContainText(`© ${siteYear}`)
  await expect(page.locator('.site-footer__colophon')).toContainText(`© ${siteYear}`)

  // Active category pill is solid Forest Green; idle pills use the softer tonal well.
  const activeBg = await page.locator('.category-pill--active').evaluate((el) => getComputedStyle(el).backgroundColor)
  const idleBg = await page.locator('.category-pill:not(.category-pill--active)').first().evaluate((el) => getComputedStyle(el).backgroundColor)
  expect(activeBg).toBe('rgb(22, 91, 55)')
  expect(idleBg).toBe('rgb(242, 247, 244)')

  // Inverted Deep Forest Pine code blocks on article pages.
  await page.goto(postPath)
  const codeBlock = page.locator('.code-block').first()
  await expect(codeBlock).toBeVisible()
  expect(await codeBlock.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe('rgb(12, 38, 24)')

  // Zero horizontal overflow on desktop and mobile across core routes.
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 844 })
    for (const path of ['/', '/topics', '/projects', '/about', postPath]) {
      await page.goto(path)
      await expect(page.locator('h1').first()).toBeVisible()
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
      expect(overflow, `${path} at ${width}px`).toBeLessThanOrEqual(1)
    }
  }

  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/topics/remediations')
  const headingFits = await page.locator('.topic-intro h1').evaluate((el) => el.scrollWidth - el.clientWidth)
  expect(headingFits).toBeLessThanOrEqual(1)

  await page.goto(postPath)
  const footerDelta = await page.evaluate(() => {
    const footer = document.querySelector('.site-footer')!.getBoundingClientRect()
    const main = document.querySelector('.page-main')!.getBoundingClientRect()
    return Math.abs(main.width - footer.width)
  })
  expect(footerDelta).toBeLessThanOrEqual(1)
})
