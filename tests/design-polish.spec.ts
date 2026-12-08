import { expect, test } from '@playwright/test'
import { readingMinutesBySlug } from '../src/generated/readingMinutes'

const post = 'powershell-try-catch-misses-errors'

// The reading status shows only from 1320px wide, so a laptop or a phone
// learns the reading time from the byline.
test('the byline gives the reading time at every width', async ({ page }) => {
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 900 })
    for (const slug of [post, 'ai-agents-changed-how-i-build-things']) {
      await page.goto(`/${slug}`)
      const minutes = readingMinutesBySlug[slug]
      expect(minutes, slug).toBeGreaterThan(0)
      const dates = page.locator('.post__header .post-byline .post-byline__dates')
      await expect(dates.getByText(`${minutes} min read`, { exact: true }), `${slug} at ${width}`).toBeVisible()
    }
  }
})
