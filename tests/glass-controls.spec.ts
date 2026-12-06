import { expect, test } from '@playwright/test'

test.beforeEach(async ({ context, baseURL }) => {
  const localOrigin = new URL(baseURL!).origin
  await context.route((url) => url.origin !== localOrigin, (route) => route.abort())
})

test('the native controls filter, submit and take focus, with no glass library', async ({ page }) => {
  const scripts: string[] = []
  page.on('request', (request) => { if (request.resourceType() === 'script') scripts.push(request.url()) })
  await page.goto('/')
  await expect(page.locator('.category-pill')).toHaveCount(4)
  await expect(page.locator('.lg-glass, .glass-plate, [data-glass], [data-glisse-refraction], [data-glisse-backdrop]')).toHaveCount(0)

  // The pills are links to the topic hubs (SEO-3); the current one is marked.
  const pills = page.getByRole('group', { name: 'Category quick filters' })
  const intune = pills.getByRole('link', { name: /^Intune\b/ })
  await expect(intune).not.toHaveAttribute('aria-current')
  await intune.focus()
  await expect(intune).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/\/topics\/intune$/)
  await expect(intune).toHaveAttribute('aria-current', 'page')

  const career = pills.getByRole('link', { name: /^Career & AI\b/ })
  await career.click()
  await expect(page).toHaveURL(/\/topics\/career$/)
  await expect(career).toHaveAttribute('aria-current', 'page')
  await expect(intune).not.toHaveAttribute('aria-current')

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
  await expect(page.locator('.glass-plate, [data-glass], [data-theme], [data-glisse-refraction]')).toHaveCount(0)
  await page.waitForTimeout(2500)
  expect(scripts.filter((url) => /glisse/i.test(url))).toEqual([])
})
