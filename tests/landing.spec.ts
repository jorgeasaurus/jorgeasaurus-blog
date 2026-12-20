import { expect, test, type Page } from '@playwright/test'

/*
  The landing the home page opens with (src/components/landing): what the
  scroll does to it, that it gives way to a search or a topic without moving
  what the reader is using, and that nothing of it outlives the page.
*/

test.beforeEach(async ({ context, baseURL }) => {
  const localOrigin = new URL(baseURL!).origin
  await context.route((url) => url.origin !== localOrigin, (route) => route.abort())
})

const part = (page: Page, name: string) => page.locator(`.converge [data-part="${name}"]`)
const top = (page: Page, selector: string) => page.locator(selector).evaluate((element) => Math.round(element.getBoundingClientRect().top))

// Puts the window `share` of the way through a pinned stage.
async function through(page: Page, stage: string, share: number) {
  await page.locator(stage).evaluate((section, at) => {
    const { top, height } = section.getBoundingClientRect()
    window.scrollTo(0, window.scrollY + top + at * (height - window.innerHeight))
  }, share)
}

for (const [width, height] of [[1440, 900], [390, 844]] as const) {
  test(`the scroll reconciles the field and closes the circuit at ${width}px, without smoothing under reduced motion`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.setViewportSize({ width, height })
    await page.goto('/')
    await expect(part(page, 'entropy')).toHaveText('1.00')
    await expect(page.locator('html')).not.toHaveClass(/lenis/)

    await through(page, '.converge', 1)
    await expect(part(page, 'entropy')).toHaveText('0.00')
    await expect(part(page, 'state')).toHaveText('Signal locked')
    expect(await top(page, '.converge__pin'), 'the stage is pinned').toBeCloseTo(0)

    await through(page, '.plane', 0.5)
    await expect(page.locator('.plane [data-part="leg"]')).toHaveText('Leg 03/04')
    await through(page, '.plane', 1)
    await expect(page.locator('.plane [data-part="leg"]')).toHaveText('Loop closed')
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
  })
}

test('a search typed under the landing keeps the box, its focus and its place, and so does clearing it', async ({ page }) => {
  await page.goto('/')
  const box = page.locator('#post-search')
  await box.evaluate((input) => window.scrollTo(0, window.scrollY + input.getBoundingClientRect().top - 260))
  await box.click()
  const before = await top(page, '.listing-tools')
  await page.keyboard.type('bitlocker')
  await expect(page.locator('.landing')).toHaveCount(0)
  await expect(box).toBeFocused()
  await expect(box).toHaveValue('bitlocker')
  const during = await top(page, '.listing-tools')
  expect(Math.abs(during - before), 'the box moved by').toBeLessThanOrEqual(1)

  await box.fill('')
  await expect(page.locator('.landing')).toHaveCount(1)
  await expect(box).toBeFocused()
  expect(Math.abs(await top(page, '.listing-tools') - during), 'the box moved back by').toBeLessThanOrEqual(1)
})

test('a link to a search opens on the listing, and a topic followed from the landing at its top', async ({ page }) => {
  await page.goto('/?q=bitlocker')
  await expect(page.locator('.landing')).toBeHidden()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Jorgeasaurus')
  await expect(page.locator('#post-search')).toBeInViewport()

  await page.goto('/')
  await through(page, '.plane', 1)
  await page.locator('.plane__links').getByRole('link', { name: /^Intune/ }).click()
  await expect(page).toHaveURL(/\/topics\/intune$/)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Intune')
  expect(await page.evaluate(() => window.scrollY)).toBe(0)
})

test('the jump lands on the listing and takes focus there; smoothing ends with the landing', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('html')).toHaveClass(/lenis/)
  await page.getByRole('link', { name: 'Jump to field notes' }).click()
  await expect(page.locator('#field-notes-heading')).toBeFocused()
  await expect.poll(() => top(page, '#field-notes-heading')).toBeLessThan(200)
  await expect(page).toHaveURL(/\/$/)

  await page.getByRole('navigation', { name: 'Primary navigation' }).getByRole('link', { name: 'About' }).click()
  await expect(page.locator('.about-panel')).toBeVisible()
  await expect(page.locator('html')).not.toHaveClass(/lenis/)
})
