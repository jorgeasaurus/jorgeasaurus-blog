import { expect, test, type Page } from '@playwright/test'
import { decodePng, maxChannelDelta, measureBrightestGlass, measureText } from './contrast.mjs'

const minimumContrast = 4.5

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
})

test('subscribe modal stays closed and the inline form remains', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-10-24T16:00:00Z') })
  await page.goto('/')
  await page.clock.fastForward(20_000)
  await expect(page.locator('dialog, .newsletter-popup')).toHaveCount(0)
  const signup = page.locator('.content-area .newsletter-signup')
  await expect(signup.getByRole('heading', { name: 'Get new field notes' })).toBeVisible()
  const belowTheCards = await signup.evaluate((form) => {
    const card = document.querySelector('.content-area .post-archive .archive-row:last-child')
    return Boolean(card && (card.compareDocumentPosition(form) & Node.DOCUMENT_POSITION_FOLLOWING))
  })
  expect(belowTheCards).toBe(true)

  await page.goto('/learn-intune-powershell-automation')
  await expect(page.locator('.post-content')).toBeVisible()
  const inline = page.locator('article .newsletter-signup--inline')
  await expect(inline.getByRole('heading', { name: 'Get new field notes' })).toBeVisible()
  const belowTheBody = await inline.evaluate((form) => {
    const body = document.querySelector('.post-content')
    return Boolean(body && (body.compareDocumentPosition(form) & Node.DOCUMENT_POSITION_FOLLOWING))
  })
  expect(belowTheBody).toBe(true)
  await expect(page.locator('dialog, .newsletter-popup')).toHaveCount(0)
})

test('posts carry at most one quiet category label, quiet tag links on the lead, and no tag chips', async ({ page }) => {
  for (const path of ['/', '/?page=2', '/topics/intune']) {
    await page.goto(path)
    await expect(page.locator('main .post-card-tags, main .post-card-tags a')).toHaveCount(0)
    const lead = page.locator('.post-card--featured')
    await expect(lead).toHaveCount(1)
    const labels = lead.locator('.post-card__category')
    await expect(labels).toHaveCount(1)
    const style = await labels.evaluate((element) => {
      const computed = getComputedStyle(element)
      return { transform: computed.textTransform, size: Number.parseFloat(computed.fontSize), background: computed.backgroundColor }
    })
    expect(style.transform).toBe('none')
    expect(style.size).toBeLessThanOrEqual(13)
    expect(style.background).toBe('rgba(0, 0, 0, 0)')
    // A lead links to its note, its category and its tags, nothing else.
    // Tags are quiet lowercase links, not chips.
    const tags = lead.locator('.post-tags__link')
    const tagCount = await tags.count()
    expect(tagCount).toBeGreaterThan(0)
    expect(await lead.locator('a').count()).toBe(2 + tagCount)
    for (const tag of await tags.all()) {
      const href = await tag.getAttribute('href')
      expect(href).toBe(`/topics/${encodeURIComponent((await tag.textContent())!.trim())}`)
      const chip = await tag.evaluate((element) => {
        const computed = getComputedStyle(element)
        return { transform: computed.textTransform, size: Number.parseFloat(computed.fontSize), background: computed.backgroundColor, border: computed.borderTopWidth }
      })
      expect(chip).toEqual({ transform: 'none', size: style.size, background: 'rgba(0, 0, 0, 0)', border: '0px' })
    }
    // An archive row is one link, its title; no labels.
    const rowLinks = await page.locator('.archive-row').evaluateAll((rows) => rows.map((row) => row.querySelectorAll('a').length))
    expect(rowLinks.length).toBeGreaterThan(0)
    expect(new Set(rowLinks)).toEqual(new Set([1]))
  }
})

