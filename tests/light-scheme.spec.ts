import { expect, test, type Browser, type Page } from '@playwright/test'
import { brightestWindow, darkestWindow, decodePng, maxChannelDelta, measureBrightestGlass, measureText } from './contrast.mjs'
import { waitForField } from './field.mjs'

/*
  The light interface: chosen by the reader's system alone. Every check here
  runs with `prefers-color-scheme: light` unless it says otherwise; the last
  ones pin the values dark reads.
*/

const post = '/powershell-try-catch-misses-errors'
const lightSheet = 'rgb(239, 244, 241)'
const darkSheet = 'rgb(22, 33, 28)'

test.use({ colorScheme: 'light' })

test.beforeEach(async ({ context, baseURL }) => {
  const localOrigin = new URL(baseURL!).origin
  await context.route((url) => url.origin !== localOrigin, (route) => route.abort())
  await context.route('**/api/subscribe', (route) => route.abort())
})

async function settle(page: Page) {
  await page.addStyleTag({ content: '*,*::before,*::after{animation:none !important;transition:none !important}' })
  await page.evaluate(() => document.fonts.ready)
}

async function waitForWallpaper(page: Page) {
  await page.evaluate(async () => {
    const image = getComputedStyle(document.querySelector('.wallpaper-stage')!).backgroundImage
    const match = image.match(/url\(["']?(.*?)["']?\)/)
    if (!match) return
    await new Promise<void>((resolve, reject) => {
      const loader = new Image()
      loader.onload = () => resolve()
      loader.onerror = () => reject(new Error('wallpaper failed'))
      loader.src = match[1]
    })
  })
}

test('small text on a sheet clears WCAG AA over the brightest and the darkest of the band in light', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/')
  await waitForField(page)
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).colorScheme)).toBe('light')
  for (const [label, pick] of [['brightest', brightestWindow], ['darkest', darkestWindow]] as const) {
    const reading = await measureBrightestGlass(page, pick)
    const described = [...reading.card, ...reading.hero]
      .map((sample) => `${sample.name} ${sample.ratio.toFixed(2)}:1 on rgb(${sample.background.join(',')})`)
      .join('; ')
    console.log(`light ${label} window ${reading.bright.x},${reading.bright.y} L=${reading.bright.luminance.toFixed(3)}; ${described}`)
    for (const sample of [...reading.card, ...reading.hero]) {
      expect(sample.ratio, `${sample.name} over the ${label} of the band`).toBeGreaterThanOrEqual(4.5)
    }
  }
  // The tagline sits on the band, where the field quiets round the hero.
  const tagline = await measureText(page, '.site-tagline', { frames: 3, interval: 300 })
  expect(tagline.ratio, `the tagline on rgb(${tagline.background.join(',')})`).toBeGreaterThanOrEqual(4.5)
})

test('the light top bar hides card text scrolling underneath', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/')
  await page.locator('.post-card--featured .post-card-title').scrollIntoViewIfNeeded()
  await page.evaluate(() => {
    const title = document.querySelector('.post-card--featured .post-card-title')!.getBoundingClientRect()
    const nav = document.querySelector('.topbar')!.getBoundingClientRect()
    window.scrollBy(0, title.top + title.height / 2 - (nav.top + nav.height / 2))
  })
  const point = await page.evaluate(() => {
    const rect = document.querySelector('.post-card--featured .post-card-title')!.getBoundingClientRect()
    return { x: rect.left + Math.min(40, rect.width / 3), y: rect.top + rect.height / 2 }
  })
  const covered = decodePng(await page.screenshot({ type: 'png' }))
  await page.locator('.post-card, .listing-tools, .post-archive, .newsletter-signup').evaluateAll((nodes) => {
    nodes.forEach((node) => { (node as HTMLElement).style.visibility = 'hidden' })
  })
  const clear = decodePng(await page.screenshot({ type: 'png' }))
  expect(maxChannelDelta(covered, clear, point, 8)).toBeLessThan(20)
})

