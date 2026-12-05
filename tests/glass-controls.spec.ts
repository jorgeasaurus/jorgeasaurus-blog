import { expect, test, type Page, type Route } from '@playwright/test'

test.beforeEach(async ({ context, baseURL }) => {
  const localOrigin = new URL(baseURL!).origin
  await context.route((url) => url.origin !== localOrigin, (route) => route.abort())
})

const glisseChunk = '**/assets/glisseKit-*.js'
const groups = '.category-pill, .keyword-select, .email-field, .newsletter-signup button[type="submit"]'

async function controlBoxes(page: Page) {
  // Glisse rehearses a first press on an inert copy inside each button, for a few frames.
  return page.locator(groups).evaluateAll((nodes) => nodes.filter((node) => !node.closest('[inert]')).map((node) => {
    const rect = node.getBoundingClientRect()
    return { x: rect.x + window.scrollX, y: rect.y + window.scrollY, width: rect.width, height: rect.height }
  }))
}

test('controls filter, submit and take focus when Glisse never loads', async ({ page }) => {
  await page.route(glisseChunk, (route: Route) => route.abort())
  await page.goto('/')
  await expect(page.locator('.category-pill')).toHaveCount(7)
  await page.mouse.move(5, 5)
  await expect(page.locator('.lg-glass')).toHaveCount(0)

  const intune = page.getByRole('button', { name: /^Intune\b/ })
  await expect(intune).toHaveAttribute('aria-pressed', 'false')
  await intune.focus()
  await expect(intune).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/category=intune/)
  await expect(intune).toHaveAttribute('aria-pressed', 'true')

  const keyword = page.getByRole('combobox', { name: 'Keyword' })
  await expect(keyword).toHaveJSProperty('tagName', 'SELECT')
  await keyword.selectOption('bitlocker')
  await expect(page).toHaveURL(/tag=bitlocker/)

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

  // Forced colours take the glass away; the select keeps an edge.
  await page.emulateMedia({ forcedColors: 'active' })
  expect(await keyword.evaluate((element) => Number.parseFloat(getComputedStyle(element.closest('.keyword-select')!).borderTopWidth))).toBeGreaterThanOrEqual(1)
  await page.emulateMedia({ forcedColors: 'none' })

  await email.fill('reader@example.com')
  await email.press('Enter')
  await expect(page.locator('.newsletter-signup__message')).toHaveText("You're on the list.")
  expect(subscriptions).toBe(1)

  await page.goto('/powershell-try-catch-misses-errors')
  await expect(page.getByRole('button', { name: 'Copy link' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Back to top' })).toBeVisible()
})

test('Glisse arrives without moving a control or replacing the focused one', async ({ page }) => {
  let release = () => {}
  const held = new Promise<void>((resolve) => { release = resolve })
  await page.route(glisseChunk, async (route: Route) => {
    await held
    await route.continue()
  })
  await page.setViewportSize({ width: 1280, height: 900 })
  await page.goto('/?category=intune')
  await expect(page.locator('.category-pill')).toHaveCount(7)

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
  // The chrome takes its glass as soon as the library is here; no control changes until the reader acts.
  await expect(page.locator('nav.topbar')).toHaveAttribute('data-glass', 'glisse')
  await expect(page.locator('.category-pill.lg-glass')).toHaveCount(0)

  // Typing trades the groups the reader is not in. The field being typed in is
  // the same element, still focused, text intact, and still native.
  await page.keyboard.type('ple.com')
  await expect(page.locator('button.category-pill.lg-glass:not([inert])')).toHaveCount(7)
  expect(await page.evaluate(() => (window as unknown as { focused: Element | null }).focused === document.activeElement)).toBe(true)
  await expect(email).toBeFocused()
  await expect(email).toHaveValue('reader@example.com')
  expect(await email.evaluate((element) => element.closest('.lg-glass') === null)).toBe(true)
  expect(await controlBoxes(page)).toEqual(before)

  // Glisse's field also takes a press in its text itself.
  await expect(page.locator('.post-filters .keyword-select')).toHaveClass(/lg-glass/)
  // Focus moving inside the group keeps it native; leaving it trades it, in place, with its text.
  await page.keyboard.press('Tab')
  const submit = page.getByRole('button', { name: 'Notify me', exact: true })
  await expect(submit).toBeFocused()
  await expect(submit).not.toHaveClass(/lg-glass/)
  await page.keyboard.press('Tab')
  await expect(submit).toHaveClass(/lg-glass/)
  await expect(email).toHaveValue('reader@example.com')
  expect(await email.evaluate((element) => element.closest('.lg-glass') !== null)).toBe(true)
  await page.waitForTimeout(300)
  expect(await controlBoxes(page)).toEqual(before)
  expect(await page.evaluate(() => (window as unknown as { shift: number }).shift)).toBe(0)
  expect(await email.evaluate((element) => {
    const box = element.getBoundingClientRect()
    return document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2) === element
  })).toBe(true)
})
