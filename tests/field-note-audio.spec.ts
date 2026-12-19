import { expect, test } from '@playwright/test'

const postPath = '/intune-software-compliance-local-ai-agents'

test.beforeEach(async ({ page, context, baseURL }) => {
  const localOrigin = new URL(baseURL!).origin
  await context.route((url) => url.origin !== localOrigin, (route) => route.abort())
  await context.route('**/api/subscribe', (route) => route.abort())
  await page.emulateMedia({ reducedMotion: 'reduce' })
})

test('pausing after a stall clears the field note loading state', async ({ page }) => {
  await page.goto(postPath)
  const player = page.locator('.field-note-audio')
  await expect(player).toBeVisible()

  await player.locator('audio').evaluate((audio) => {
    audio.dispatchEvent(new Event('waiting'))
  })
  await expect(player).toHaveAttribute('aria-busy', 'true')
  await expect(player.locator('[aria-live="polite"]')).toHaveText('Loading field note audio')

  await player.locator('audio').evaluate((audio) => {
    audio.dispatchEvent(new Event('pause'))
  })
  await expect(player).not.toHaveAttribute('aria-busy', 'true')
  await expect(player.locator('[aria-live="polite"]')).toHaveText('')
})