test('rss is in the top bar and the footer and the feed uses canonical urls', async ({ page }) => {
  await page.goto('/')
  const navRss = page.getByRole('navigation', { name: 'Primary navigation' }).getByRole('link', { name: 'RSS', exact: true })
  await expect(navRss).toHaveCount(1)
  await expect(navRss).toBeVisible()
  await expect(navRss).toHaveAttribute('href', '/rss.xml')
  await expect(navRss).toHaveAttribute('type', 'application/rss+xml')
  const rss = page.locator('footer.site-footer').getByRole('link', { name: 'RSS', exact: true })
  await rss.scrollIntoViewIfNeeded()
  await expect(rss).toBeVisible()
  await expect(rss).toHaveText('RSS')
  await expect(rss).toHaveAttribute('href', '/rss.xml')
  await expect(rss).toHaveAttribute('type', 'application/rss+xml')
  await expect(page.locator('head link[rel="alternate"]')).toHaveAttribute('type', 'application/rss+xml')
  await expect(page.locator('head link[rel="alternate"]')).toHaveAttribute('href', '/rss.xml')

  const response = await page.request.get('/rss.xml')
  expect(response.ok()).toBe(true)
  const xml = await response.text()
  const report = await page.evaluate((source) => {
    const doc = new DOMParser().parseFromString(source, 'application/xml')
    return {
      error: doc.querySelector('parsererror')?.textContent ?? '',
      version: doc.querySelector('rss')?.getAttribute('version') ?? '',
      links: [...doc.querySelectorAll('item > link')].map((node) => node.textContent ?? ''),
    }
  }, xml)
  expect(report.error).toBe('')
  expect(report.version).toBe('2.0')
  expect(report.links.length).toBeGreaterThan(10)
  for (const link of report.links) {
    expect(link).toMatch(/^https:\/\/www\.jorgeasaur\.us\/[a-z0-9-]+$/)
  }
})

test('one archive replaces the pager', async ({ page }) => {
  for (const path of ['/', '/?page=2']) {
    await page.goto(path)
    await expect(page.getByText('← Newer', { exact: true })).toHaveCount(0)
    await expect(page.getByText('Older →', { exact: true })).toHaveCount(0)
    await expect(page.locator('.pagination, .pagination-link, .pagination-link--disabled')).toHaveCount(0)
    const all = Number((await page.getByRole('group', { name: 'Category quick filters' }).getByRole('link', { name: /^All\b/ }).textContent())?.match(/\d+/)?.[0])
    await expect(page.locator('.post-card')).toHaveCount(1)
    await expect(page.locator('.archive-row')).toHaveCount(all - 1)
  }
})

test('the top bar holds the wordmark, five destinations and RSS just above 840px', async ({ page }) => {
  await page.setViewportSize({ width: 841, height: 800 })
  await page.goto('/')
  const nav = page.getByRole('navigation', { name: 'Primary navigation' })
  const navBox = await nav.boundingBox()
  expect(navBox).not.toBeNull()
  // CRO-4: Start here and Topics sit beside the pages every visit uses.
  expect(await nav.getByRole('link').allTextContents()).toEqual(['>Jorgeasaurus', 'Home', 'Start here', 'Topics', 'Projects', 'About', 'RSS'])
  await expect(nav.getByRole('link', { name: 'Home', exact: true })).toHaveAttribute('aria-current', 'page')
  await expect(nav.locator('[aria-current="page"]')).toHaveCount(1)
  for (const name of ['GitHub', 'LinkedIn', 'YouTube']) {
    await expect(nav.getByRole('link', { name, exact: true })).toHaveCount(0)
  }
  for (const name of ['Home', 'Start here', 'Topics', 'Projects', 'About', 'RSS']) {
    const link = nav.getByRole('link', { name, exact: true })
    await expect(link).toBeVisible()
    const box = await link.boundingBox()
    expect(box).not.toBeNull()
    expect(box!.x).toBeGreaterThanOrEqual(navBox!.x - 1)
    expect(box!.x + box!.width).toBeLessThanOrEqual(navBox!.x + navBox!.width + 1)
  }
  expect(await nav.evaluate((element) => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(1)
})

// The bar's labels that show, those set on more than one line, what is drawn
// past the bar's edge, and where the bar ends above the hero's name.
function topBar(page: Page) {
  return page.evaluate(() => {
    const nav = document.querySelector('nav.topbar')!
    const bar = nav.getBoundingClientRect()
    const drawn = (element: Element) => {
      const box = element.getBoundingClientRect()
      return box.width > 0 && box.height > 0
    }
    const lines = (element: Element) => {
      const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT)
      let most = 0
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (!node.textContent!.trim()) continue
        const range = document.createRange()
        range.selectNodeContents(node)
        most = Math.max(most, new Set([...range.getClientRects()].filter((box) => box.width > 0).map((box) => Math.round(box.top))).size)
      }
      return most
    }
    const links = [...nav.querySelectorAll('a.nav-link')].filter(drawn)
    const menu = nav.querySelector('#primary-menu')!
    return {
      labels: links.map((link) => link.textContent!.trim()),
      wrapped: [...nav.querySelectorAll('a, button')].filter(drawn).filter((element) => lines(element) > 1).map((element) => element.textContent!.trim()),
      outside: [...nav.querySelectorAll('*')].filter(drawn).filter((element) => {
        const box = element.getBoundingClientRect()
        return box.left < bar.left - 0.5 || box.right > bar.right + 0.5 || box.top < bar.top - 0.5 || box.bottom > bar.bottom + 0.5
      }).map((element) => `${element.tagName.toLowerCase()} ${element.textContent!.trim()}`),
      barRight: bar.right,
      barBottom: bar.bottom,
      nameTop: document.querySelector('main h1')!.getBoundingClientRect().top,
      menuLeft: menu.getBoundingClientRect().left,
      menuRight: menu.getBoundingClientRect().right,
      menuScroll: menu.scrollWidth - menu.clientWidth,
      viewport: window.innerWidth,
    }
  })
}

