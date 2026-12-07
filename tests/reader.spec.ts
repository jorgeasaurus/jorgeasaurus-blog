import { expect, test, type Page } from '@playwright/test'

async function expectNoHorizontalOverflow(page: Page) {
  const width = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }))
  expect(width.scrollWidth).toBeLessThanOrEqual(width.clientWidth + 1)
}

test.beforeEach(async ({ page, context, baseURL }) => {
  const localOrigin = new URL(baseURL!).origin
  await context.route((url) => url.origin !== localOrigin, (route) => route.abort())
  await context.route('**/api/subscribe', (route) => route.abort())
  await page.emulateMedia({ reducedMotion: 'reduce' })
})

test('category chips are the one category filter beside the search box: no dropdown, no keyword select', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('input[type="search"]')).toHaveCount(1)
  await expect(page.getByRole('searchbox', { name: 'Search posts' })).toHaveCount(1)
  await expect(page.locator('#field-note-category')).toHaveCount(0)
  await expect(page.locator('#field-note-tag')).toHaveCount(0)
  await expect(page.locator('main select')).toHaveCount(0)
  await expect(page.locator('.category-pill')).toHaveCount(4)
  // The chips are links to the topic hubs (SEO-3).
  const chip = (name: RegExp) => page.getByRole('group', { name: 'Category quick filters' }).getByRole('link', { name })
  const all = chip(/^All\b/)
  await all.focus()
  expect(await all.evaluate((element) => getComputedStyle(element).outlineStyle)).not.toBe('none')

  const intune = chip(/^Intune\b/)
  await intune.click()
  await expect(page).toHaveURL(/\/topics\/intune$/)
  await expect(page).not.toHaveURL(/[?&]q=/)
  await expect(intune).toHaveAttribute('aria-current', 'page')
  await expect(page.getByRole('heading', { name: 'Category: Intune' })).toHaveCount(0)

  // From a keyword's hub, a chip opens that category's hub.
  await page.goto('/?tag=windows')
  await expect(page).toHaveURL(/\/topics\/windows$/)
  await chip(/^Intune\b/).click()
  await expect(page).toHaveURL(/\/topics\/intune$/)
  await expect(page).not.toHaveURL(/[?&](page|tag|category)=/)

  await chip(/^PowerShell\b/).click()
  await expect(chip(/^PowerShell\b/)).toHaveAttribute('aria-current', 'page')
  await expect(page).toHaveURL(/\/topics\/powershell$/)
  await chip(/^All\b/).click()
  await expect(chip(/^All\b/)).toHaveAttribute('aria-current', 'page')
  await expect(page).toHaveURL(/\/$/)
})

test('homepage leads with the name and the latest note', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1, name: 'Jorgeasaurus' })).toBeVisible()
  await expect(page.locator('.hero-panel')).toHaveCount(0)
  await expect(page.getByText('Learn. Build. Automate.')).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Posts', exact: true })).toHaveCount(1)
  const card = page.locator('.post-card--featured')
  await expect(card).not.toContainText('Latest dispatch')
  await expect(card).not.toContainText(/No\. \d+/)
  await expect(card).toContainText('min read')
  await expect(card.locator('.post-card-desc')).not.toBeEmpty()
  await expect(card.locator('.post-card-cta')).toHaveCount(0)
  await expect(card.locator('.post-card__category')).toBeVisible()
  // The filters open the sheet and the lead follows them; its title comes
  // before its date.
  const order = await page.locator('.post-sheet > *').evaluateAll((nodes) => nodes.map((node) => node.className.split(' ')[0]))
  expect(order.slice(0, 2)).toEqual(['listing-tools', 'post-card'])
  const leadOrder = await card.evaluate((element) => {
    const title = element.querySelector('.post-card-title')!
    const date = element.querySelector('time')!
    return Boolean(title.compareDocumentPosition(date) & Node.DOCUMENT_POSITION_FOLLOWING)
      && date.getBoundingClientRect().top > title.getBoundingClientRect().bottom
  })
  expect(leadOrder).toBe(true)
  const newest = await page.evaluate(() => [...document.querySelectorAll('.archive-row time')].map((time) => time.getAttribute('datetime') ?? '').sort().at(-1) ?? '')
  const leadDate = (await card.locator('time').getAttribute('datetime')) ?? ''
  expect(leadDate >= newest).toBe(true)
  const signup = page.locator('.newsletter-signup')
  await expect(signup.getByRole('heading', { name: 'Get new field notes' })).toBeVisible()
  await expect(signup.getByText('Email list')).toHaveCount(0)
  // One line under the heading says what a subscriber gets (CRO-3); it used
  // to be held out of the form.
  await expect(signup.getByText(/No spam/)).toHaveText('No spam. Just new posts when they ship.')
  await page.goto('/this-post-does-not-exist')
  await expect(page.getByRole('heading', { name: 'Post Not Found' })).toBeVisible()
  await page.getByRole('link', { name: 'Back to home' }).click()
  await expect(page).toHaveURL(/\/$/)
})

