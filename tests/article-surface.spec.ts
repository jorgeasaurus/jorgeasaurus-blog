import { expect, test, type Page } from '@playwright/test'
import { decodePng, maxChannelDelta } from './contrast.mjs'

const post = '/powershell-try-catch-misses-errors'
const social = [
  ['GitHub', 'https://github.com/jorgeasaurus'],
  ['LinkedIn', 'https://www.linkedin.com/in/jorgeasaurus/'],
  ['YouTube', 'https://www.youtube.com/@jorgeasaurus'],
] as const

test.beforeEach(async ({ context, baseURL }) => {
  const localOrigin = new URL(baseURL!).origin
  await context.route((url) => url.origin !== localOrigin, (route) => route.abort())
  await context.route('**/api/subscribe', (route) => route.abort())
})

async function settle(page: Page) {
  await page.addStyleTag({ content: '*,*::before,*::after{animation:none !important;transition:none !important}' })
  await page.evaluate(() => document.fonts.ready)
}

// Paints the page under every sheet a colour ('' restores its own).
async function paintPage(page: Page, background: string) {
  await page.evaluate((value) => {
    for (const element of [document.documentElement, document.body]) element.style.setProperty('background', value, 'important')
  }, background)
  await page.waitForTimeout(100)
}

for (const [width, height] of [[1440, 900], [390, 844]] as const) {
  test(`the article sheet and the chrome are solid at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await page.goto(post)
    await expect(page.locator('.post-content')).toBeVisible()
    await settle(page)

    const style = await page.evaluate(() => {
      const frame = document.querySelector('.post-frame')!
      const computed = getComputedStyle(frame)
      const rim = getComputedStyle(frame, '::before')
      const about = computed.getPropertyValue('--radius-sheet').trim()
      return {
        backdrop: computed.backdropFilter,
        color: computed.backgroundColor,
        radius: computed.borderTopLeftRadius,
        sheetRadius: about,
        rimContent: rim.content,
        rimHeight: rim.height,
        rimImage: rim.backgroundImage,
      }
    })
    expect(style.backdrop).toBe('none')
    expect(style.color).toBe('rgb(22, 33, 28)')
    expect(style.radius).toBe(style.sheetRadius)
    expect(style.rimContent).not.toBe('none')
    expect(style.rimHeight).toBe('1px')
    expect(style.rimImage).toContain('linear-gradient')

    // Paint the page a loud colour: the page around the sheet must change,
    // and neither the sheet nor the top bar may.
    const points = await page.evaluate(() => {
      const frame = document.querySelector('.post-frame')!.getBoundingClientRect()
      const nav = document.querySelector('.topbar')!.getBoundingClientRect()
      return {
        sheet: { x: frame.right - 12, y: Math.min(frame.top + 300, window.innerHeight - 40) },
        outside: { x: Math.max(4, frame.left - 5), y: frame.top + 300 },
        nav: { x: nav.left + nav.width / 2, y: nav.top + 6 },
      }
    })
    const before = decodePng(await page.screenshot({ type: 'png' }))
    await paintPage(page, 'rgb(255, 0, 200)')
    const after = decodePng(await page.screenshot({ type: 'png' }))
    expect(maxChannelDelta(before, after, points.sheet, 4)).toBeLessThanOrEqual(1)
    expect(maxChannelDelta(before, after, points.outside, 2)).toBeGreaterThan(60)
    expect(maxChannelDelta(before, after, points.nav, 2)).toBeLessThanOrEqual(1)

    // A long scroll leaves the colour under the text where it was.
    await paintPage(page, '')
    await page.evaluate(() => window.scrollBy(0, 2400))
    await page.waitForTimeout(100)
    const frameRight = await page.locator('.post-frame').evaluate((element) => element.getBoundingClientRect().right)
    const scrolled = decodePng(await page.screenshot({ type: 'png' }))
    const probe = { x: frameRight - 12, y: height / 2 }
    const index = (Math.round(probe.y) * scrolled.width + Math.round(probe.x)) * 4
    expect([...scrolled.pixels.slice(index, index + 3)]).toEqual([22, 33, 28])
  })
}

test('reading text, code, tables and quotes clear contrast on the solid sheet', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const checks: Array<[string, string, number]> = [
    [post, '.post-content > p', 12],
    [post, '.post-content a', 7],
    [post, '.post-content :not(pre) > code', 7],
    [post, '.post-content pre code', 7],
    [post, '.post-content .hljs-comment', 4.5],
    [post, '.code-block__language', 4.5],
    [post, '.wayfinder__list a', 4.5],
    [post, '.related-notes a span', 4.5],
    [post, '.post-card-date', 4.5],
    ['/intune-deployments-schedule-the-rollout', '.post-content th', 4.5],
    ['/intune-deployments-schedule-the-rollout', '.post-content td', 12],
    ['/ai-agents-changed-how-i-build-things', '.post-content blockquote', 7],
  ]
  for (const [path, selector, minimum] of checks) {
    if (page.url().endsWith(path) === false) {
      await page.goto(path)
      await expect(page.locator('.post-content')).toBeVisible()
    }
    const ratio = await page.locator(selector).first().evaluate((element) => {
      const parse = (value: string) => {
        const match = value.match(/rgba?\(([^)]+)\)/)
        if (!match) return [0, 0, 0, 0]
        const parts = match[1].split(/[ ,/]+/).filter(Boolean).map(Number)
        return [parts[0], parts[1], parts[2], parts[3] ?? 1]
      }
      const over = (top: number[], bottom: number[]) => [0, 1, 2].map((i) => top[i] * top[3] + bottom[i] * (1 - top[3]))
      // Composite every background from the sheet down to the element.
      const layers: number[][] = []
      let node: Element | null = element
      while (node && !node.classList.contains('glass-panel')) {
        layers.unshift(parse(getComputedStyle(node).backgroundColor))
        node = node.parentElement
      }
      let background = parse(getComputedStyle(node!).backgroundColor).slice(0, 3)
      for (const layer of layers) background = over(layer, background)
      const ink = over(parse(getComputedStyle(element).color), background)
      const luminance = (rgb: number[]) => {
        const [r, g, b] = rgb.map((channel) => {
          const value = channel / 255
          return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
        })
        return 0.2126 * r + 0.7152 * g + 0.0722 * b
      }
      const [light, dark] = [luminance(ink), luminance(background)].sort((a, b) => b - a)
      return (light + 0.05) / (dark + 0.05)
    })
    expect(ratio, `${selector} on ${path}`).toBeGreaterThanOrEqual(minimum)
  }
})

test('the footer carries the social links and the feed on every page', async ({ page }) => {
  for (const width of [1440, 320]) {
    await page.setViewportSize({ width, height: 900 })
    for (const path of ['/', '/about', '/projects', post, '/missing/route']) {
      await page.goto(path)
      await expect(page.locator('.loading-inline')).toHaveCount(0)
      await expect(page.locator('h1').first()).toBeVisible()
      const footer = page.locator('footer.site-footer')
      await expect(footer, `${path} at ${width}`).toHaveCount(1)
      await expect(page.getByRole('contentinfo'), `${path} at ${width}`).toHaveCount(1)
      await footer.scrollIntoViewIfNeeded()
      for (const [name, href] of social) {
        const link = footer.getByRole('link', { name, exact: true })
        await expect(link).toBeVisible()
        // On a post, the YouTube link says which post it was followed from (CRO-2).
        const expected = path === post && name === 'YouTube'
          ? `${href}?utm_source=jorgeasaur.us&utm_medium=blog&utm_campaign=${post.slice(1)}`
          : href
        await expect(link).toHaveAttribute('href', expected)
        await expect(link).toHaveAttribute('target', '_blank')
        await expect(link).toHaveAttribute('rel', 'noopener noreferrer')
      }
      const rss = footer.getByRole('link', { name: 'RSS', exact: true })
      await expect(rss).toBeVisible()
      await expect(rss).toHaveText('RSS')
      await expect(rss).toHaveAttribute('href', '/rss.xml')
      await expect(rss).toHaveAttribute('type', 'application/rss+xml')
      for (const name of ['GitHub', 'LinkedIn', 'YouTube', 'RSS']) {
        const box = await footer.getByRole('link', { name, exact: true }).boundingBox()
        expect(box!.width, `${name} width on ${path} at ${width}`).toBeGreaterThanOrEqual(44)
        expect(box!.height, `${name} height on ${path} at ${width}`).toBeGreaterThanOrEqual(44)
      }
      const contained = await footer.evaluate((element) => {
        const box = element.getBoundingClientRect()
        return [...element.querySelectorAll('a')].every((link) => {
          const rect = link.getBoundingClientRect()
          return rect.left >= box.left - 1 && rect.right <= box.right + 1 && rect.top >= box.top - 1 && rect.bottom <= box.bottom + 1
        })
      })
      expect(contained, `footer links inside the footer on ${path} at ${width}`).toBe(true)
      // The reading status shows from 1320px wide; narrower, there is nothing to clear.
      if (path === post && width >= 1320) {
        await expect(page.locator('.reading-status')).toBeVisible()
        await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
        await page.waitForTimeout(100)
        const clear = await page.evaluate(() => {
          const a = document.querySelector('.site-footer')!.getBoundingClientRect()
          const b = document.querySelector('.reading-status')!.getBoundingClientRect()
          return a.right <= b.left + 1 || a.left >= b.right - 1 || a.bottom <= b.top + 1 || a.top >= b.bottom - 1
        })
        expect(clear, `footer clear of the reading status at ${width}`).toBe(true)
      }
      // The photograph's credit is in the footer where the photograph shows.
      const credited = path === '/' ? 1 : 0
      await expect(footer.locator('.backdrop-credit'), `${path} at ${width}`).toHaveCount(credited)
      await expect(page.locator('.site-footer, .backdrop-credit').filter({ visible: true })).toHaveCount(1 + credited)
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1)).toBe(true)
    }
  }

  await page.goto('/about')
  const profile = page.locator('.profile-links')
  for (const [name, href] of social) {
    const link = profile.getByRole('link', { name, exact: true })
    await expect(link).toBeVisible()
    await expect(link).toHaveAttribute('href', href)
    await expect(link).toHaveAttribute('target', '_blank')
    await expect(link).toHaveAttribute('rel', 'noopener noreferrer')
    expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44)
  }
  const feed = profile.getByRole('link', { name: 'RSS Feed', exact: true })
  await expect(feed).toHaveAttribute('href', '/rss.xml')
  await expect(feed).toHaveAttribute('type', 'application/rss+xml')
  await expect(page.locator('head link[rel="alternate"][type="application/rss+xml"]')).toHaveAttribute('href', '/rss.xml')
})

test('reduced transparency keeps the article sheet the same solid colour', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto(post)
  await expect(page.locator('.post-content')).toBeVisible()
  expect(await page.locator('.post-frame').evaluate((element) => {
    const style = getComputedStyle(element)
    return [style.backgroundColor, style.backdropFilter]
  })).toEqual(['rgb(22, 33, 28)', 'none'])
})
