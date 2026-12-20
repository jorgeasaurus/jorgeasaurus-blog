import { expect, test, type Page } from '@playwright/test'

async function loadFonts(page: Page) {
  const loaded = await page.evaluate(async () => {
    const faces = await Promise.all([
      document.fonts.load('700 16px "Instrument Sans"'),
      document.fonts.load('500 16px "IBM Plex Mono"'),
    ])
    await document.fonts.ready
    return faces.map((family) => family.filter((face) => face.status === 'loaded').length)
  })
  for (const count of loaded) expect(count).toBeGreaterThan(0)
}

for (const width of [320, 390]) {
  test.describe(`${width}px touch layout`, () => {
    test.use({ viewport: { width, height: 900 }, hasTouch: true, isMobile: true })

    test.beforeEach(async ({ context, page, baseURL }) => {
      // The fonts are self-hosted (SPD-4), so nothing off this origin is needed.
      const localOrigin = new URL(baseURL!).origin
      await context.route((url) => url.origin !== localOrigin, (route) => route.abort())
      await context.route('**/api/subscribe', (route) => route.abort())
      await page.addInitScript(() => localStorage.setItem('newsletter-popup-subscribed', 'true'))
    })

    // Read where the bar paints it: on the home page the hero carries the name.
    test('the wordmark fits in the navigation', async ({ page }) => {
      await page.goto('/powershell-try-catch-misses-errors')
      await loadFonts(page)
      const name = page.locator('.brand-name')
      await expect(name).toHaveText('Jorgeasaurus')
      const nav = page.getByRole('navigation', { name: 'Primary navigation' })
      const fit = await name.evaluate((element) => {
        const navBox = element.closest('nav')!.getBoundingClientRect()
        const box = element.getBoundingClientRect()
        return {
          clipped: element.scrollWidth > element.clientWidth + 1,
          inside: box.left >= navBox.left - 1 && box.right <= navBox.right + 1,
        }
      })
      expect(fit.clipped).toBe(false)
      expect(fit.inside).toBe(true)
      await expect(nav.getByRole('button', { name: 'Menu' })).toBeVisible()
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1)).toBe(true)
    })

    test('materialized inline code and tables remain inside article bounds', async ({ page }) => {
      for (const slug of ['intune-deployments-schedule-the-rollout', 'manage-vs-code-extensions-with-intune-remediations']) {
        await page.goto(`/${slug}`)
        await expect(page.locator('.post-content')).toBeVisible()
        await loadFonts(page)
        const code = page.locator('.post-content code')
        let checked = 0
        for (const node of await code.all()) {
          if (await node.evaluate((element) => Boolean(element.closest('pre, table')))) continue
          await node.scrollIntoViewIfNeeded()
          const fits = await node.evaluate((element) => {
            const bounds = element.closest('.post-content')!.getBoundingClientRect()
            const rects = [...element.getClientRects()]
            return rects.length > 0 && rects.every((rect) => rect.width > 0 && rect.left >= bounds.left - 1 && rect.right <= bounds.right + 1)
          })
          expect(fits, await node.textContent() || 'inline code').toBe(true)
          checked++
        }
        expect(checked).toBeGreaterThan(0)
        const tables = page.getByRole('table')
        if (slug.startsWith('intune-deployments')) expect(await tables.count()).toBeGreaterThan(0)
        for (const table of await tables.all()) {
          expect(await table.getByRole('columnheader').count()).toBeGreaterThan(0)
          // The table stacks into cards: nothing to scroll, so no named
          // scroll region (tests/post-readability.spec.ts checks the cards).
          const region = table.locator('..')
          await expect(region).not.toHaveAttribute('role')
          await expect(region).not.toHaveAttribute('aria-label')
          await region.scrollIntoViewIfNeeded()
          const state = await region.evaluate((element) => {
            const bounds = element.closest('.post-content')!.getBoundingClientRect()
            const rect = element.getBoundingClientRect()
            element.scrollLeft = 0
            return { left: rect.left, right: rect.right, contentLeft: bounds.left, contentRight: bounds.right, overflow: element.scrollWidth > element.clientWidth }
          })
          expect(state.left).toBeGreaterThanOrEqual(state.contentLeft - 1)
          expect(state.right).toBeLessThanOrEqual(state.contentRight + 1)
          expect(state.overflow).toBe(false)
        }
      }
    })

    test('touch navigation, filters, dialogs and invalid newsletter submission work', async ({ page }) => {
      let subscriptions = 0
      page.on('request', (request) => { if (new URL(request.url()).pathname === '/api/subscribe') subscriptions++ })
      await page.goto('/')
      const nav = page.getByRole('navigation', { name: 'Primary navigation' })
      const menu = nav.getByRole('button', { name: 'Menu' })
      await menu.tap()
      await nav.getByRole('link', { name: 'Projects', exact: true }).tap()
      await expect(page).toHaveURL(/\/projects$/)
      await menu.tap()
      await nav.getByRole('link', { name: 'About', exact: true }).tap()
      await expect(page).toHaveURL(/\/about$/)
      await page.getByRole('link', { name: 'Jorgeasaurus', exact: true }).tap()
      await expect(page.getByRole('heading', { level: 1, name: 'Endpoint drift, reconciled.' })).toBeVisible()
      // The category pills are links to the topic hubs (SEO-3).
      const intune = page.getByRole('group', { name: 'Category quick filters' }).getByRole('link', { name: /^Intune\b/ })
      await intune.scrollIntoViewIfNeeded()
      let pillTop = null
      await expect.poll(async () => {
        const top = await intune.evaluate((element) => Math.round(element.getBoundingClientRect().top))
        const stable = top === pillTop
        pillTop = top
        return stable
      }).toBe(true)
      await intune.tap()
      await expect(intune).toHaveAttribute('aria-current', 'page')
      await expect(page).toHaveURL(/\/topics\/intune$/)
      const row = page.locator('.archive-row__link').nth(2)
      const title = (await row.textContent())!.trim()
      await row.scrollIntoViewIfNeeded()
      await row.tap()
      await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible()
      await page.goBack()
      await expect(page).toHaveURL(/\/topics\/intune$/)
      await page.goto('/?tag=windows')
      await expect(page).toHaveURL(/\/topics\/windows$/)
      await expect(page.locator('.post-filters__keyword')).toHaveText('Keyword windows')
      await page.getByRole('link', { name: 'Clear filter ×' }).tap()
      await expect(page).toHaveURL(/\/$/)
      await expect(page.locator('.post-filters__keyword')).toHaveCount(0)
      const email = page.getByRole('textbox', { name: 'Email address', exact: true })
      await email.fill('invalid')
      await page.getByRole('button', { name: 'Notify me', exact: true }).tap()
      expect(await email.evaluate((element: HTMLInputElement) => element.validity.typeMismatch)).toBe(true)
      expect(subscriptions).toBe(0)
      await page.goto('/intune-deployments-schedule-the-rollout')
      const image = page.getByRole('button', { name: /Open image/ }).first()
      const dialog = page.getByRole('dialog', { name: 'Expanded image preview' })
      await image.scrollIntoViewIfNeeded()
      await expect.poll(async () => {
        await image.scrollIntoViewIfNeeded()
        return image.locator('img').evaluate((element: HTMLImageElement) => element.complete && element.naturalWidth > 0)
      }).toBe(true)
      await image.tap()
      await expect(dialog).toBeVisible()
      await page.getByRole('button', { name: 'Close expanded image' }).tap()
      await expect(dialog).toHaveCount(0)
      await image.tap()
      await expect(dialog).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(dialog).toHaveCount(0)
    })
  })
}