// The browser's own font size setting sets the root's size and what an em
// in a media query measures. At twice and three times the default, the bar
// folds into its menu before a label wraps or the row runs past its edge.
test('with the browser font size doubled or tripled, the top bar keeps every label on one line inside it', async ({ browser, baseURL }) => {
  const destinations = ['Home', 'Start here', 'Topics', 'Projects', 'About', 'RSS']
  for (const scale of [2, 3]) {
    for (const width of [1024, 1440]) {
      const where = `${scale}x at ${width}px`
      const context = await browser.newContext({ baseURL, viewport: { width, height: 900 } })
      const page = await context.newPage()
      const session = await context.newCDPSession(page)
      await session.send('Page.setFontSizes', { fontSizes: { standard: 16 * scale, fixed: 13 * scale } })
      await page.goto('/')
      await expect(page.locator('main h1')).toBeVisible()
      await page.evaluate(() => document.fonts.ready)
      expect(await page.evaluate(() => getComputedStyle(document.documentElement).fontSize)).toBe(`${16 * scale}px`)

      const closed = await topBar(page)
      expect(closed.wrapped, where).toEqual([])
      expect(closed.outside, where).toEqual([])
      expect(closed.barRight, where).toBeLessThanOrEqual(closed.viewport)
      expect(closed.barBottom, `${where}: the bar ends above the hero's name`).toBeLessThanOrEqual(closed.nameTop)

      const toggle = page.getByRole('navigation', { name: 'Primary navigation' }).getByRole('button', { name: 'Menu' })
      let shown = closed
      if (await toggle.isVisible()) {
        await toggle.click()
        await expect(page.locator('#primary-menu')).toBeVisible()
        shown = await topBar(page)
        expect(shown.wrapped, `${where}, menu open`).toEqual([])
        expect(shown.menuLeft, `${where}, menu open`).toBeGreaterThanOrEqual(0)
        expect(shown.menuRight, `${where}, menu open`).toBeLessThanOrEqual(shown.viewport)
        expect(shown.menuScroll, `${where}, menu open`).toBeLessThanOrEqual(0)
      }
      expect(shown.labels, where).toEqual(destinations)
      await context.close()
    }
  }
})