test('article wayfinder, progress, code copy, and continuity controls', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  // Wide enough for the reading status to show beside the column.
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/ai-agents-changed-how-i-build-things')
  await expect(page.locator('.reading-progress')).toHaveCount(1)
  await expect(page.locator('.reading-status')).toBeVisible()
  await expect(page.locator('.reading-status')).toContainText(/min read|% read/)
  const toc = page.getByRole('navigation', { name: 'On this page' })
  await expect(page.locator('.wayfinder__label')).toHaveCount(0)
  const link = toc.getByRole('link', { name: 'The Real Change', exact: true })
  await expect(link).toBeVisible()
  await expect(page.locator('#the-real-change')).toHaveCount(1)
  await link.click()
  await expect(page).toHaveURL(/#the-real-change$/)
  await expect(page.locator('#the-real-change')).toBeFocused()
  const top = await page.locator('#the-real-change').evaluate((element) => element.getBoundingClientRect().top)
  expect(top).toBeGreaterThan(40)
  expect(top).toBeLessThan(220)
  await expect(link).toHaveAttribute('aria-current', 'location')

  await expect(page.locator('.reading-status')).not.toHaveAttribute('aria-hidden', 'true')
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight * 0.45))
  await expect.poll(() => page.locator('.reading-progress').evaluate((element) => {
    const match = /scaleX\(([^)]+)\)/.exec(element.style.transform)
    return match ? Number(match[1]) : 0
  })).toBeGreaterThan(0.15)
  await page.locator('.post-content').evaluate((element) => element.scrollIntoView({ block: 'end', behavior: 'auto' }))
  await expect(page.locator('.reading-status')).toHaveText('Complete')

  await expect(page.getByRole('button', { name: 'Copy link' })).toHaveCount(1)
  await page.getByRole('button', { name: 'Copy link' }).click()
  await expect(page.getByRole('button', { name: 'Copy link' })).toContainText('Copied')

  await expect(page.getByRole('heading', { name: 'Related field notes' })).toBeVisible()
  await expect(page.locator('.related-notes a').first()).toBeVisible()
})

