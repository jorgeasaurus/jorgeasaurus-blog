import { expect, test } from '@playwright/test'

/*
  Audit baseline 2026-12-05, phase 1: CRO-1 (dead project links), A11Y-1
  (scrollable code), A11Y-2 (task-list labels), A11Y-4 (in-page anchors),
  A11Y-5 (empty header cell, hero alt).
*/

test.beforeEach(async ({ context, baseURL }) => {
  const localOrigin = new URL(baseURL!).origin
  await context.route((url) => url.origin !== localOrigin, (route) => route.abort())
})

test('CRO-1: the two projects with dead links are gone and the Hydration Kit repo link is current', async ({ page }) => {
  await page.goto('/projects')
  await expect(page.locator('.project-card').first()).toBeVisible()
  const hrefs = await page.locator('.project-link').evaluateAll((links) => links.map((link) => link.getAttribute('href')))
  expect(hrefs.length).toBeGreaterThan(15)
  expect(hrefs).not.toContain('https://graphexplorerpl.us/')
  expect(hrefs).not.toContain('https://github.com/jorgeasaurus/PS-MDR')
  await expect(page.getByRole('heading', { name: 'Graph Explorer Plus' })).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'PS-MDR' })).toHaveCount(0)

  for (const path of ['/ai-agents-changed-how-i-build-things', '/bootstrap-your-intune-tenant-in-a-single-command']) {
    await page.goto(path)
    await expect(page.locator('.post-content')).toBeVisible()
    await expect(page.locator('.post-content a[href*="Intune-Hydration-Kit"]')).toHaveCount(0)
    await expect(page.locator('.post-content a[href="https://github.com/jorgeasaurus/IntuneHydrationKit"]')).not.toHaveCount(0)
  }
})

test('A11Y-1: every scrollable code block is a focusable, named region', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  for (const path of [
    '/export-bitlocker-keys-before-deleting-stale-entra-devices',
    '/automating-device-management-with-powershell-function-invoke-appinstalleddevicesgroup',
    '/bitlocker-startup-pin-after-autopilot',
  ]) {
    await page.goto(path)
    await expect(page.locator('.post-content pre').first()).toBeAttached()
    const read = () => page.locator('.post-content pre').evaluateAll((nodes) => nodes
      .filter((node) => node.scrollWidth > node.clientWidth + 1)
      .map((node) => ({ tabindex: node.getAttribute('tabindex'), role: node.getAttribute('role'), label: node.getAttribute('aria-label') })))
    // The built page draws the blocks before the script measures which ones
    // scroll (SEO-1); wait for it to have done so.
    await expect.poll(async () => (await read()).every((block) => block.tabindex === '0'), { message: path }).toBe(true)
    const blocks = await read()
    expect(blocks.length, path).toBeGreaterThan(0)
    for (const block of blocks) {
      expect(block.tabindex).toBe('0')
      expect(block.role).toBe('region')
      expect(block.label).toMatch(/^(Code sample|.+ code sample)$/)
    }
  }
})

test('A11Y-2: task-list checkboxes are read-only and labelled by their item text', async ({ page }) => {
  await page.goto('/export-bitlocker-keys-before-deleting-stale-entra-devices')
  await expect(page.locator('.post-content')).toBeVisible()
  const boxes = page.locator('.post-content li.task-list-item input[type="checkbox"]')
  expect(await boxes.count()).toBeGreaterThanOrEqual(5)
  for (const box of await boxes.all()) {
    await expect(box).toBeDisabled()
    const label = await box.evaluate((input) => input.closest('label')?.textContent?.trim() ?? '')
    expect(label.length).toBeGreaterThan(10)
  }
  await expect(page.getByRole('checkbox', { name: /Devices are retired in Intune first/ })).toHaveCount(1)
})

test('A11Y-4: every in-page link names a heading, and a link in another slug style reaches it', async ({ page }) => {
  await page.goto('/powershell-try-catch-misses-errors')
  await expect(page.locator('.post-content')).toBeVisible()
  const dangling = await page.locator('.post-frame a[href^="#"]').evaluateAll((links) => links
    .map((link) => link.getAttribute('href')!.slice(1))
    .filter((id) => !document.getElementById(decodeURIComponent(id))))
  expect(dangling).toEqual([])
  const id = 'windows-powershell-5-1-differences-documentation-only'
  await expect(page.locator(`.post-content a[href="#${id}"]`)).not.toHaveCount(0)

  // A deep link in the old style still lands on the heading.
  await page.goto('/powershell-try-catch-misses-errors#windows-powershell-51-differences-documentation-only')
  await expect.poll(() => page.locator(`#${id}`).evaluate((heading) => {
    const top = heading.getBoundingClientRect().top
    return top >= 0 && top < window.innerHeight
  })).toBe(true)
})

test('A11Y-5: the corner header cell has text and the token-sync hero has alt text', async ({ page }) => {
  await page.goto('/microsoft-graph-delegated-vs-application-permissions')
  await expect(page.locator('.post-content table').first()).toBeAttached()
  const empty = await page.locator('.post-content th').evaluateAll((cells) => cells.filter((cell) => !cell.textContent?.trim()).length)
  expect(empty).toBe(0)
  await expect(page.locator('.post-content th .visually-hidden').first()).toHaveText('Aspect')

  await page.goto('/syncing-abm-and-vpp-tokens-with-intune-a-powershell-script-for-the-lazy-admin')
  await expect(page.locator('.post-hero-figure img')).toHaveAttribute('alt', 'An iPhone lying on a wooden table, showing its home screen')
})