test('mobile header discloses navigation from one row', async ({ page }) => {
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 800 })
    await page.goto('/')
    const nav = page.getByRole('navigation', { name: 'Primary navigation' })
    const toggle = nav.getByRole('button', { name: 'Menu' })
    const menu = nav.locator('#primary-menu')
    const projects = menu.getByRole('link', { name: 'Projects', exact: true })
    await expect(nav.locator('.brand-name')).toHaveText('Jorgeasaurus')
    await expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await expect(toggle).toHaveAttribute('aria-controls', 'primary-menu')
    await expect(menu).toBeHidden()
    expect(await menu.locator('a').first().evaluate((element) => element.closest('[hidden]') !== null)).toBe(true)
    // The skip link comes first (A11Y-3), then the bar.
    await page.keyboard.press('Tab')
    await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(nav.locator('.brand-link')).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(toggle).toBeFocused()
    await page.keyboard.press('Tab')
    expect(await page.evaluate(() => document.activeElement?.closest('#primary-menu') == null)).toBe(true)
    const bar = await nav.boundingBox()
    expect(bar!.height).toBeLessThan(76)
    expect(await nav.evaluate((element) => element.scrollWidth <= element.clientWidth + 1)).toBe(true)

    await toggle.click()
    await expect(toggle).toHaveAttribute('aria-expanded', 'true')
    await page.keyboard.press('Tab')
    await expect(menu.getByRole('link', { name: 'Home', exact: true })).toBeFocused()
    expect(await menu.getByRole('link').allTextContents()).toEqual(['Home', 'Start here', 'Topics', 'Projects', 'About', 'RSS'])
    await expect(menu.getByRole('link', { name: 'RSS', exact: true })).toHaveAttribute('href', '/rss.xml')
    await expect(menu.getByRole('link', { name: 'RSS', exact: true })).toHaveAttribute('type', 'application/rss+xml')
    for (const name of ['GitHub', 'LinkedIn', 'YouTube']) {
      await expect(nav.getByRole('link', { name, exact: true })).toHaveCount(0)
    }
    for (const name of ['Home', 'Start here', 'Topics', 'Projects', 'About', 'RSS']) {
      const link = nav.getByRole('link', { name, exact: true })
      await expect(link).toBeVisible()
      const box = await link.boundingBox()
      expect(box).not.toBeNull()
      expect(box!.height).toBeGreaterThanOrEqual(44)
      expect(box!.x).toBeGreaterThanOrEqual(-1)
      expect(box!.x + box!.width).toBeLessThanOrEqual(width + 1)
      expect(await link.evaluate((element) => {
        const rect = element.getBoundingClientRect()
        return document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2) === element
          || element.contains(document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2))
      })).toBe(true)
    }
    await page.keyboard.press('Escape')
    await expect(toggle).toBeFocused()
    await expect(projects).toBeHidden()

    await toggle.click()
    await projects.click()
    await expect(page).toHaveURL(/\/projects$/)
    await expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await expect(toggle).toBeFocused()
    await page.goBack()
    await expect(page).toHaveURL(/\/$/)
    await expect(toggle).toHaveAttribute('aria-expanded', 'false')

    await toggle.click()
    await menu.getByRole('link', { name: 'Home', exact: true }).click()
    await expect(page).toHaveURL(/\/$/)
    await expect(toggle).toBeFocused()
    await expect(toggle).toHaveAttribute('aria-expanded', 'false')

    await page.goto('/?page=2')
    await toggle.click()
    await page.goBack()
    await expect(page).toHaveURL(/\/$/)
    await expect(toggle).toHaveAttribute('aria-expanded', 'false')

    // The lead sits under the open menu; a row further down is a link outside it.
    const leadHref = await page.locator('.post-card-link').first().getAttribute('href')
    await toggle.click()
    await page.locator('.archive-row__link').nth(4).click()
    await expect(page).not.toHaveURL(/\/$/)
    await expect(toggle).toHaveAttribute('aria-expanded', 'false')
    // The rest runs on the newest note, as it did when the lead was the first link.
    await page.goto(leadHref!)

    await toggle.click()
    await page.evaluate(() => {
      document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
    })
    await expect(toggle).toBeFocused()
    await expect(projects).toBeHidden()

    await page.evaluate(() => { document.documentElement.style.fontSize = '22px' })
    expect(await nav.locator('.brand-name').evaluate((element) => element.scrollWidth <= element.clientWidth + 1)).toBe(true)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1)).toBe(true)
    await page.evaluate(() => { document.documentElement.style.fontSize = '' })
  }

  await page.setViewportSize({ width: 667, height: 320 })
  await page.goto('/')
  const landscape = page.getByRole('navigation', { name: 'Primary navigation' })
  await landscape.getByRole('button', { name: 'Menu' }).click()
  const landscapeMenu = landscape.locator('#primary-menu')
  const bounds = await landscapeMenu.evaluate((element) => ({
    client: element.clientHeight,
    scroll: element.scrollHeight,
    overflowY: getComputedStyle(element).overflowY,
    maxHeight: Number.parseFloat(getComputedStyle(element).maxHeight),
    bottom: element.getBoundingClientRect().bottom,
    view: window.innerHeight,
  }))
  // Five destinations and RSS fit a landscape phone whole (in two columns);
  // were the list ever taller than the space under the bar, it would scroll
  // inside the menu.
  expect(bounds.scroll).toBeLessThanOrEqual(bounds.client + 1)
  expect(bounds.overflowY).toBe('auto')
  expect(bounds.maxHeight).toBeLessThanOrEqual(bounds.view)
  expect(bounds.bottom).toBeLessThanOrEqual(bounds.view + 1)
  await landscapeMenu.getByRole('link', { name: 'About', exact: true }).focus()
  expect(await landscapeMenu.getByRole('link', { name: 'About', exact: true }).evaluate((element) => {
    const link = element.getBoundingClientRect()
    const menu = element.closest('#primary-menu')!.getBoundingClientRect()
    return link.bottom <= menu.bottom + 1 && link.top >= menu.top - 1
  })).toBe(true)

  await page.setViewportSize({ width: 1000, height: 800 })
  await page.goto('/')
  const wide = page.getByRole('navigation', { name: 'Primary navigation' })
  await wide.getByRole('link', { name: 'Projects', exact: true }).focus()
  await page.setViewportSize({ width: 390, height: 800 })
  await expect(wide.getByRole('button', { name: 'Menu' })).toBeFocused()
  await page.setViewportSize({ width: 1000, height: 800 })
  await expect(wide.getByRole('link', { name: 'Home', exact: true })).toBeFocused()

  await wide.getByRole('link', { name: 'Projects', exact: true }).focus()
  const email = page.getByRole('textbox', { name: 'Email address', exact: true })
  await email.focus()
  await page.setViewportSize({ width: 390, height: 800 })
  await expect(email).toBeFocused()

  await page.goto('/')
  const compact = page.getByRole('navigation', { name: 'Primary navigation' })
  const compactMenu = compact.getByRole('button', { name: 'Menu' })
  await page.getByRole('group', { name: 'Category quick filters' }).getByRole('link', { name: /^Intune\b/ }).click()
  await expect(page).toHaveURL(/\/topics\/intune$/)
  await compactMenu.click()
  await compact.getByRole('link', { name: 'Home', exact: true }).focus()
  await page.goBack()
  await expect(page).toHaveURL(/\/$/)
  await expect(compactMenu).toBeFocused()
  await expect(compactMenu).toHaveAttribute('aria-expanded', 'false')

  await compactMenu.click()
  await compact.getByRole('link', { name: 'Projects', exact: true }).click({ modifiers: ['Control'] })
  await expect(page).toHaveURL(/\/$/)
  await expect(compactMenu).toBeFocused()
  await expect(compactMenu).toHaveAttribute('aria-expanded', 'false')
})