for (const [width, height] of [[1440, 900], [390, 844]] as const) {
  test(`the light article sheet is opaque paper and the chrome is solid at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await page.goto(post)
    await expect(page.locator('.post-content')).toBeVisible()
    await settle(page)
    expect(await page.locator('.post-frame').evaluate((element) => {
      const style = getComputedStyle(element)
      return [style.backgroundColor, style.backdropFilter]
    })).toEqual([lightSheet, 'none'])

    const points = await page.evaluate(() => {
      const frame = document.querySelector('.post-frame')!.getBoundingClientRect()
      const nav = document.querySelector('.topbar')!.getBoundingClientRect()
      return {
        sheet: { x: frame.right - 12, y: Math.min(frame.top + 300, window.innerHeight - 40) },
        outside: { x: Math.max(4, frame.left - 5), y: frame.top + 300 },
        nav: { x: nav.left + nav.width / 2, y: nav.top + 6 },
      }
    })
    // Paint the page a loud colour: the page around the sheet must change,
    // and neither the sheet nor the top bar may.
    const before = decodePng(await page.screenshot({ type: 'png' }))
    await page.evaluate(() => {
      for (const element of [document.documentElement, document.body]) element.style.setProperty('background', 'rgb(255, 0, 200)', 'important')
    })
    await page.waitForTimeout(100)
    const after = decodePng(await page.screenshot({ type: 'png' }))
    expect(maxChannelDelta(before, after, points.sheet, 4)).toBeLessThanOrEqual(1)
    expect(maxChannelDelta(before, after, points.outside, 2)).toBeGreaterThan(60)
    expect(maxChannelDelta(before, after, points.nav, 2)).toBeLessThanOrEqual(1)

    const index = (Math.round(points.sheet.y) * after.width + Math.round(points.sheet.x)) * 4
    expect([...after.pixels.slice(index, index + 3)]).toEqual([239, 244, 241])
  })
}

test('light reading text, links, code, syntax, tables and quotes clear contrast on the paper', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const checks: Array<[string, string, number]> = [
    [post, '.post-content > p', 12],
    [post, '.post-content strong', 12],
    [post, '.post-content a', 7],
    [post, '.post-content :not(pre) > code', 7],
    [post, '.post-content pre code', 7],
    [post, '.post-content .hljs-comment', 4.5],
    [post, '.post-content .hljs-keyword', 4.5],
    [post, '.post-content .hljs-string', 4.5],
    [post, '.post-content .hljs-variable, .post-content .hljs-params, .post-content .hljs-number, .post-content .hljs-literal', 4.5],
    [post, '.post-content .hljs-built_in', 4.5],
    [post, '.code-block__language', 4.5],
    [post, '.code-block__copy', 4.5],
    [post, '.wayfinder__list a', 4.5],
    [post, '.wayfinder__list a[aria-current="location"]', 4.5],
    [post, '.related-notes a span', 4.5],
    [post, '.related-notes a strong', 7],
    [post, '.post-card-date', 4.5],
    [post, '.post__category', 4.5],
    [post, '.post__lede', 7],
    [post, '.newsletter-signup__field label', 4.5],
    ['/intune-deployments-schedule-the-rollout', '.post-content th', 4.5],
    ['/intune-deployments-schedule-the-rollout', '.post-content td', 12],
    ['/ai-agents-changed-how-i-build-things', '.post-content blockquote', 7],
    ['/ai-agents-changed-how-i-build-things', '.post-hero-figure figcaption, .post-inline-figure figcaption', 4.5],
  ]
  for (const [path, selector, minimum] of checks) {
    if (page.url().endsWith(path) === false) {
      await page.goto(path)
      await expect(page.locator('.post-content')).toBeVisible()
    }
    await expect(page.locator(selector).first(), `${selector} on ${path}`).toBeAttached()
    const ratio = await page.locator(selector).first().evaluate((element) => {
      const parse = (value: string) => {
        const match = value.match(/rgba?\(([^)]+)\)/)
        if (!match) return [0, 0, 0, 0]
        const parts = match[1].split(/[ ,/]+/).filter(Boolean).map(Number)
        return [parts[0], parts[1], parts[2], parts[3] ?? 1]
      }
      const over = (top: number[], bottom: number[]) => [0, 1, 2].map((i) => top[i] * top[3] + bottom[i] * (1 - top[3]))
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

/* The chrome is the sheet: its colour and edge in each scheme. */
const chromeTint = {
  light: { bar: lightSheet, status: lightSheet, menu: lightSheet },
  dark: { bar: darkSheet, status: darkSheet, menu: darkSheet },
} as const

test('the chrome is drawn light from its first render and follows the system', async ({ page }) => {
  // The bar's tint at the first frame that draws it. The built page holds the
  // bar before its stylesheet has loaded (SEO-1), and nothing is drawn until
  // then, so the tint is read at the first rendering opportunity rather than
  // when the bar is parsed.
  await page.addInitScript(() => {
    const seen: string[] = []
    ;(window as unknown as { tints: string[] }).tints = seen
    const observer = new MutationObserver(() => {
      const nav = document.querySelector('nav.topbar')
      if (!nav) return
      observer.disconnect()
      requestAnimationFrame(() => seen.push(getComputedStyle(nav).backgroundColor))
    })
    observer.observe(document, { subtree: true, childList: true })
  })
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto(post)
  await expect(page.locator('.post-content')).toBeVisible()
  const nav = page.locator('nav.topbar')
  const status = page.locator('.reading-status')
  const tint = (locator: typeof nav) => locator.evaluate((element) => getComputedStyle(element).backgroundColor)
  expect(await page.evaluate(() => (window as unknown as { tints: string[] }).tints)).toEqual([chromeTint.light.bar])
  expect(await tint(nav)).toBe(chromeTint.light.bar)
  expect(await tint(status)).toBe(chromeTint.light.status)
  expect(await page.locator('[data-theme], [data-glass]').count()).toBe(0)

  await page.emulateMedia({ colorScheme: 'dark' })
  expect(await tint(nav)).toBe(chromeTint.dark.bar)
  expect(await tint(status)).toBe(chromeTint.dark.status)
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).colorScheme)).toBe('dark')
  await page.emulateMedia({ colorScheme: 'light' })
  expect(await tint(nav)).toBe(chromeTint.light.bar)
  expect(errors).toEqual([])
})

for (const scheme of ['light', 'dark'] as const) {
  test(`the top bar, compact menu and reading status are solid sheets in ${scheme}`, async ({ browser, baseURL }) => {
    const context = await browser.newContext({ baseURL, colorScheme: scheme, viewport: { width: 390, height: 844 } })
    await context.route((url) => url.origin !== new URL(baseURL!).origin, (route) => route.abort())
    const page = await context.newPage()
    await page.goto(post)
    await expect(page.locator('.post-content')).toBeVisible()
    await page.getByRole('button', { name: 'Menu' }).click()
    await expect(page.locator('#primary-menu')).toBeVisible()
    const read = (selector: string) => page.locator(selector).evaluate((element) => {
      const style = getComputedStyle(element)
      return { tint: style.backgroundColor, backdrop: style.backdropFilter, children: element.querySelectorAll(':scope > .glass-plate, :scope > .lg-glass').length }
    })
    const [bar, menu] = [await read('nav.topbar'), await read('.topbar-menu')]
    expect(bar).toEqual({ tint: chromeTint[scheme].bar, backdrop: 'none', children: 0 })
    expect(menu).toEqual({ tint: chromeTint[scheme].menu, backdrop: 'none', children: 0 })
    // A hairline edge and a soft shadow keep the bar apart from the sheet under it.
    expect(await page.locator('nav.topbar').evaluate((element) => getComputedStyle(element).boxShadow)).toMatch(/0px 0px 0px 1px/)
    expect(await page.locator('nav.topbar').evaluate((element) => getComputedStyle(element, '::before').height)).toBe('1px')
    // The reading status shows from 1320px wide, so it is read where it shows.
    await page.setViewportSize({ width: 1440, height: 900 })
    await expect(page.locator('.reading-status')).toBeVisible()
    expect(await read('.reading-status')).toEqual({ tint: chromeTint[scheme].status, backdrop: 'none', children: 0 })
    await context.close()
  })
}

test('more contrast, reduced transparency and forced colours hold in light', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light', contrast: 'more' })
  await page.goto('/')
  const pill = page.locator('.category-pill').first()
  await expect(pill).toBeVisible()
  expect(await pill.evaluate((element) => getComputedStyle(element).borderTopColor)).toBe('rgba(11, 40, 24, 0.85)')
  expect(await page.locator('.archive-row__date').first().evaluate((element) => getComputedStyle(element).color)).toBe('rgb(0, 0, 0)')
  expect(await page.locator('.archive-row').first().evaluate((element) => getComputedStyle(element).borderTopColor)).toBe('rgba(11, 40, 24, 0.42)')

  await page.emulateMedia({ colorScheme: 'light', contrast: 'no-preference', reducedMotion: 'reduce' })
  await page.reload()
  await expect(pill).toBeVisible()
  expect(await page.locator('.listing-tools').evaluate((element) => {
    const style = getComputedStyle(element)
    return [style.backgroundColor, style.backdropFilter]
  })).toEqual([lightSheet, 'none'])
  await page.goto(post)
  await expect(page.locator('.post-content')).toBeVisible()
  expect(await page.locator('.post-frame').evaluate((element) => getComputedStyle(element).backgroundColor)).toBe(lightSheet)

  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'no-preference', forcedColors: 'active' })
  await page.goto('/')
  await expect(pill).toBeVisible()
  expect(await pill.evaluate((element) => Number.parseFloat(getComputedStyle(element).borderTopWidth))).toBeGreaterThanOrEqual(1)
  const all = page.getByRole('group', { name: 'Category quick filters' }).getByRole('link', { name: /^All\b/ })
  await all.focus()
  expect(await all.evaluate((element) => getComputedStyle(element).outlineStyle)).not.toBe('none')
})

async function readScheme(browser: Browser, baseURL: string, colorScheme: 'dark' | 'no-preference') {
  const context = await browser.newContext({ baseURL, colorScheme })
  await context.route((url) => url.origin !== new URL(baseURL).origin, (route) => route.abort())
  const page = await context.newPage()
  await page.goto(post)
  await expect(page.locator('.post-content')).toBeVisible()
  const values = await page.evaluate(() => {
    // Resolve each token through a property, so the build's minified
    // spelling of a value does not matter.
    const root = getComputedStyle(document.documentElement)
    const probe = document.createElement('div')
    document.body.append(probe)
    const color = (name: string) => {
      probe.style.color = `var(${name})`
      return getComputedStyle(probe).color
    }
    const values = {
      scheme: root.colorScheme,
      ink: ['--ink', '--ink-1', '--ink-2', '--ink-3', '--sprout', '--sprout-bright', '--deep-forest'].map(color),
      page: getComputedStyle(document.body).backgroundColor,
      washes: ['--wash-idle', '--wash-hover', '--wash-lit', '--well', '--hairline'].map(color),
      sheet: getComputedStyle(document.querySelector('.post-frame')!).backgroundColor,
      body: getComputedStyle(document.querySelector('.post-content > p')!).color,
      link: getComputedStyle(document.querySelector('.post-content a')!).color,
      code: getComputedStyle(document.querySelector('.post-content pre code')!).color,
      bar: getComputedStyle(document.querySelector('nav.topbar')!).backgroundColor,
      status: getComputedStyle(document.querySelector('.reading-status')!).backgroundColor,
    }
    probe.remove()
    return values
  })
  await context.close()
  return values
}

test('dark keeps every dark value', async ({ browser, baseURL }) => {
  const expected = {
    scheme: 'dark',
    // The dark interface's values (index.css and App.css): the ink it has
    // had since before the light scheme, on the flat page tone.
    ink: ['rgb(255, 255, 255)', 'rgb(247, 253, 249)', 'rgba(232, 246, 237, 0.86)', 'rgba(222, 240, 229, 0.78)', 'rgb(157, 240, 182)', 'rgb(215, 255, 227)', 'rgb(4, 8, 6)'],
    page: 'rgb(4, 8, 6)',
    washes: ['rgba(255, 255, 255, 0.055)', 'rgba(255, 255, 255, 0.1)', 'rgba(157, 240, 182, 0.2)', 'rgba(1, 5, 3, 0.58)', 'rgba(225, 255, 235, 0.1)'],
    sheet: darkSheet,
    body: 'rgb(247, 253, 249)',
    link: 'rgb(110, 231, 162)',
    code: 'rgb(232, 255, 240)',
    bar: chromeTint.dark.bar,
    status: chromeTint.dark.status,
  }
  expect(await readScheme(browser, baseURL!, 'dark')).toEqual(expected)
})

test('without a stated preference the chrome and the sheets agree on one scheme', async ({ browser, baseURL }) => {
  // prefers-color-scheme has only light and dark; a browser with no stated
  // preference reports one of them (Chromium reports light). Whatever it
  // reports, the chrome and the CSS tokens must agree.
  const values = await readScheme(browser, baseURL!, 'no-preference')
  const scheme = values.scheme as keyof typeof chromeTint
  expect(Object.keys(chromeTint)).toContain(scheme)
  expect(values.bar).toBe(chromeTint[scheme].bar)
  expect(values.status).toBe(chromeTint[scheme].status)
})

test('the social card is the same picture in light and dark', async ({ browser, baseURL }) => {
  const shot = async (colorScheme: 'light' | 'dark') => {
    const context = await browser.newContext({ baseURL, colorScheme, viewport: { width: 1200, height: 630 } })
    await context.route((url) => url.origin !== new URL(baseURL!).origin, (route) => route.abort())
    const page = await context.newPage()
    await page.goto('/social-card')
    await waitForWallpaper(page)
    await settle(page)
    await page.waitForTimeout(300)
    const image = await page.screenshot({ type: 'png' })
    await context.close()
    return image
  }
  const [light, dark] = [await shot('light'), await shot('dark')]
  expect(light.equals(dark)).toBe(true)
})
