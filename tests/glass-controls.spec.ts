import { expect, test, type Page, type Route } from '@playwright/test'

test.beforeEach(async ({ context, baseURL }) => {
  const localOrigin = new URL(baseURL!).origin
  await context.route((url) => url.origin !== localOrigin, (route) => route.abort())
})

const glisseChunk = '**/assets/glisseKit-*.js'
const groups = '.category-pill, .email-field, .newsletter-signup button[type="submit"]'

async function controlBoxes(page: Page) {
  return page.locator(groups).evaluateAll((nodes) => nodes.map((node) => {
    const rect = node.getBoundingClientRect()
    return { x: rect.x + window.scrollX, y: rect.y + window.scrollY, width: rect.width, height: rect.height }
  }))
}

test('controls filter, submit and take focus when Glisse never loads', async ({ page }) => {
  await page.route(glisseChunk, (route: Route) => route.abort())
  await page.goto('/')
  await expect(page.locator('.category-pill')).toHaveCount(4)
  await expect(page.locator('.lg-glass')).toHaveCount(0)

  const intune = page.getByRole('button', { name: /^Intune\b/ })
  await expect(intune).toHaveAttribute('aria-pressed', 'false')
  await intune.focus()
  await expect(intune).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/category=intune/)
  await expect(intune).toHaveAttribute('aria-pressed', 'true')

  const career = page.getByRole('button', { name: /^Career & AI\b/ })
  await career.click()
  await expect(page).toHaveURL(/category=career/)
  await expect(career).toHaveAttribute('aria-pressed', 'true')
  await expect(intune).toHaveAttribute('aria-pressed', 'false')

  const email = page.getByRole('textbox', { name: 'Email address', exact: true })
  let subscriptions = 0
  await page.route('**/api/subscribe', (route) => {
    subscriptions += 1
    return route.fulfill({ status: 200, contentType: 'application/json', body: '{"message":"You\'re on the list."}' })
  })
  await email.fill('not-an-address')
  await page.getByRole('button', { name: 'Notify me', exact: true }).click()
  expect(await email.evaluate((element: HTMLInputElement) => element.validity.typeMismatch)).toBe(true)
  expect(subscriptions).toBe(0)

  // A press in the text reaches the field itself, so it places the caret.
  expect(await email.evaluate((element) => {
    const box = element.getBoundingClientRect()
    return document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2) === element
  })).toBe(true)

  // Forced colours take the glass away; an idle pill keeps an edge.
  await page.emulateMedia({ forcedColors: 'active' })
  expect(await intune.evaluate((element) => Number.parseFloat(getComputedStyle(element).borderTopWidth))).toBeGreaterThanOrEqual(1)
  await page.emulateMedia({ forcedColors: 'none' })

  await email.fill('reader@example.com')
  await email.press('Enter')
  await expect(page.locator('.newsletter-signup__message')).toHaveText("You're on the list.")
  expect(subscriptions).toBe(1)

  await page.goto('/powershell-try-catch-misses-errors')
  await expect(page.getByRole('button', { name: 'Copy link' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Back to top' })).toBeVisible()
})

test('Glisse arrives on the chrome without moving or replacing a control', async ({ page }) => {
  let release = () => {}
  const held = new Promise<void>((resolve) => { release = resolve })
  await page.route(glisseChunk, async (route: Route) => {
    await held
    await route.continue()
  })
  await page.setViewportSize({ width: 1280, height: 900 })
  await page.goto('/?category=intune')
  await expect(page.locator('.category-pill')).toHaveCount(4)

  const email = page.getByRole('textbox', { name: 'Email address', exact: true })
  await email.focus()
  await page.keyboard.type('reader@exam')
  const before = await controlBoxes(page)
  await page.evaluate(() => {
    const store = window as unknown as { shift: number; focused: Element | null }
    store.shift = 0
    store.focused = document.activeElement
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) store.shift += (entry as unknown as { value: number }).value
    }).observe({ type: 'layout-shift' })
  })

  release()
  await expect(page.locator('nav.topbar')).toHaveAttribute('data-glass', 'glisse')
  await page.keyboard.type('ple.com')
  await page.waitForTimeout(300)

  // The controls are native and stay as they were: same element, focus, text and place.
  await expect(page.locator(`:is(${groups}).lg-glass`)).toHaveCount(0)
  expect(await page.evaluate(() => (window as unknown as { focused: Element | null }).focused === document.activeElement)).toBe(true)
  await expect(email).toHaveValue('reader@example.com')
  expect(await controlBoxes(page)).toEqual(before)
  expect(await page.evaluate(() => (window as unknown as { shift: number }).shift)).toBe(0)
})