// After the last paragraph: the YouTube links, the author, related notes and
// the signup, then the site footer. The outline and the top bar take the
// reader back up, so there is no Back to top, and related notes replace the
// older and newer links.
test('an article ends with its YouTube links, the author, related notes and the signup', async ({ page }) => {
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 })
    await page.goto('/microsoft-graph-delegated-vs-application-permissions')
    await expect(page.locator('.post-content')).toBeVisible()
    const article = page.locator('article')
    const blocks = [
      article.locator('.post-content'),
      article.getByRole('link', { name: 'Watch the walkthrough', exact: true }),
      article.getByRole('link', { name: /^Subscribe on YouTube/ }),
      article.getByRole('region', { name: 'About the author' }),
      article.getByRole('region', { name: 'Related field notes' }),
      article.getByRole('heading', { name: 'Get new field notes' }),
      page.getByRole('contentinfo'),
    ]
    const tops: number[] = []
    for (const block of blocks) {
      await expect(block).toBeVisible()
      tops.push(await block.evaluate((element) => element.getBoundingClientRect().top + window.scrollY))
    }
    expect(tops, `order at ${width}`).toEqual([...tops].sort((a, b) => a - b))
    await expect(page.getByRole('button', { name: 'Back to top' })).toHaveCount(0)
    await expect(page.getByRole('navigation', { name: 'Adjacent field notes' })).toHaveCount(0)
    await expect(page.getByRole('link', { name: /^(Older|Newer): / })).toHaveCount(0)
  }
})

test('code blocks name the language and copy the snippet', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.goto('/manage-vs-code-extensions-with-intune-remediations')
  await expect(page.locator('.code-block__language', { hasText: 'PowerShell' }).first()).toBeVisible()
  await expect(page.locator('.code-block__language', { hasText: 'JSON' }).first()).toBeVisible()
  await expect(page.locator('.code-block__language', { hasText: 'XML' }).first()).toBeVisible()
  const json = page.locator('.code-block').filter({
    has: page.locator('.code-block__language', { hasText: /^JSON$/ }),
  }).first()
  const copy = json.getByRole('button', { name: 'Copy code to clipboard' })
  await copy.scrollIntoViewIfNeeded()
  const box = await copy.boundingBox()
  expect(box?.width ?? 0).toBeGreaterThanOrEqual(44)
  expect(box?.height ?? 0).toBeGreaterThanOrEqual(44)
  await copy.click()
  await expect(copy).toContainText('Copied')
  await expect(json.locator('[aria-live="polite"]')).toHaveText('Copied')
  const pasted = await page.evaluate(() => navigator.clipboard.readText())
  expect(pasted.length).toBeGreaterThan(1)
})

test('image lightbox shows the caption, locks scroll, and restores focus', async ({ page }) => {
  await page.goto('/ai-agents-changed-how-i-build-things')
  const trigger = page.getByRole('button', { name: /Open image/ }).first()
  await trigger.scrollIntoViewIfNeeded()
  await trigger.click()
  const dialog = page.getByRole('dialog', { name: 'Expanded image preview' })
  await expect(dialog).toBeVisible()
  await expect(dialog).toHaveAttribute('aria-modal', 'true')
  await expect(dialog.getByText(/AI in the loop/)).toBeVisible()
  await expect.poll(() => page.evaluate(() => document.body.style.overflow)).toBe('hidden')
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(trigger).toBeFocused()
  await expect.poll(() => page.evaluate(() => document.body.style.overflow)).not.toBe('hidden')

  await trigger.click()
  await dialog.click({ position: { x: 4, y: 4 } })
  await expect(dialog).toHaveCount(0)
  await expect(trigger).toBeFocused()
})

test('wayfinder tracks the section reached by scrolling', async ({ page }) => {
  await page.goto('/ai-agents-changed-how-i-build-things')
  const current = page.locator('.wayfinder a[aria-current="location"]')
  await expect(current).toHaveText('The Problem Was Never Intelligence')
  await page.locator('#the-real-change').evaluate((element) => {
    const margin = Number.parseFloat(getComputedStyle(element).scrollMarginTop) || 0
    const top = element.getBoundingClientRect().top + window.scrollY - margin
    window.scrollTo(0, Math.max(0, top))
  })
  await expect(current).toHaveText('The Real Change')
  await page.locator('#the-real-change').evaluate((element) => {
    const top = element.getBoundingClientRect().top + window.scrollY - 16
    window.scrollTo(0, Math.max(0, top))
  })
  await expect(current).toHaveText('The Real Change')
})