test('small text on a sheet, and the tagline on the photograph, clear WCAG AA', async ({ page }) => {
  await page.goto('/')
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

  for (const selector of ['.post-card__meta', '.post-card__category', '.archive-row__date', '.category-pill']) {
    const metrics = await page.locator(selector).first().evaluate((element) => {
      const style = getComputedStyle(element)
      return {
        fontSize: Number.parseFloat(style.fontSize),
        letterSpacing: style.letterSpacing === 'normal' ? 0 : Number.parseFloat(style.letterSpacing),
      }
    })
    expect(metrics.fontSize).toBeGreaterThanOrEqual(12)
    expect(metrics.fontSize).toBeLessThanOrEqual(13)
    expect(metrics.letterSpacing).toBeLessThanOrEqual(1)
  }
  const reading = await measureBrightestGlass(page)
  const described = [...reading.card, ...reading.hero]
    .map((sample) => `${sample.name} ${sample.ratio.toFixed(2)}:1 on rgb(${sample.background.join(',')})`)
    .join('; ')
  test.info().annotations.push({
    type: 'contrast',
    description: `bright window ${reading.bright.x},${reading.bright.y} L=${reading.bright.luminance.toFixed(3)}; ${described}`,
  })
  console.log(test.info().annotations.at(-1)?.description)
  for (const sample of reading.card) expect(sample.ratio).toBeGreaterThanOrEqual(minimumContrast)
  for (const sample of reading.hero) expect(sample.ratio).toBeGreaterThanOrEqual(minimumContrast)
  // The tagline sits on the photograph itself, over the hero's mist.
  const tagline = await measureText(page, '.site-tagline')
  expect(tagline.ratio, `the tagline on rgb(${tagline.background.join(',')})`).toBeGreaterThanOrEqual(minimumContrast)
})

test('sticky nav hides card text scrolling underneath', async ({ page }) => {
  await page.goto('/')
  await page.locator('.post-card--featured .post-card-title').scrollIntoViewIfNeeded()
  await page.evaluate(() => {
    const title = document.querySelector('.post-card--featured .post-card-title')
    const nav = document.querySelector('.topbar')
    if (!title || !nav) return
    const titleBox = title.getBoundingClientRect()
    const navBox = nav.getBoundingClientRect()
    window.scrollBy(0, titleBox.top + titleBox.height / 2 - (navBox.top + navBox.height / 2))
  })
  const point = await page.evaluate(() => {
    const title = document.querySelector('.post-card--featured .post-card-title')
    const rect = title?.getBoundingClientRect()
    return rect ? { x: rect.left + Math.min(40, rect.width / 3), y: rect.top + rect.height / 2 } : { x: 0, y: 0 }
  })
  const covered = decodePng(await page.screenshot({ type: 'png' }))
  await page.locator('.post-card, .listing-tools, .post-archive, .hero-panel, .newsletter-signup').evaluateAll((nodes) => {
    nodes.forEach((node) => {
      if (node instanceof HTMLElement) node.style.visibility = 'hidden'
    })
  })
  const clear = decodePng(await page.screenshot({ type: 'png' }))
  const delta = maxChannelDelta(covered, clear, point, 8)
  console.log(`nav bleed channel delta ${delta} at ${point.x},${point.y}`)
  expect(delta).toBeLessThan(20)
})
