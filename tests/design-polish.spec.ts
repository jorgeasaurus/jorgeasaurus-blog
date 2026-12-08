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

// Small monospace type is kept for code and for dates and metadata lines:
// code, its language label and Copy, an article's dates, the lead's meta
// line, the tag line and an archive row's date. Capitals are kept for the
// code labels and the article's dates. Every other label is in the sans.
const monoAllowed = 'pre, code, kbd, .code-block__header, .post-card-date, .post-card__meta, .post-tags, .archive-row__date, .brand-prompt'
const capsAllowed = '.code-block__header, .post-card-date'

test('small monospace capitals are kept for code and dates', async ({ page }) => {
  const paths = ['/', '/topics/intune', '/?tag=windows', '/topics', `/${post}`, '/intune-deployments-schedule-the-rollout', '/ai-agents-changed-how-i-build-things', '/projects', '/about']
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 })
    for (const path of paths) {
      await page.goto(path)
      await expect(page.locator('h1').first()).toBeVisible()
      await expect(page.locator('.loading-inline')).toHaveCount(0)
      const strays = await page.evaluate(({ mono, caps }) => {
        const found: string[] = []
        for (const element of document.querySelectorAll('body *')) {
          const rect = element.getBoundingClientRect()
          const style = getComputedStyle(element)
          if (rect.width === 0 || rect.height === 0 || style.visibility === 'hidden') continue
          const text = [...element.childNodes].filter((node) => node.nodeType === Node.TEXT_NODE).map((node) => node.textContent!.trim()).join(' ')
          const drawn: Array<[CSSStyleDeclaration, string]> = /[A-Za-z0-9]/.test(text) ? [[style, text]] : []
          for (const pseudo of ['::before', '::after']) {
            const box = getComputedStyle(element, pseudo)
            if (box.content !== 'none' && box.content !== 'normal' && /[A-Za-z0-9]/.test(box.content)) drawn.push([box, box.content])
          }
          for (const [box, words] of drawn) {
            const name = `${element.tagName.toLowerCase()}.${[...element.classList].join('.')} ${words.trim().slice(0, 24)}`
            if (/Plex Mono/.test(box.fontFamily) && !element.closest(mono)) found.push(`mono: ${name}`)
            if (box.textTransform === 'uppercase' && !element.closest(caps)) found.push(`capitals: ${name}`)
          }
        }
        return found
      }, { mono: monoAllowed, caps: capsAllowed })
      expect(strays, `${path} at ${width}`).toEqual([])
    }
  }
})

// Off the monospace, the Watch link and the Copy link button are still one
// pair: a button resets its own font, so the two labels are compared.
test('the article actions are set alike', async ({ page }) => {
  await page.goto(`/${post}`)
  const actions = page.locator('.post__header .article-action')
  await expect(actions).toHaveCount(2)
  const fonts = await actions.evaluateAll((elements) => elements.map((element) => {
    const style = getComputedStyle(element)
    return `${style.fontFamily} ${style.fontSize} ${style.fontWeight}`
  }))
  expect(new Set(fonts).size, fonts.join(' | ')).toBe(1)
})
