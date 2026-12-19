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

test('a stale play rejection does not reset a later playback state', async ({ page }) => {
  await page.goto(postPath)
  const player = page.locator('.field-note-audio')
  await expect(player).toBeVisible()

  await player.locator('audio').evaluate((audio) => {
    const original = audio.play.bind(audio)
    audio.play = () =>
      original().then(
        () =>
          new Promise((_, reject) => {
            window.setTimeout(() => {
              reject(new DOMException('stale play', 'AbortError'))
            }, 200)
          }),
      )
  })

  await page.getByRole('button', { name: 'Play field note audio' }).click()
  await expect(page.getByRole('button', { name: 'Pause field note audio' })).toBeVisible()
  await page.waitForTimeout(350)
  await expect(player.locator('audio')).toHaveJSProperty('paused', false)
  await expect(page.getByRole('button', { name: 'Pause field note audio' })).toBeVisible()
})
