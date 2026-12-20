import { expect, test } from '@playwright/test'
import { readingMinutesBySlug } from '../src/generated/readingMinutes'
import { decodePng } from './contrast.mjs'
import { toListing } from './field.mjs'

const post = 'powershell-try-catch-misses-errors'

// The reading status shows only from 1320px wide and opens with the reading
// time, so there the byline leaves it out; a laptop or a phone learns it
// from the byline. Seen or read aloud, it is given once at any width.
test('the reading time is given once: by the byline, or from 1320px by the reading status', async ({ page }) => {
  for (const width of [390, 1280, 1319, 1320, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    for (const slug of [post, 'ai-agents-changed-how-i-build-things']) {
      await page.goto(`/${slug}`)
      const minutes = readingMinutesBySlug[slug]
      expect(minutes, slug).toBeGreaterThan(0)
      const where = `${slug} at ${width}`
      const time = `${minutes} min read`
      const byline = page.locator('.post__header .post-byline .post-byline__dates').getByText(time, { exact: true })
      const status = page.locator('.reading-status')
      if (width >= 1320) {
        await expect(status, where).toBeVisible()
        await expect(status, where).toHaveText(time)
        await expect(byline, where).toBeHidden()
      } else {
        await expect(byline, where).toBeVisible()
        await expect(status, where).toBeHidden()
      }
      const spoken = (await page.locator('body').ariaSnapshot()).match(/\b\d+ min read\b/g)
      expect(spoken, where).toEqual([time])
    }
  }
})

// Small monospace type is kept for code and for dates and metadata lines:
// code, its language label and Copy, an article's dates, the lead's meta
// line, the tag line and an archive row's date. Capitals are kept for the
// code labels and the article's dates. Every other label is in the sans.
// The landing's dials are the one other place, read like an instrument.
const dials = '.converge__meter, .plane__readout'
const monoAllowed = `pre, code, kbd, .code-block__header, .post-card-date, .post-card__meta, .post-tags, .archive-row__date, .brand-prompt, ${dials}, .plane__steps h3 > span, .plane__count`
const capsAllowed = `.code-block__header, .post-card-date, ${dials}`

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

// The controls and fields are set at 14px, a button as much as a link drawn
// as one: Notify me, Clear search and the image's Close among them. A
// button's own font reset does not outrank that. The filter pills are chips
// set a step smaller.
test('every control is set at the controls\' 14px', async ({ page }) => {
  const paths = ['/', `/${post}`, '/?q=zzqqxxnomatch', '/topics/intune?q=zzqqxxnomatch', '/ai-agents-changed-how-i-build-things']
  const sizes = (path: string) => page.locator('.control:not(.category-pill), .email-field input').evaluateAll((elements, path) => elements
    .filter((element) => element.getBoundingClientRect().width > 0)
    .map((element) => `${path} ${element.tagName.toLowerCase()} ${(element.getAttribute('aria-label') ?? element.textContent)!.trim()} ${getComputedStyle(element).fontSize}`), path)
  const seen: string[] = []
  for (const path of paths) {
    await page.goto(path)
    await expect(page.locator('main h1')).toBeVisible()
    // The built HTML is the whole listing; the script applies the search.
    if (path.includes('?q=')) await expect(page.getByRole('button', { name: 'Clear search' })).toBeVisible()
    seen.push(...await sizes(path))
  }
  // The image opens once the script has taken over the page.
  await expect.poll(() => page.evaluate(() => Object.keys(document.querySelector('#root main') ?? {}).some((key) => key.startsWith('__react')))).toBe(true)
  await page.getByRole('button', { name: /^Open image/ }).first().click()
  await expect(page.locator('dialog.image-lightbox')).toBeVisible()
  seen.push(...await sizes('lightbox'))
  for (const name of ['Notify me', 'Clear search', 'Copy link', 'Close expanded image']) {
    expect(seen.some((line) => line.includes(` button ${name} `)), name).toBe(true)
  }
  expect(seen.filter((line) => !line.endsWith(' 14px'))).toEqual([])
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

// Four radii: sheets and the panels that float like them (28px, 22px on a
// phone), blocks and rows inside a sheet (14px), marks inside a line of
// text (6px), and the pill (999px). The tagline on the listing's band belongs
// to the listing's hero, which is styled apart from this scale.
test('every rounded corner is on the radius scale', async ({ page }) => {
  const paths = ['/', '/topics/intune', '/topics', `/${post}`, '/intune-deployments-schedule-the-rollout', '/ai-agents-changed-how-i-build-things', '/projects', '/about']
  for (const width of [1440, 800, 390]) {
    await page.setViewportSize({ width, height: 900 })
    const scale = [0, 6, 14, width <= 720 ? 22 : 28, 999]
    for (const path of paths) {
      await page.goto(path)
      await expect(page.locator('h1').first()).toBeVisible()
      await expect(page.locator('.loading-inline')).toHaveCount(0)
      if (width <= 840 && path === `/${post}`) {
        await page.getByRole('button', { name: 'Menu' }).click()
        await expect(page.locator('#primary-menu')).toBeVisible()
      }
      const off = await page.evaluate((allowed) => {
        const found = new Set<string>()
        for (const element of document.querySelectorAll('body *')) {
          if (element.closest('.site-tagline')) continue
          const rect = element.getBoundingClientRect()
          if (rect.width === 0 || rect.height === 0) continue
          for (const pseudo of [null, '::before', '::after']) {
            const style = getComputedStyle(element, pseudo)
            if (pseudo && (style.content === 'none' || style.content === 'normal')) continue
            for (const corner of [style.borderTopLeftRadius, style.borderTopRightRadius, style.borderBottomRightRadius, style.borderBottomLeftRadius]) {
              if (/^\d+(\.\d+)?px$/.test(corner) && allowed.includes(Number.parseFloat(corner))) continue
              found.add(`${element.tagName.toLowerCase()}.${[...element.classList].join('.')}${pseudo ?? ''} ${corner}`)
            }
          }
        }
        return [...found]
      }, scale)
      expect(off, `${path} at ${width}`).toEqual([])
    }
  }
})

function luminance([r, g, b]: number[]) {
  const [R, G, B] = [r, g, b].map((channel) => {
    const value = channel / 255
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * R + 0.7152 * G + 0.0722 * B
}

// In light the paper sheets sit on a page a clear step darker, so a sheet's
// edge reads at a glance. Read from the screen: the page beside a sheet and
// the sheet just inside its edge, below the listing's band. (Dark keeps
// every value it had: tests/light-scheme.spec.ts.)
for (const [name, path, sheet] of [['an article', `/${post}`, '.post-frame'], ['the listing', '/', '.post-sheet']] as const) {
  test(`in light the sheet stands apart from the page on ${name}`, async ({ browser, baseURL }) => {
    const context = await browser.newContext({ baseURL, colorScheme: 'light', viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 })
    await context.route((url) => url.origin !== new URL(baseURL!).origin, (route) => route.abort())
    const page = await context.newPage()
    await page.goto(path)
    await expect(page.locator(sheet)).toBeVisible()
    await page.addStyleTag({ content: '*,*::before,*::after{animation:none !important;transition:none !important}' })
    if (path === '/') await toListing(page)
    await page.evaluate(() => window.scrollBy(0, 1200))
    const points = await page.locator(sheet).evaluate((element) => {
      const rect = element.getBoundingClientRect()
      const y = Math.round(window.innerHeight / 2)
      return { page: { x: Math.round(rect.left - 40), y }, sheet: { x: Math.round(rect.right - 12), y } }
    })
    const image = decodePng(await page.screenshot({ type: 'png' }))
    const read = ({ x, y }: { x: number, y: number }) => {
      const index = (y * image.width + x) * 4
      return [...image.pixels.slice(index, index + 3)]
    }
    const [paper, ground] = [read(points.sheet), read(points.page)]
    const ratio = (luminance(paper) + 0.05) / (luminance(ground) + 0.05)
    expect(ratio, `sheet rgb(${paper.join(',')}) on page rgb(${ground.join(',')})`).toBeGreaterThanOrEqual(1.2)
    await context.close()
  })
}