test('a malformed fragment still renders the article', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto('/find-registry-uninstall-keys-with-powershell#100%')
  await expect(page.locator('.post-content')).toBeVisible()
  await expect(page.getByRole('heading', { level: 1 })).not.toHaveText('Post Not Found')
  expect(errors.join('\n')).not.toMatch(/URIError|URI malformed/)
})

test('continued ordered lists keep the authored start number', async ({ page }) => {
  await page.goto('/manage-vs-code-extensions-with-intune-remediations')
  const step = page.locator('.post-content > ol > li', { hasText: 'Before declaring retirement complete' })
  await step.scrollIntoViewIfNeeded()
  const marker = await step.evaluate((element) => {
    const list = element.closest('ol')
    return {
      start: list?.getAttribute('start'),
      reset: list instanceof HTMLElement ? list.style.counterReset : '',
      content: getComputedStyle(element, '::before').content,
    }
  })
  expect(marker).toEqual({ start: '6', reset: 'post-step 5', content: 'counter(post-step)' })
})

test('the narrow wayfinder paints above the page', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await page.goto('/ai-agents-changed-how-i-build-things')
  const toggle = page.getByRole('button', { name: /On this page/ })
  const hit = await toggle.evaluate((element) => {
    const bounds = element.getBoundingClientRect()
    const target = document.elementFromPoint(bounds.left + bounds.width / 2, bounds.top + bounds.height / 2)
    return Boolean(target && (target === element || element.contains(target)))
  })
  expect(hit).toBe(true)
})

test('a shared section link lands below the fixed navigation', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await page.goto('/ai-agents-changed-how-i-build-things#the-real-change')
  await expect.poll(async () => page.locator('#the-real-change').evaluate((element) => element.getBoundingClientRect().top)).toBeGreaterThan(40)
  expect(await page.locator('#the-real-change').evaluate((element) => element.getBoundingClientRect().top)).toBeLessThan(220)
})

test('a narrow wayfinder jump keeps the heading below the navigation', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.setViewportSize({ width: 375, height: 812 })
  await page.goto('/ai-agents-changed-how-i-build-things')
  await page.getByRole('button', { name: /On this page/ }).click()
  await page.getByRole('link', { name: 'The Real Change', exact: true }).click()
  await expect(page.locator('#the-real-change')).toBeFocused()
  await expect.poll(async () => page.evaluate(() => {
    const element = document.getElementById('the-real-change')
    if (!element) return false
    const top = element.getBoundingClientRect().top
    const y = window.scrollY
    return new Promise<boolean>((resolve) => {
      requestAnimationFrame(() => {
        resolve(Math.abs(window.scrollY - y) < 0.5 && top > 40 && top < 220)
      })
    })
  })).toBe(true)
})

