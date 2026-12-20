import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import axe from 'axe-core'

/*
  A11Y-6: a post with several scrollable code blocks of the same language
  must not give each <pre> the same region landmark name, and each
  scrollable block must still take keyboard focus.
*/

const axeSource = readFileSync(new URL('../node_modules/axe-core/axe.min.js', import.meta.url), 'utf8')

test.beforeEach(async ({ context, baseURL }) => {
  const localOrigin = new URL(baseURL!).origin
  await context.route((url) => url.origin !== localOrigin, (route) => route.abort())
})

async function axeViolations(page: import('@playwright/test').Page, rules: string[]) {
  await page.addScriptTag({ content: axeSource })
  return page.evaluate(async (ruleIds) => {
    const results = await (window as unknown as { axe: typeof axe }).axe.run(document, {
      runOnly: { type: 'rule', values: ruleIds },
    })
    return results.violations.map((violation) => ({
      id: violation.id,
      nodes: violation.nodes.map((node) => node.target),
    }))
  }, rules)
}

test('A11Y-6: scrollable code blocks stay unique landmarks and keyboard-focusable', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  for (const path of ['/', '/powershell-try-catch-misses-errors']) {
    await page.goto(path)
    await expect(page.locator('h1').first()).toBeVisible()
    if (path !== '/') {
      await expect(page.locator('.post-content pre').first()).toBeAttached()
      await expect.poll(async () => page.locator('.post-content pre').evaluateAll((nodes) =>
        nodes.filter((node) => node.scrollWidth > node.clientWidth + 1).every((node) => node.getAttribute('tabindex') === '0'),
      )).toBe(true)
      const regions = await page.locator('pre[role="region"]').evaluateAll((nodes) =>
        nodes.map((node) => node.getAttribute('aria-label')),
      )
      expect(regions, path).toEqual([])
    }
    expect(await axeViolations(page, ['landmark-unique', 'scrollable-region-focusable']), path).toEqual([])
  }
})
