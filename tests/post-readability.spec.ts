import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import posts from '../src/content/posts'

// A reader who lands on a post from a search scans it for the answer and
// copies the code. These hold the page to that reader.
const post = '/powershell-try-catch-misses-errors'

// The posts whose source has a Markdown table (a header separator row).
const withTables = posts.map((entry) => entry.slug).filter((slug) =>
  /^\|(?:\s*:?-+:?\s*\|)+\s*$/m.test(readFileSync(new URL(`../src/content/${slug}.mdx`, import.meta.url), 'utf8')))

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

test('the reading status never covers the article column, and shows where there is room beside it', async ({ page }) => {
  await page.goto(post)
  await expect(page.locator('.post-content')).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
  const status = page.locator('.reading-status')
  for (let width = 320; width <= 1920; width += 20) {
    await page.setViewportSize({ width, height: 900 })
    // Halfway through the body, where the status counts the minutes left.
    const covers = await page.evaluate(async () => {
      const body = document.querySelector('.post-content')!
      window.scrollTo(0, body.getBoundingClientRect().top + window.scrollY + body.scrollHeight / 2)
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      const meter = document.querySelector('.reading-status')!
      if (!meter.checkVisibility()) return false
      const [a, b] = [meter.getBoundingClientRect(), body.getBoundingClientRect()]
      return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top
    })
    expect(covers, `at ${width}px`).toBe(false)
  }
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(status).toBeHidden()
  await page.setViewportSize({ width: 1440, height: 900 })
  await expect(status).toBeVisible()
  await expect(status).toHaveText(/min left/)
})

for (const [width, height] of [[1440, 900], [390, 844]] as const) {
  test(`code reads near the size of the prose and starts right under its label at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await page.goto(post)
    await expect(page.locator('.post-content .code-block').first()).toBeVisible()
    const code = await page.evaluate(() => {
      const size = (element: Element) => Number.parseFloat(getComputedStyle(element).fontSize)
      const block = document.querySelector('.post-content .code-block')!
      const lines = block.querySelector('pre code')!
      return {
        ratio: size(lines) / size(document.querySelector('.post-content > p')!),
        // From the top of the well to the first line of code: the label row.
        lead: lines.getBoundingClientRect().top - block.getBoundingClientRect().top,
      }
    })
    expect(code.ratio).toBeGreaterThanOrEqual(0.85)
    expect(code.lead).toBeLessThanOrEqual(52)
  })
}

test('on a phone every column of every table shows, each value under its column heading', async ({ page }) => {
  expect(withTables.length).toBeGreaterThan(0)
  await page.setViewportSize({ width: 390, height: 844 })
  for (const slug of withTables) {
    await page.goto(`/${slug}`)
    await expect(page.locator('.post-content')).toBeVisible()
    await page.evaluate(() => document.fonts.ready)
    const tables = await page.getByRole('table').all()
    expect(tables.length, slug).toBeGreaterThan(0)
    for (const table of tables) {
      // A screen reader still reads a table, with a heading per column.
      expect(await table.getByRole('columnheader').count(), slug).toBeGreaterThan(1)
      // Nothing scrolls, so the wrapper is no tab stop and names no scrolling.
      const region = table.locator('xpath=..')
      await expect(region).not.toHaveAttribute('tabindex')
      await expect(region).not.toHaveAttribute('aria-label')
      const problems = await table.evaluate((element) => {
        const wrapper = element.parentElement!
        const bounds = wrapper.getBoundingClientRect()
        const headings = [...element.querySelectorAll('thead th')].map((th) => th.textContent!.replace(/\s+/g, ' ').trim())
        const found: string[] = []
        if (wrapper.scrollWidth > wrapper.clientWidth + 1) found.push('scrolls sideways')
        for (const row of element.querySelectorAll('tbody tr')) {
          [...row.children].forEach((cell, index) => {
            const heading = headings[index]
            const box = cell.getBoundingClientRect()
            if (box.width === 0 || box.left < bounds.left - 1 || box.right > bounds.right + 1) found.push(`${heading}: outside the column`)
            if (cell.getAttribute('data-label') !== heading) found.push(`${heading}: labelled ${cell.getAttribute('data-label')}`)
            // The label takes its own line over the value.
            const range = document.createRange()
            range.selectNodeContents(cell)
            if (cell.textContent!.trim() && range.getBoundingClientRect().top - box.top < 12) found.push(`${heading}: no label over the value`)
          })
        }
        return found
      })
      expect(problems, slug).toEqual([])
    }
  }
})
