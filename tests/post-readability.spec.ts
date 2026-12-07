import { expect, test } from '@playwright/test'

// A reader who lands on a post from a search scans it for the answer and
// copies the code. These hold the page to that reader.
const post = '/powershell-try-catch-misses-errors'

test('on a phone the opening of the article is on the first screen', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(post)
  await expect(page.locator('.post-content')).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
  // The top of the first paragraph and three of its lines fit the first screen.
  const opening = await page.locator('.post-content > p').first().evaluate((paragraph) => {
    const top = paragraph.getBoundingClientRect().top + window.scrollY
    return top + 3 * Number.parseFloat(getComputedStyle(paragraph).lineHeight)
  })
  expect(opening).toBeLessThanOrEqual(844)
  // The one signup waits at the end.
  await expect(page.locator('.newsletter-signup')).toHaveCount(1)
})