for (const width of [375, 1440]) {
  test(`heading prompt stays on the first line at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await page.goto('/learn-intune-powershell-automation')
    const heading = page.locator('.post-content h2', { hasText: 'Apps, remediations, and reporting' })
    await heading.scrollIntoViewIfNeeded()
    const alignment = await heading.evaluate((element) => {
      const style = getComputedStyle(element)
      const marker = getComputedStyle(element, '::before')
      const borderTop = Number.parseFloat(style.borderTopWidth) || 0
      const borderLeft = Number.parseFloat(style.borderLeftWidth) || 0
      const bounds = element.getBoundingClientRect()
      const markerTop = bounds.top + borderTop + Number.parseFloat(marker.top)
      const markerHeight = Number.parseFloat(marker.height)
      const markerLeft = bounds.left + borderLeft + Number.parseFloat(marker.left)
      const markerRight = markerLeft + Number.parseFloat(marker.width)
      const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT, {
        acceptNode(node) {
          return node.textContent?.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP
        },
      })
      const text = walker.nextNode()
      if (!text) return null
      const range = document.createRange()
      range.setStart(text, 0)
      range.setEnd(text, 1)
      const line = range.getClientRects()[0]
      if (!line) return null
      return {
        content: marker.content,
        markerTop,
        markerBottom: markerTop + markerHeight,
        markerMid: markerTop + markerHeight / 2,
        markerRight,
        lineTop: line.top,
        lineBottom: line.bottom,
        lineLeft: line.left,
      }
    })
    expect(alignment).not.toBeNull()
    expect(alignment?.content).toBe('">"')
    expect(alignment!.markerMid).toBeGreaterThan(alignment!.lineTop)
    expect(alignment!.markerMid).toBeLessThan(alignment!.lineBottom)
    expect(alignment!.markerTop).toBeGreaterThanOrEqual(alignment!.lineTop - 2)
    expect(alignment!.markerRight).toBeLessThanOrEqual(alignment!.lineLeft + 1)
  })
}

test('wayfinder collapses on a narrow screen', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await page.goto('/ai-agents-changed-how-i-build-things')
  const toggle = page.getByRole('button', { name: /On this page/ })
  await expect(toggle).toHaveAttribute('aria-expanded', 'false')
  await expect(page.getByRole('link', { name: 'The Real Change', exact: true })).toBeHidden()
  await toggle.click()
  await expect(toggle).toHaveAttribute('aria-expanded', 'true')
  const link = page.getByRole('link', { name: 'The Real Change', exact: true })
  await expect(link).toBeVisible()
  await link.click()
  await expect(page.locator('#the-real-change')).toBeFocused()
})

test('the footer, and on the home page the backdrop credit, follow navigation and page content in tab order', async ({ page }) => {
  let releaseChunk = () => {}
  const chunkGate = new Promise<void>((resolve) => {
    releaseChunk = resolve
  })
  await page.route(/ai-agents-changed-how-i-build-things-[^/?#]+\.js/, async (route) => {
    await chunkGate
    await route.continue()
  })

  try {
    // Opened directly, the built page holds the article while its script is
    // held (SEO-1); reached from a link, the loading sheet stands in for it.
    await page.goto('/ai-agents-changed-how-i-build-things', { waitUntil: 'domcontentloaded' })
    await expect(page.locator('.post-content')).toBeVisible()
    await expect(page.locator('.loading-inline')).toHaveCount(0)
    await expectFooterFollowsPage(page, false)
    await page.goto('/')
    await expect.poll(() => page.evaluate(() => {
      const main = document.querySelector('#root main')
      return Boolean(main && Object.keys(main).some((key) => key.startsWith('__reactFiber$')))
    })).toBe(true)
    await page.locator('.archive-row__link[href="/ai-agents-changed-how-i-build-things"]').click()
    await expect(page.locator('.loading-inline')).toBeVisible()
    await expectFooterFollowsPage(page, false)
    releaseChunk()
    await expect(page.locator('.post-content')).toBeVisible()
    await expectFooterFollowsPage(page, false)

    for (const path of ['/', '/about', '/projects', '/missing/seo/route', '/missing-seo-regression-post']) {
      await page.goto(path)
      // Once React owns the page: a path with no built page of its own is
      // drawn afresh over the HTML it was served, which takes the focus with
      // it. The skip link adds a stop before the navigation (A11Y-3), so the
      // walk below is long enough to race that render.
      await expect.poll(() => page.evaluate(() => {
        const main = document.querySelector('#root main')
        return Boolean(main && Object.keys(main).some((key) => key.startsWith('__reactFiber$')))
      })).toBe(true)
      // The photograph, and so its credit, is on the home page only.
      await expectFooterFollowsPage(page, path === '/')
    }

    await page.goto('/social-card')
    await expect(page.locator('.backdrop-credit')).toHaveCount(0)
    await expect(page.locator('.wallpaper-stage')).toHaveCount(1)
  } finally {
    releaseChunk()
  }
})

async function expectFooterFollowsPage(page: Page, credited: boolean) {
  await expect(page.locator('.site-footer')).toHaveCount(1)
  await expect(page.locator('.backdrop-credit')).toHaveCount(credited ? 1 : 0)
  await page.evaluate(() => {
    const probe = document.createElement('button')
    probe.type = 'button'
    probe.tabIndex = 0
    probe.dataset.tabProbe = 'true'
    probe.style.position = 'absolute'
    probe.style.left = '-9999px'
    document.body.insertBefore(probe, document.body.firstChild)
    probe.focus()
  })
  // The skip link comes first (A11Y-3), then the navigation.
  await page.keyboard.press('Tab')
  await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(page.locator('nav[aria-label="Primary navigation"] .brand-link')).toBeFocused()
  await expect(page.locator('.site-footer :focus')).toHaveCount(0)
  await page.evaluate(() => document.querySelector('[data-tab-probe]')?.remove())

  const order = await page.evaluate(() => {
    const footer = document.querySelector('.site-footer')
    const nav = document.querySelector('nav[aria-label="Primary navigation"]')
    const main = document.querySelector('.blog-shell')
    if (!footer || !nav || !main) return null
    const following = Node.DOCUMENT_POSITION_FOLLOWING
    const content = [...main.children].filter((child) =>
      child !== footer
      && !child.classList.contains('wallpaper-stage')
      && !child.classList.contains('topbar')
      && !child.classList.contains('reading-progress')
      && !child.classList.contains('reading-status')
    )
    const nodes = [...document.querySelectorAll<HTMLElement>('a[href], button, input, select, textarea, [tabindex]')]
    const visible = nodes.filter((element) => {
      if (element.tabIndex < 0) return false
      if ('disabled' in element && element.disabled) return false
      if (element.closest('[aria-hidden="true"]')) return false
      const style = getComputedStyle(element)
      return style.display !== 'none' && style.visibility !== 'hidden'
    })
    const positive = visible
      .map((element, index) => ({ element, index, tab: element.tabIndex }))
      .filter((item) => item.tab > 0)
      .sort((a, b) => a.tab - b.tab || a.index - b.index)
      .map((item) => item.element)
    const sequence = [...positive, ...visible.filter((element) => element.tabIndex === 0)]
    const label = (element: HTMLElement) => {
      const group = element.closest('.backdrop-credit')
        ? 'credit'
        : element.closest('.site-footer')
          ? 'footer'
          : element.closest('nav[aria-label="Primary navigation"]')
          ? 'nav'
          : 'content'
      const name = (element.getAttribute('aria-label') || element.textContent || element.tagName).replace(/\s+/g, ' ').trim()
      return `${group}:${name}`
    }
    return {
      contentPrecedes: content.length > 0 && content.every((child) => Boolean(child.compareDocumentPosition(footer) & following)),
      navPrecedes: Boolean(nav.compareDocumentPosition(footer) & following),
      sequence: sequence.map(label),
    }
  })

  expect(order).not.toBeNull()
  expect(order!.navPrecedes).toBe(true)
  expect(order!.contentPrecedes).toBe(true)
  const footerAt = order!.sequence.findIndex((item) => item.startsWith('footer:'))
  const lastNavAt = order!.sequence.map((item, index) => (item.startsWith('nav:') ? index : -1)).filter((index) => index >= 0).at(-1) ?? -1
  const contentStops = order!.sequence
    .map((item, index) => (item.startsWith('content:') ? index : -1))
    .filter((index) => index >= 0)
  expect(footerAt).toBeGreaterThan(lastNavAt)
  expect(contentStops.length === 0 || Math.max(...contentStops) < footerAt).toBe(true)
  expect(order!.sequence.slice(footerAt)).toEqual([
    'footer:GitHub',
    'footer:LinkedIn',
    'footer:YouTube',
    'footer:RSS',
    ...(credited ? ['credit:Colchuck Lake', 'credit:Buidhe', 'credit:CC BY-SA 4.0'] : []),
  ])

  // Tab reaches the footer from the stop before it, and the credit from the feed.
  await page.evaluate(() => {
    const first = document.querySelector<HTMLElement>('.site-footer a')
    const nodes = [...document.querySelectorAll<HTMLElement>('a[href], button, input, select, textarea, [tabindex]')]
    const visible = nodes.filter((element) => {
      if (element.tabIndex < 0) return false
      if ('disabled' in element && element.disabled) return false
      if (element.closest('[aria-hidden="true"]')) return false
      const style = getComputedStyle(element)
      return style.display !== 'none' && style.visibility !== 'hidden'
    })
    const sequence = [
      ...visible.filter((element) => element.tabIndex > 0),
      ...visible.filter((element) => element.tabIndex === 0),
    ]
    sequence[sequence.indexOf(first!) - 1]?.focus()
  })
  await page.keyboard.press('Tab')
  await expect(page.locator('.site-footer').getByRole('link', { name: 'GitHub', exact: true })).toBeFocused()
  if (credited) {
    await page.locator('.site-footer').getByRole('link', { name: 'RSS', exact: true }).focus()
    await page.keyboard.press('Tab')
    await expect(page.getByRole('link', { name: 'Colchuck Lake', exact: true })).toBeFocused()
  }
}

test('publishes the Colchuck Lake backdrop credit', async ({ page }) => {
  await page.goto('/')
  const credit = page.locator('.backdrop-credit')
  await expect(credit).toBeVisible()
  await expect(credit).toContainText('Backdrop:')
  await expect(credit).toContainText('(cropped to 16:9, WebP)')

  const links = [
    ['Colchuck Lake', 'https://commons.wikimedia.org/wiki/File:Colchuck_Lake_(11_October_2024)_10.jpg'],
    ['Buidhe', 'https://commons.wikimedia.org/wiki/User:Buidhe'],
    ['CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0/'],
  ] as const

  for (const [name, href] of links) {
    const link = credit.getByRole('link', { name, exact: true })
    await expect(link).toHaveAttribute('href', href)
    await expect(link).toHaveAttribute('target', '_blank')
    await expect(link).toHaveAttribute('rel', 'noopener noreferrer')
  }

  // The reading status shows where the window leaves room beside the column.
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/ai-agents-changed-how-i-build-things')
  await expect(page.locator('.reading-status')).toBeVisible()
  await expect(credit).toHaveCount(0)
  await page.locator('.site-footer').scrollIntoViewIfNeeded()
  const separated = await page.evaluate(() => {
    const creditBox = document.querySelector('.site-footer')?.getBoundingClientRect()
    const statusBox = document.querySelector('.reading-status')?.getBoundingClientRect()
    if (!creditBox || !statusBox) return false
    const hits = (a: DOMRect, b: DOMRect) =>
      a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1
    const coversControl = [...document.querySelectorAll('.wayfinder a, .article-action, .pagination-link')]
      .some((element) => hits(creditBox, element.getBoundingClientRect()))
    return !hits(creditBox, statusBox) && !coversControl && getComputedStyle(document.querySelector('.site-footer')!).position !== 'fixed'
  })
  expect(separated).toBe(true)
  await expectNoHorizontalOverflow(page)

  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await expect(page.locator('.backdrop-credit')).toBeVisible()
  await expectNoHorizontalOverflow(page)

  await page.goto('/social-card')
  await expect(page.locator('.backdrop-credit')).toHaveCount(0)
  await expect(page.locator('.wallpaper-stage')).toHaveCount(1)
})

for (const width of [375, 768, 1024, 1440]) {
  test(`reader layout stays inside ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await page.goto('/')
    await expect(page.locator('.category-pills')).toBeVisible()
    await expectNoHorizontalOverflow(page)
    await page.goto('/manage-vs-code-extensions-with-intune-remediations')
    await expect(page.locator('.post-content')).toBeVisible()
    await expect(page.locator('.code-block').first()).toBeVisible()
    await expectNoHorizontalOverflow(page)
    if (width >= 1040) {
      await expect(page.locator('.wayfinder--dock')).toBeVisible()
    }
  })
}

