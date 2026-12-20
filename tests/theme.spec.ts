import { expect, test } from '@playwright/test'

function watchThemeErrors(page: import('@playwright/test').Page) {
  const messages: string[] = []
  page.on('pageerror', (error) => messages.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error') messages.push(message.text())
  })
  return messages
}

async function expectReader(page: import('@playwright/test').Page) {
  await expect(page.locator('.admin-center')).toHaveCount(0)
  await expect(page.getByRole('combobox', { name: 'Theme' })).toHaveCount(0)
  await expect(page.locator('.brand-name')).toHaveText('Jorgeasaurus')
  await expect(page.locator('html')).not.toHaveAttribute('data-theme', 'admin')
}

test('the reader is the only interface', async ({ page }) => {
  const messages = watchThemeErrors(page)
  await page.goto('/')
  await expectReader(page)
  await expect(page.getByRole('heading', { level: 1, name: 'Endpoint drift, reconciled.' })).toBeVisible()
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', 'https://www.jorgeasaur.us/')
  expect(await page.evaluate(() => localStorage.getItem('blog-theme'))).toBeNull()
  expect(await page.evaluate(() => document.cookie)).not.toContain('blog-theme')
  expect(messages.filter((message) => /hydrat/i.test(message))).toEqual([])
})

test('a legacy admin query renders the reader and keeps the canonical url', async ({ page }) => {
  await page.goto('/?theme=admin')
  await expect(page).toHaveURL(/[?&]theme=admin/)
  await expectReader(page)
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', 'https://www.jorgeasaur.us/')
  expect(await page.evaluate(() => localStorage.getItem('blog-theme'))).toBeNull()
  expect(await page.evaluate(() => document.cookie)).not.toContain('blog-theme')

  await page.locator('.post-card--featured .post-card__category').click()
  await expect(page).toHaveURL(/\/topics\/[a-z-]+$/)
  await expect(page).not.toHaveURL(/theme=/)
  await expectReader(page)
})

test('a stored admin preference renders the reader', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('blog-theme', 'admin')
    document.cookie = 'blog-theme=admin; Path=/'
  })
  await page.goto('/')
  await expectReader(page)
  await expect(page.getByRole('heading', { level: 1, name: 'Endpoint drift, reconciled.' })).toBeVisible()
})

test('blocked storage still renders the reader', async ({ context, page, baseURL }) => {
  await context.route((url) => url.origin !== new URL(baseURL!).origin, (route) => route.abort())
  const messages = watchThemeErrors(page)
  await page.addInitScript(() => {
    const blocked = () => {
      throw new DOMException('storage blocked', 'SecurityError')
    }
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      get: blocked,
    })
    Object.defineProperty(document, 'cookie', {
      configurable: true,
      get: blocked,
      set: blocked,
    })
  })

  await page.goto('/?theme=admin&category=intune')
  await expect(page).toHaveURL(/\/topics\/intune\?theme=admin$/)
  await expectReader(page)
  await expect(page.getByRole('group', { name: 'Category quick filters' }).getByRole('link', { name: /^Intune\b/ })).toHaveAttribute('aria-current', 'page')
  await page.getByRole('navigation', { name: 'Primary navigation' }).getByRole('link', { name: 'About', exact: true }).click()
  await expect(page).toHaveURL(/\/about$/)
  await expect(page.getByRole('heading', { level: 1, name: 'Jorge Suarez' })).toBeVisible()
  await expectReader(page)
  expect(messages.filter((message) => /hydrat|SecurityError|storage blocked/i.test(message))).toEqual([])
})

test('a classic theme query with an old category filter opens the hub on the reader', async ({ page }) => {
  await page.goto('/?theme=classic&category=intune')
  await expect(page).toHaveURL(/\/topics\/intune\?theme=classic$/)
  await expectReader(page)
  await expect(page.getByRole('group', { name: 'Category quick filters' }).getByRole('link', { name: /^Intune\b/ })).toHaveAttribute('aria-current', 'page')
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', 'https://www.jorgeasaur.us/topics/intune')
})

// On the home page the hero carries the name and the bar does not paint it,
// so the wordmark is read where it shows.
test('the wordmark is fully visible on a narrow screen', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 })
  await page.goto('/powershell-try-catch-misses-errors')
  const name = page.locator('.brand-name')
  await expect(name).toHaveText('Jorgeasaurus')
  expect(await name.evaluate((element) => element.scrollWidth <= element.clientWidth + 1)).toBe(true)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1)).toBe(true)
})

test('primary navigation stays inside the pill from 901 to 1080px', async ({ page }) => {
  for (const width of [901, 960, 1000, 1040, 1080]) {
    await page.setViewportSize({ width, height: 800 })
    await page.goto('/')
    const nav = page.getByRole('navigation', { name: 'Primary navigation' })
    const navBox = await nav.boundingBox()
    expect(navBox, `nav at ${width}`).not.toBeNull()
    // CRO-4: Start here and Topics sit beside the pages every visit uses.
    expect(await nav.getByRole('link').allTextContents(), `links at ${width}`).toEqual(['>Jorgeasaurus', 'Home', 'Start here', 'Topics', 'Projects', 'About', 'RSS'])
    for (const name of ['Home', 'Start here', 'Topics', 'Projects', 'About', 'RSS']) {
      const link = nav.getByRole('link', { name, exact: true })
      await expect(link).toBeVisible()
      const box = await link.boundingBox()
      expect(box, `${name} at ${width}`).not.toBeNull()
      expect(box!.x).toBeGreaterThanOrEqual(navBox!.x - 1)
      expect(box!.x + box!.width).toBeLessThanOrEqual(navBox!.x + navBox!.width + 1)
      expect(box!.y).toBeGreaterThanOrEqual(navBox!.y - 1)
      expect(box!.y + box!.height).toBeLessThanOrEqual(navBox!.y + navBox!.height + 1)
    }
    const brand = nav.locator('.brand-name')
    const brandBox = await brand.boundingBox()
    expect(brandBox, `brand at ${width}`).not.toBeNull()
    expect(brandBox!.x).toBeGreaterThanOrEqual(navBox!.x - 1)
    expect(brandBox!.x + brandBox!.width).toBeLessThanOrEqual(navBox!.x + navBox!.width + 1)
    expect(await nav.evaluate((element) => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(1)
    for (const name of ['GitHub', 'LinkedIn', 'YouTube']) {
      await expect(nav.getByRole('link', { name, exact: true }), `${name} at ${width}`).toHaveCount(0)
    }
  }
})