test('article tables align headers with cells and stay inside the page', async ({ page }) => {
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 })
    await page.goto('/intune-compliance-to-conditional-access')
    const services = page.getByRole('table').filter({ hasText: 'Service' }).first()
    await services.scrollIntoViewIfNeeded()
    const header = services.getByRole('columnheader', { name: 'Service', exact: true })
    const label = services.getByRole('cell', { name: 'Conditional Access', exact: true })
    const alignment = await label.evaluate((element) => {
      const cellStyle = getComputedStyle(element)
      const table = element.closest('table')!
      const headerStyle = getComputedStyle(table.querySelector('th')!)
      const bordered = getComputedStyle(table.querySelector('tbody td')!)
      const range = document.createRange()
      range.selectNodeContents(element)
      return {
        headerAlign: headerStyle.textAlign,
        cellAlign: cellStyle.textAlign,
        verticalAlign: cellStyle.verticalAlign,
        border: Number.parseFloat(bordered.borderBottomWidth),
        paddingTop: Number.parseFloat(cellStyle.paddingTop),
        lines: range.getClientRects().length,
      }
    })
    expect(['left', 'start']).toContain(alignment.headerAlign)
    expect(['left', 'start']).toContain(alignment.cellAlign)
    expect(alignment.verticalAlign).toBe('top')
    // On a phone the rows stack into cards, ruled between rows rather than
    // cells (tests/post-readability.spec.ts).
    if (width === 1440) {
      expect(alignment.border).toBeGreaterThan(0)
      expect(alignment.paddingTop).toBeGreaterThanOrEqual(10)
      expect(alignment.lines).toBe(1)
    }
    await expect(header).toBeVisible()
    await expect(label).toBeVisible()
    const region = services.locator('xpath=..')
    // Named and focusable only while it scrolls sideways.
    const scrolls = await region.evaluate((element) => element.scrollWidth > element.clientWidth + 1)
    if (scrolls) await expect(region).toHaveAttribute('aria-label', 'Scrollable table')
    else await expect(region).not.toHaveAttribute('tabindex')
    const contained = await region.evaluate((element) => {
      const bounds = element.closest('.post-content')!.getBoundingClientRect()
      const rect = element.getBoundingClientRect()
      return rect.left >= bounds.left - 1 && rect.right <= bounds.right + 1
    })
    expect(contained).toBe(true)
    await expectNoHorizontalOverflow(page)
  }

  // Just above the phone layout, where tables stay tables, the widest one
  // scrolls sideways from the keyboard.
  await page.setViewportSize({ width: 640, height: 800 })
  await page.goto('/intune-compliance-to-conditional-access')
  const wide = page.getByRole('table').filter({ has: page.getByRole('columnheader', { name: 'Situation', exact: true }) })
  const region = wide.locator('xpath=..')
  await region.scrollIntoViewIfNeeded()
  await expect(region).toHaveAttribute('tabindex', '0')
  await region.focus()
  expect(await region.evaluate((element) => element.scrollWidth > element.clientWidth + 1)).toBe(true)
  await page.keyboard.press('ArrowRight')
  await expect.poll(() => region.evaluate((element) => element.scrollLeft)).toBeGreaterThan(0)
  await expectNoHorizontalOverflow(page)
  const severity = page.getByRole('columnheader', { name: 'Severity', exact: true })
  expect(await severity.evaluate((element) => getComputedStyle(element).textAlign)).toMatch(/left|start/)
})
