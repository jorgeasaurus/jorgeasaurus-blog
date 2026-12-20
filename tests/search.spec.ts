import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import posts from '../src/content/posts'
import { sortPostsByDate } from '../src/lib/posts'
import { searchPosts } from '../src/lib/postSearch.mjs'

const sortedPosts = sortPostsByDate(posts)

async function blockExternalRequests(context: BrowserContext, baseURL: string) {
  const localOrigin = new URL(baseURL).origin
  await context.route((url) => url.origin !== localOrigin, (route) => route.abort())
  await context.route('**/api/subscribe', (route) => route.abort())
}

test.beforeEach(async ({ context, baseURL }) => {
  await blockExternalRequests(context, baseURL!)
})

/* A control's visible top edge: its border colour where the border is drawn
   and not transparent, `none` where nothing is drawn. The controls draw
   no border, and a borderless element's border colour is only its text
   colour, so comparing colours alone would compare text. */
function visibleEdge(surface: { borderTopColor: string; borderTopWidth: string }) {
  const width = Number.parseFloat(surface.borderTopWidth)
  const transparent = /^rgba\(.*,\s*0\)$/.test(surface.borderTopColor) || surface.borderTopColor === 'transparent'
  return width > 0 && !transparent ? surface.borderTopColor : 'none'
}

function resultStatus(page: Page) {
  return page.getByRole('search', { name: 'Filter posts' }).getByRole('status')
}

// The category pills are links to the topic hubs (SEO-3); the current one is marked.
function pill(page: Page, name: RegExp) {
  return page.getByRole('group', { name: 'Category quick filters' }).getByRole('link', { name })
}

test('category pills lead to topic hubs, and old filter addresses land on the hub that replaced them', async ({ page }) => {
  await page.goto('/')
  // The one text field is the search; the pills are the only category filter.
  await expect(page.getByRole('searchbox')).toHaveCount(1)
  await expect(page.getByRole('searchbox', { name: 'Search posts' })).toBeVisible()
  await expect(page.locator('#field-note-category')).toHaveCount(0)
  await expect(page.locator('main select')).toHaveCount(0)
  await expect(page.getByRole('combobox')).toHaveCount(0)
  const intune = pill(page, /^Intune\b/)
  await intune.focus()
  await expect(intune).toBeFocused()
  const outline = await intune.evaluate((element) => getComputedStyle(element).outlineStyle)
  expect(outline).not.toBe('none')

  await intune.click()
  await expect(page).toHaveURL(/\/topics\/intune$/)
  await expect(page.getByRole('heading', { level: 1, name: 'Intune', exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Category: Intune' })).toHaveCount(0)
  // Endpoint management folds into Intune.
  await expect(page.getByRole('link', { name: 'Back Up or Restore Jamf Pro Objects with PowerShell' })).toBeVisible()

  const powershell = pill(page, /^PowerShell & Graph\b/)
  await powershell.click()
  await expect(page).toHaveURL(/\/topics\/powershell$/)
  await expect(powershell).toHaveAttribute('aria-current', 'page')
  await page.goBack()
  await expect(page).toHaveURL(/\/topics\/intune$/)
  await expect(intune).toHaveAttribute('aria-current', 'page')
  await page.goForward()
  await expect(powershell).toHaveAttribute('aria-current', 'page')
  await expect(intune).not.toHaveAttribute('aria-current')

  // A keyword (tag) address moves to the tag's hub; given both, the tag wins.
  await page.goto('/?category=intune&tag=jamf')
  await expect(page).toHaveURL(/\/topics\/jamf$/)
  await expect(page.locator('.post-filters__keyword')).toHaveText('Keyword jamf')
  await expect(page.locator('.category-pill[aria-current]')).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Tagged: jamf' })).toHaveCount(0)
  await expect(page.getByRole('link', { name: 'Back Up or Restore Jamf Pro Objects with PowerShell' })).toBeVisible()
  await expect(resultStatus(page)).toHaveText(/^1 post shown\.$/)
  await expect(resultStatus(page)).toHaveClass(/visually-hidden/)
  await pill(page, /^All\b/).click()
  await expect(page).toHaveURL(/\/$/)
  await expect(pill(page, /^All\b/)).toHaveAttribute('aria-current', 'page')

  await page.goto('/?category=intune&tag=reboot')
  await expect(page).toHaveURL(/\/topics\/reboot$/)
  await expect(page.locator('.post-filters__keyword')).toHaveText('Keyword reboot')
  await expect(page.getByRole('link', { name: 'Proactive Remediation to Remind Windows Users to Reboot' })).toBeVisible()
  await expect(resultStatus(page)).toHaveText(/^\d+ posts? shown\.$/)
  await expect(resultStatus(page)).toHaveClass(/visually-hidden/)

  // A legacy page number is dropped: the hub lists every one of its notes on one page.
  await page.goto('/?category=intune&page=2')
  await expect(page).toHaveURL(/\/topics\/intune$/)
  await expect(page.getByRole('navigation', { name: 'Posts pagination' })).toHaveCount(0)
  await expect(page.getByRole('link', { name: 'Older →', exact: true })).toHaveCount(0)
  await expect(page.locator('.post-card')).toHaveCount(1)
  await expect(page.locator('.archive-row')).toHaveCount(24)
  await expect(pill(page, /^Intune 25$/)).toHaveAttribute('aria-current', 'page')

  // A hub that does not exist is a missing page, not an empty listing.
  await page.goto('/topics/no-such-topic')
  await expect(page.getByRole('heading', { level: 1, name: 'Page not found' })).toBeVisible()
  await expect(page.locator('head meta[name="robots"]')).toHaveAttribute('content', 'noindex,nofollow')

  await page.goto('/topics/windows')
  await page.getByRole('link', { name: 'Clear filter ×' }).click()
  await expect(page).toHaveURL(/\/$/)
  await expect(page.getByRole('heading', { name: 'Posts', exact: true })).toHaveCount(1)
  await expect(pill(page, /^All\b/)).toHaveAttribute('aria-current', 'page')
  await expect(page.locator('.post-filters__keyword')).toHaveCount(0)
})

test('the lead category label and legacy category links open the folded category hub', async ({ page }) => {
  await page.goto('/')
  const leadCategory = page.locator('.post-card--featured .post-card__category')
  await expect(leadCategory).toHaveCount(1)
  const href = await leadCategory.getAttribute('href')
  const slug = href?.match(/^\/topics\/([a-z-]+)$/)?.[1]
  expect(slug).toBeTruthy()
  const label = (await leadCategory.textContent())?.trim() ?? ''
  await leadCategory.click()
  await expect(page).toHaveURL(new RegExp(`/topics/${slug}$`))
  await expect(pill(page, new RegExp(`^${label}\\b`))).toHaveAttribute('aria-current', 'page')

  await page.goto('/use-cpm-with-openrouter-models')
  await expect(page.getByRole('heading', { name: 'Use GitHub Copilot with Third-Party LLM Models' })).toBeVisible()
  await page.locator('article header').getByRole('link', { name: 'Career & AI', exact: true }).click()
  await expect(page).toHaveURL(/\/topics\/career$/)
  await expect(pill(page, /^Career & AI\b/)).toHaveAttribute('aria-current', 'page')
  await expect(page.getByRole('heading', { name: 'Category: AI' })).toHaveCount(0)
  await expect(page.getByRole('link', { name: 'Use GitHub Copilot with Third-Party LLM Models' })).toBeVisible()
  await expect(page.getByRole('link', { name: "Intune assignments: Do's and don'ts" })).toHaveCount(0)
  await expect(resultStatus(page)).toHaveText(/^5 posts shown\.$/)
  await expect(resultStatus(page)).toHaveClass(/visually-hidden/)

  // Old category slugs land on the hub of the category they were folded into.
  const legacy = [
    ['ai', 'career', /^Career & AI 5$/, 'Use GitHub Copilot with Third-Party LLM Models', 'Make Yourself Obsolete'],
    ['microsoft-graph', 'powershell', /^PowerShell & Graph 12$/, 'Top 20 Graph API Cmdlets', 'Find Registry Uninstall Keys with PowerShell'],
    ['endpoint-management', 'intune', /^Intune 25$/, 'Back Up or Restore Jamf Pro Objects with PowerShell', 'Intune Gotchas Every Admin Learns Eventually'],
  ] as const
  for (const [old, hub, name, folded, kept] of legacy) {
    await page.goto(`/?category=${old}`)
    await expect(page).toHaveURL(new RegExp(`/topics/${hub}$`))
    await expect(pill(page, name)).toHaveAttribute('aria-current', 'page')
    await expect(page.locator('.category-pill')).toHaveCount(4)
    await expect(page.getByRole('link', { name: folded, exact: true })).toBeVisible()
    await expect(page.getByRole('link', { name: kept, exact: true })).toBeVisible()
    await expect(resultStatus(page)).toHaveClass(/visually-hidden/)
  }
})

test('filter edits keep the filters where they are on screen', async ({ page }) => {
  // The filters open the sheet, above the lead; what a filter changes is all
  // below them, so they stay exactly where they were, at rest at the top and
  // with the page scrolled a little.
  const pills = page.getByRole('group', { name: 'Category quick filters' })
  const pillsTop = () => pills.evaluate((element) => element.getBoundingClientRect().top)
  for (const scroll of [0, 30]) {
    await page.goto('/topics/intune')
    await page.evaluate(() => document.fonts.ready)
    await page.evaluate((y) => window.scrollTo(0, y), scroll)
    expect(await page.evaluate(() => window.scrollY)).toBe(scroll)
    const before = await pillsTop()
    const navBottom = await page.evaluate(() => document.querySelector('.topbar')!.getBoundingClientRect().bottom)
    expect(before).toBeGreaterThan(navBottom)
    // Playwright retries a covered or shifting control by scrolling it into view.
    // Drive the controls in the page so this assertion measures the listing, not that retry.
    await pill(page, /^PowerShell & Graph\b/).evaluate((element) => {
      (element as HTMLElement).click()
    })
    await expect(page).toHaveURL(/\/topics\/powershell$/)
    await expect.poll(async () => Math.abs(await pillsTop() - before)).toBeLessThanOrEqual(1)
    await pill(page, /^All\b/).evaluate((element) => {
      (element as HTMLElement).click()
    })
    await expect(page).toHaveURL(/\/$/)
    await expect.poll(async () => Math.abs(await pillsTop() - before)).toBeLessThanOrEqual(1)
  }

  await page.goto('/topics/intune')
  await page.evaluate(() => window.scrollTo(0, 30))
  const clearBefore = await pillsTop()
  await page.getByRole('link', { name: 'Clear filter ×' }).evaluate((element) => {
    (element as HTMLElement).click()
  })
  await expect(page).toHaveURL(/\/$/)
  await expect.poll(async () => Math.abs(await pillsTop() - clearBefore)).toBeLessThanOrEqual(1)
})

test('a modified click on an archive row keeps the listing in place', async ({ page }) => {
  await page.goto('/topics/intune')
  await page.evaluate(() => window.scrollTo(0, 700))
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(40)
  const popup = page.context().waitForEvent('page', { timeout: 3000 }).catch(() => null)
  await page.locator('.archive-row__link').nth(5).click({ modifiers: ['ControlOrMeta'] })
  const opened = await popup
  if (opened) await opened.close()
  await expect(page).toHaveURL(/\/topics\/intune$/)
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(40)
})

test('legacy page urls land on the whole archive at the home url', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto('/')
  const rows = await page.locator('.archive-row__link').allTextContents()
  const lead = (await page.locator('.post-card--featured .post-card-title').textContent())?.trim()
  expect(rows.length).toBeGreaterThan(39)

  for (const path of ['/?page=2', '/?page=9', '/?page=0', '/?page=abc']) {
    await page.goto(path)
    await expect(page).toHaveURL(/\/$/)
    await expect(page.getByRole('navigation', { name: 'Posts pagination' })).toHaveCount(0)
    await expect(page.locator('.pagination, .pagination-link')).toHaveCount(0)
    await expect(page.locator('.post-card--featured .post-card-title')).toHaveText(lead!)
    expect(await page.locator('.archive-row__link').allTextContents()).toEqual(rows)
    await expect(page.locator('head link[rel="canonical"]')).toHaveAttribute('href', 'https://www.jorgeasaur.us/')
    await expect(page.locator('head meta[name="robots"]')).toHaveAttribute('content', 'index,follow')
  }

  // A filter chosen after a legacy page opens its hub.
  await pill(page, /^Intune\b/).click()
  await expect(page).toHaveURL(/\/topics\/intune$/)
  expect(errors).toEqual([])
})

test('the archive groups every other note by year under real headings', async ({ page }) => {
  await page.goto('/')
  // The listing's whole outline, under the page's h1, which the landing holds.
  await expect(page.locator('#root h1')).toHaveText(['Endpoint drift, reconciled.'])
  const outline = await page.evaluate(() => [...document.querySelectorAll('#field-notes :is(h1, h2, h3, h4)')]
    .filter((heading) => !heading.closest('.newsletter-signup'))
    .map((heading) => `${heading.tagName} ${heading.textContent?.trim()}`))
  expect(outline[0]).toBe('H2 Field notes')
  expect(outline[1]).toMatch(/^H3 PowerShell 7\.7: what to test before you upgrade/)
  const years = outline.slice(2)
  expect(years).toEqual(['H3 2026', 'H3 2025', 'H3 2024', 'H3 2023'])

  const groups = await page.locator('.archive-year').evaluateAll((sections) => sections.map((section) => ({
    year: section.querySelector('h3')?.textContent?.trim(),
    dates: [...section.querySelectorAll('.archive-row time')].map((time) => time.getAttribute('datetime') ?? ''),
    labels: [...section.querySelectorAll('.archive-row time')].map((time) => time.textContent?.trim() ?? ''),
  })))
  let previous = '9999-12-31'
  let total = 0
  for (const group of groups) {
    for (const [index, date] of group.dates.entries()) {
      expect(date.slice(0, 4)).toBe(group.year)
      expect(date <= previous).toBe(true)
      expect(group.labels[index]).toMatch(/^[A-Z][a-z]{2} \d{1,2}$/)
      previous = date
    }
    total += group.dates.length
  }
  const all = Number((await pill(page, /^All\b/).textContent())?.match(/\d+/)?.[0])
  expect(total + 1).toBe(all)

  // The lead is not repeated in the archive.
  const lead = (await page.locator('.post-card--featured .post-card-title').textContent())?.trim()
  await expect(page.locator('.archive-row__link', { hasText: lead! })).toHaveCount(0)

  // Rows are a title and, under it, one line of a short date and (at this
  // width) the excerpt: no tag chips, no other text.
  const row = page.locator('.archive-row').first()
  await expect(row.locator('.post-card-tags, .post-tags, a[href^="/topics/"]')).toHaveCount(0)
  await expect(row.locator('p')).toHaveCount(1)
  await expect(row.locator('p')).toHaveClass('archive-row__meta')
  await expect(page.locator('main .post-card-tags')).toHaveCount(0)
  const box = await row.evaluate((element) => {
    const title = element.querySelector('a')!.getBoundingClientRect()
    const time = element.querySelector('time')!.getBoundingClientRect()
    const rowBox = element.getBoundingClientRect()
    return { titleLeft: title.left, titleBottom: title.bottom, timeLeft: time.left, timeTop: time.top, rowLeft: rowBox.left, height: rowBox.height }
  })
  expect(box.titleLeft - box.rowLeft).toBeLessThanOrEqual(1)
  expect(Math.abs(box.timeLeft - box.titleLeft)).toBeLessThanOrEqual(1)
  expect(box.timeTop).toBeGreaterThanOrEqual(box.titleBottom - 1)
  expect(box.height).toBeGreaterThanOrEqual(44)

  // On a hub the lead is the newest of its notes.
  await page.goto('/topics/career')
  await expect(page.locator('.post-card--featured .post-card-title')).toHaveText('AI Does Not Need To Replace You To Take Your Job')
  await expect(page.locator('.archive-row')).toHaveCount(4)
})

test('home and brand links return a scrolled listing to the top', async ({ page }) => {
  const navigation = page.getByRole('navigation', { name: 'Primary navigation' })
  await page.goto('/topics/intune')
  await page.evaluate(() => window.scrollTo(0, 700))
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(40)
  await navigation.getByRole('link', { name: 'Home', exact: true }).click()
  await expect(page).toHaveURL(/\/$/)
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeLessThan(20)

  await page.goto('/topics/intune')
  await page.evaluate(() => window.scrollTo(0, 700))
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(40)
  await navigation.getByRole('link', { name: 'Jorgeasaurus', exact: true }).click()
  await expect(page).toHaveURL(/\/$/)
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeLessThan(20)
})

test('opening home from a scrolled article starts at the top', async ({ page }) => {
  await page.goto('/intune-deployments-schedule-the-rollout')
  await expect(page.getByRole('heading', { name: 'Intune deployments: schedule the rollout, check the results' })).toBeVisible()
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollHeight)).toBeGreaterThan(1400)
  await page.evaluate(() => window.scrollTo(0, 900))
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(40)
  await page.getByRole('navigation', { name: 'Primary navigation' }).getByRole('link', { name: 'Home', exact: true }).click()
  await expect(page).toHaveURL(/\/$/)
  await expect(page.getByRole('heading', { level: 2, name: 'Field notes', exact: true })).toHaveCount(1)
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeLessThan(20)
})

test('a topic hub is its own canonical page, and a tag hub with few notes is noindex', async ({ page }) => {
  await page.goto('/topics/intune')
  await expect(page).toHaveTitle('Intune field notes | Jorgeasaurus')
  await expect(page.locator('head meta[name="robots"]')).toHaveAttribute('content', 'index,follow')
  await expect(page.locator('head link[rel="canonical"]')).toHaveAttribute('href', 'https://www.jorgeasaur.us/topics/intune')
  await page.goto('/?category=intune&tag=reboot')
  await expect(page).toHaveURL(/\/topics\/reboot$/)
  await expect(page.locator('head meta[name="robots"]')).toHaveAttribute('content', 'noindex,follow')
  await expect(page.locator('head link[rel="canonical"]')).toHaveAttribute('href', 'https://www.jorgeasaur.us/topics/reboot')
})

test('filter panel shares the lead and archive sheet and sits quietly above the lead', async ({ page }) => {
  async function readSurfaces() {
    return page.evaluate(() => {
      const read = (selector: string) => {
        const element = document.querySelector(selector)
        if (!element) throw new Error(`Missing ${selector}`)
        const style = getComputedStyle(element)
        const rim = getComputedStyle(element, '::before')
        return {
          backgroundColor: style.backgroundColor,
          backgroundImage: style.backgroundImage,
          backgroundBlendMode: style.backgroundBlendMode,
          backdropFilter: style.backdropFilter,
          boxShadow: style.boxShadow,
          borderRadius: style.borderRadius,
          borderTopColor: style.borderTopColor,
          borderTopWidth: style.borderTopWidth,
          color: style.color,
          rimImage: rim.backgroundImage,
          rimPadding: rim.padding,
        }
      }
      return {
        panel: read('.listing-tools'),
        featured: read('.post-card--featured'),
        archive: read('.post-archive'),
        pill: read('.category-pill:not(.category-pill--active)'),
        active: read('.category-pill--active'),
      }
    })
  }

  function expectSharedSurface(panel: Awaited<ReturnType<typeof readSurfaces>>['panel'], card: Awaited<ReturnType<typeof readSurfaces>>['featured']) {
    expect(panel.backgroundColor).toBe(card.backgroundColor)
    expect(panel.backgroundImage).toBe(card.backgroundImage)
    expect(panel.backgroundBlendMode).toBe(card.backgroundBlendMode)
    expect(panel.backdropFilter).toBe(card.backdropFilter)
    expect(panel.boxShadow).toBe(card.boxShadow)
    expect(panel.color).toBe(card.color)
    expect(panel.rimImage).toBe(card.rimImage)
    expect(panel.rimPadding).toBe(card.rimPadding)
  }

  await page.setViewportSize({ width: 1280, height: 900 })
  await page.goto('/')
  const panel = page.locator('.listing-tools')
  await expect(panel).toBeVisible()
  await expect(panel).not.toHaveClass(/frosted/)
  // The sheets are drawn by .glass-panel alone; the old class with no style is gone.
  await expect(page.locator('.liquid-glass-surface')).toHaveCount(0)

  // The filters come first; the lead follows them, then the archive.
  const order = await page.locator('.post-sheet > *').evaluateAll((nodes) => nodes.map((node) => node.className.split(' ')[0]))
  expect(order).toEqual(['listing-tools', 'post-card', 'post-archive'])
  const heights = await page.evaluate(() => ({
    lead: document.querySelector('.post-card--featured')!.getBoundingClientRect().height,
    filters: document.querySelector('.listing-tools')!.getBoundingClientRect().height,
  }))
  expect(heights.filters).toBeLessThan(heights.lead / 3)

  const desktop = await readSurfaces()
  expectSharedSurface(desktop.panel, desktop.featured)
  expectSharedSurface(desktop.panel, desktop.archive)
  expect(desktop.panel.borderRadius).toBe(desktop.featured.borderRadius)
  expect(desktop.panel.backdropFilter).toBe('none')
  // Idle pills hold the faint idle wash inside a hairline, so they read as
  // buttons, with no frost and no border; the pressed one is lit inside a
  // sprout edge (its 3:1 is measured in tests/review-fixes.spec.ts).
  expect(desktop.pill.backgroundColor).toBe('rgba(255, 255, 255, 0.055)')
  expect(desktop.pill.boxShadow).toBe('rgba(225, 255, 235, 0.1) 0px 0px 0px 1px inset')
  expect(desktop.pill.backdropFilter).toBe('none')
  expect(visibleEdge(desktop.pill)).toBe('none')
  expect(desktop.active.backgroundColor).not.toBe(desktop.pill.backgroundColor)
  expect(desktop.active.boxShadow).toBe('rgba(157, 240, 182, 0.72) 0px 0px 0px 1px inset')

  const all = pill(page, /^All\b/)
  await all.focus()
  expect(await all.evaluate((element) => getComputedStyle(element).outlineStyle)).not.toBe('none')
  const row = page.locator('.archive-row__link').first()
  await row.focus()
  await expect.poll(() => row.evaluate((element) => {
    const ring = getComputedStyle(element.parentElement!, '::before')
    return { style: ring.outlineStyle, width: Number.parseFloat(ring.outlineWidth), opacity: ring.opacity }
  })).toEqual({ style: 'solid', width: 2, opacity: '1' })

  await page.setViewportSize({ width: 390, height: 844 })
  const mobile = await readSurfaces()
  expectSharedSurface(mobile.panel, mobile.featured)
  expect(mobile.panel.borderRadius).toBe(mobile.featured.borderRadius)
  await page.goto('/topics/windows')
  const bounds = await panel.evaluate((element) => {
    const rect = element.getBoundingClientRect()
    const viewport = window.innerWidth
    const outside = [...element.querySelectorAll('.category-pills, .post-filters__keyword, .tag-filter-clear')].flatMap((control) => {
      const box = control.getBoundingClientRect()
      return box.width > 0 && (box.left < -1 || box.right > viewport + 1)
        ? [control.textContent?.trim() || control.tagName]
        : []
    })
    return {
      left: rect.left,
      right: rect.right,
      overflow: element.scrollWidth > element.clientWidth + 1,
      outside,
      viewport,
    }
  })
  expect(bounds.left).toBeGreaterThanOrEqual(-1)
  expect(bounds.right).toBeLessThanOrEqual(bounds.viewport + 1)
  expect(bounds.overflow).toBe(false)
  expect(bounds.outside).toEqual([])
  await page.goto('/')

  await page.emulateMedia({ reducedMotion: 'reduce', contrast: 'no-preference' })
  await page.reload()
  await expect(panel).toBeVisible()
  const reduced = await readSurfaces()
  expect(reduced.panel.backdropFilter).toBe('none')
  expectSharedSurface(reduced.panel, reduced.featured)
  expectSharedSurface(reduced.panel, reduced.archive)
  expect(reduced.active.backgroundColor).not.toBe(reduced.pill.backgroundColor)

  await page.emulateMedia({ reducedMotion: 'no-preference', contrast: 'more' })
  await page.reload()
  await expect(panel).toBeVisible()
  const contrast = await readSurfaces()
  expect(contrast.panel.backdropFilter).toBe('none')
  expectSharedSurface(contrast.panel, contrast.featured)
  expect(contrast.pill.borderTopColor).toBe('rgba(215, 255, 227, 0.9)')
  expect(contrast.active.borderTopColor).toBe('rgba(215, 255, 227, 0.9)')
  expect(contrast.active.backgroundColor).not.toBe(contrast.pill.backgroundColor)
})

test('filters stay inside a narrow viewport', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 })
  await page.goto('/topics/bitlocker')
  const form = page.getByRole('search', { name: 'Filter posts' })
  await expect(form).toBeVisible()
  const bounds = await form.evaluate((element) => {
    const rect = element.getBoundingClientRect()
    return {
      left: rect.left,
      right: rect.right,
      overflow: element.scrollWidth > element.clientWidth + 1,
      viewport: window.innerWidth,
    }
  })
  expect(bounds.left).toBeGreaterThanOrEqual(-1)
  expect(bounds.right).toBeLessThanOrEqual(bounds.viewport + 1)
  expect(bounds.overflow).toBe(false)
  await expect(page.getByRole('link', { name: 'Add a BitLocker startup PIN after Autopilot' })).toBeVisible()
})

test('one filter system: no keyword control, and a keyword hub is named beside Clear filter', async ({ page }) => {
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 })
    await page.goto('/')
    await expect(page.locator('main select, #field-note-tag, .keyword-select')).toHaveCount(0)
    await expect(page.getByRole('combobox')).toHaveCount(0)
    await expect(page.getByLabel('Keyword', { exact: true })).toHaveCount(0)
    await expect(page.locator('.post-filters__keyword')).toHaveCount(0)
    await expect(page.getByRole('link', { name: 'Clear filter ×' })).toHaveCount(0)
    // Keyword links are the lead's tags, each to its hub; the only other hub
    // links on the listing are the category pills and the lead's category.
    const leadTags = await page.locator('.post-card--featured .post-tags__link').allTextContents()
    expect(leadTags.length).toBeGreaterThan(0)
    expect(await page.locator('.post-card--featured .post-tags__link').evaluateAll((links) => links.map((link) => link.getAttribute('href'))))
      .toEqual(leadTags.map((tag) => `/topics/${tag.trim()}`))
    await expect(page.locator('.post-tags__link')).toHaveCount(leadTags.length)
    await expect(page.locator('#field-notes a[href^="/topics/"]')).toHaveCount(3 + 1 + leadTags.length)

    await page.goto('/?tag=windows')
    await expect(page).toHaveURL(/\/topics\/windows$/)
    await expect(page.locator('.post-filters__keyword')).toHaveText('Keyword windows')
    await expect(page.locator('.category-pill[aria-current]')).toHaveCount(0)
    const shown = Number((await resultStatus(page).textContent())?.match(/\d+/)?.[0])
    expect(shown).toBeGreaterThan(1)
    expect(await page.locator('.post-card').count() + await page.locator('.archive-row').count()).toBe(shown)
    await expect(page.getByRole('link', { name: 'Add a BitLocker startup PIN after Autopilot', exact: true })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Top 20 Graph API Cmdlets', exact: true })).toHaveCount(0)

    const clear = page.getByRole('link', { name: 'Clear filter ×' })
    await clear.focus()
    const ring = await clear.evaluate((element) => {
      const style = getComputedStyle(element)
      return { style: style.outlineStyle, width: Number.parseFloat(style.outlineWidth), height: element.getBoundingClientRect().height }
    })
    expect(ring.style).not.toBe('none')
    expect(ring.width).toBeGreaterThanOrEqual(2)
    expect(ring.height).toBeGreaterThanOrEqual(44)
    await clear.click()
    await expect(page).toHaveURL(/\/$/)
    await expect(page.locator('.post-filters__keyword')).toHaveCount(0)
  }
})

test('forced colors keeps an edge on every pill and marks the pressed one', async ({ page }) => {
  await page.emulateMedia({ forcedColors: 'active' })
  await page.goto('/topics/intune')
  const pills = await page.locator('.category-pill').evaluateAll((nodes) => nodes.map((node) => {
    const style = getComputedStyle(node)
    return {
      pressed: node.getAttribute('aria-current'),
      border: Number.parseFloat(style.borderTopWidth),
      background: style.backgroundColor,
    }
  }))
  expect(pills).toHaveLength(4)
  for (const pill of pills) expect(pill.border).toBeGreaterThanOrEqual(1)
  const pressed = pills.filter((pill) => pill.pressed === 'page')
  expect(pressed).toHaveLength(1)
  expect(pills.filter((pill) => pill.pressed === null).every((pill) => pill.background !== pressed[0].background)).toBe(true)
  await pill(page, /^Career & AI\b/).click()
  await expect(page).toHaveURL(/\/topics\/career$/)
})

// SEO-1: the built page is on screen before the script runs, so a reader can
// have scrolled by the time it hydrates. Opening a listing must not scroll.
for (const path of ['/', '/topics/intune', '/topics']) {
  test(`opening ${path} leaves the scroll where the browser put it`, async ({ page }) => {
    await page.addInitScript(() => {
      const calls: unknown[][] = []
      const scrollTo = window.scrollTo.bind(window) as (...args: unknown[]) => void
      window.scrollTo = ((...args: unknown[]) => {
        calls.push(args)
        scrollTo(...args)
      }) as typeof window.scrollTo
      ;(window as unknown as { scrollCalls: unknown[][] }).scrollCalls = calls
    })
    await page.goto(path)
    await expect.poll(() => page.evaluate(() =>
      Object.keys(document.querySelector('#root main') ?? {}).some((key) => key.startsWith('__react')),
    )).toBe(true)
    await page.waitForTimeout(200)
    expect(await page.evaluate(() => (window as unknown as { scrollCalls: unknown[][] }).scrollCalls)).toEqual([])
  })
}

const hydrated = (page: import('@playwright/test').Page) => expect.poll(() => page.evaluate(() =>
  Object.keys(document.querySelector('#root main') ?? {}).some((key) => key.startsWith('__react')),
)).toBe(true)

test('reloading a page reached inside the app keeps the scroll the browser restores', async ({ page }) => {
  await page.goto('/about')
  await hydrated(page)
  await page.getByRole('navigation', { name: 'Primary navigation' }).getByRole('link', { name: 'Topics' }).click()
  await expect(page).toHaveURL(/\/topics$/)
  // The page's own scroll to the top on arrival runs once it is drawn.
  await expect(page.getByRole('heading', { level: 1, name: 'Topics' })).toBeVisible()
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))))
  await page.evaluate(() => window.scrollTo(0, 400))
  expect(await page.evaluate(() => window.scrollY)).toBe(400)
  await page.reload()
  await hydrated(page)
  await page.waitForTimeout(200)
  expect(await page.evaluate(() => window.scrollY)).toBe(400)
})

test('an article that has already loaded still opens at the top', async ({ page }) => {
  await page.goto('/')
  await hydrated(page)
  const row = page.locator('.archive-row__link').nth(8)
  await row.click()
  await expect(page.locator('article h1')).toBeVisible()
  await page.goBack()
  await expect(row).toBeVisible()
  await page.evaluate(() => window.scrollTo(0, 900))
  await row.click()
  await expect(page.locator('article h1')).toBeVisible()
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0)
})

/*
  The search box narrows whichever listing is open as it is typed, over each
  post's title, description, category and tags. The address keeps the
  search in `?q=` once typing rests, replacing its history entry, so a
  search can be shared, reloaded and returned to; it stays the listing's
  own page to a crawler.
*/
const searchBox = (page: Page) => page.getByRole('searchbox', { name: 'Search posts' })
const listedTitles = (page: Page) => page.locator('.post-card--featured .post-card-title, .archive-row__link').allTextContents()
const titlesFound = (query: string, listed = sortedPosts) => searchPosts(listed, query).map((post) => post.title)

test('typing narrows the listing as it is typed and says how many posts match', async ({ page }) => {
  await page.goto('/')
  await hydrated(page)
  const entries = await page.evaluate(() => history.length)
  await searchBox(page).pressSequentially('bitlocker pin')
  const expected = titlesFound('bitlocker pin')
  expect(expected.length).toBeGreaterThan(0)
  await expect.poll(() => listedTitles(page).then((titles) => titles.map((title) => title.trim()))).toEqual(expected)
  await expect(resultStatus(page)).toBeVisible()
  await expect(resultStatus(page)).toHaveText(`${expected.length} ${expected.length === 1 ? 'post matches' : 'posts match'} “bitlocker pin”.`)
  // The address follows once typing rests, in place of the entry it was on.
  await expect(page).toHaveURL(/\/\?q=bitlocker\+pin$/)
  expect(await page.evaluate(() => history.length)).toBe(entries)
  await expect(searchBox(page)).toBeFocused()
  await expect(searchBox(page)).toHaveValue('bitlocker pin')
})

test('a search survives a reload, a trip to an article and back, and a pill', async ({ page }) => {
  const expected = titlesFound('bitlocker')
  await page.goto('/?q=bitlocker')
  await hydrated(page)
  await expect(searchBox(page)).toHaveValue('bitlocker')
  await expect.poll(() => listedTitles(page).then((titles) => titles.map((title) => title.trim()))).toEqual(expected)
  await page.reload()
  await hydrated(page)
  await expect(searchBox(page)).toHaveValue('bitlocker')
  await expect.poll(() => listedTitles(page).then((titles) => titles.length)).toBe(expected.length)

  await page.locator('.archive-row__link').first().click()
  await expect(page.locator('article h1')).toBeVisible()
  await page.goBack()
  await expect(page).toHaveURL(/\/\?q=bitlocker$/)
  await expect(searchBox(page)).toHaveValue('bitlocker')
  await expect.poll(() => listedTitles(page).then((titles) => titles.length)).toBe(expected.length)

  // A pill takes the search to its hub, and the hub's search is its own.
  await pill(page, /^Intune\b/).click()
  await expect(page).toHaveURL(/\/topics\/intune\?q=bitlocker$/)
  await expect(searchBox(page)).toHaveValue('bitlocker')
  const intune = sortedPosts.filter((post) => ['intune', 'endpoint-management'].includes(post.category))
  await expect.poll(() => listedTitles(page).then((titles) => titles.map((title) => title.trim()))).toEqual(titlesFound('bitlocker', intune))
  await page.getByRole('link', { name: 'Clear filter ×' }).click()
  await expect(page).toHaveURL(/\/\?q=bitlocker$/)

  // Typed into, then left for a link, the box writes its search first.
  await page.goto('/')
  await hydrated(page)
  await searchBox(page).fill('autopilot')
  await page.locator('.archive-row__link').first().click()
  await expect(page.locator('article h1')).toBeVisible()
  await page.goBack()
  await expect(page).toHaveURL(/\/\?q=autopilot$/)
  await expect(searchBox(page)).toHaveValue('autopilot')
})

test('an old keyword address keeps its search on the hub that replaced it', async ({ page }) => {
  await page.goto('/?tag=jamf&q=restore')
  await expect(page).toHaveURL(/\/topics\/jamf\?q=restore$/)
  await hydrated(page)
  await expect(searchBox(page)).toHaveValue('restore')
  await expect(page.getByRole('link', { name: 'Back Up or Restore Jamf Pro Objects with PowerShell' })).toBeVisible()
})

test('a search that finds nothing says so and offers the way back', async ({ page }) => {
  await page.goto('/')
  await hydrated(page)
  await searchBox(page).fill('zzqx')
  await expect(resultStatus(page)).toHaveText('No posts match “zzqx”.')
  await expect(page.locator('.post-card, .archive-row')).toHaveCount(0)
  await expect(page.getByText('Try fewer words, or another spelling.')).toBeVisible()
  await page.getByRole('button', { name: 'Clear search' }).click()
  await expect(searchBox(page)).toBeFocused()
  await expect(searchBox(page)).toHaveValue('')
  await expect(page).toHaveURL(/\/$/)
  await expect(page.locator('.post-card--featured')).toHaveCount(1)
  await expect(page.locator('.archive-row')).toHaveCount(sortedPosts.length - 1)
  await expect(resultStatus(page)).toHaveText('')

  // On a hub, a search for a post on another shelf leads to every post.
  const intune = sortedPosts.filter((post) => ['intune', 'endpoint-management'].includes(post.category))
  const elsewhere = sortedPosts.find((post) => post.category === 'career' && titlesFound(post.title, intune).length === 0)!
  await page.goto(`/topics/intune?${new URLSearchParams({ q: elsewhere.title })}`)
  await hydrated(page)
  await expect(resultStatus(page)).toHaveText(`No posts match “${elsewhere.title}”.`)
  await page.getByRole('link', { name: 'Search every post' }).click()
  await expect.poll(() => {
    const url = new URL(page.url())
    return [url.pathname, url.searchParams.get('q')]
  }).toEqual(['/', elsewhere.title])
  await expect(page.getByRole('link', { name: elsewhere.title, exact: true }).first()).toBeVisible()
})

test('the search box is labelled, takes the keyboard, and Escape clears it', async ({ page }) => {
  await page.goto('/')
  await hydrated(page)
  await expect(page.getByLabel('Search posts')).toHaveAttribute('type', 'search')
  await expect(page.getByLabel('Search posts')).toHaveAttribute('name', 'q')
  // The skip link leads to the landing; its own link to the listing comes
  // first there, and leaves the box as the next stop.
  await page.getByRole('link', { name: 'Skip to content' }).focus()
  await page.keyboard.press('Enter')
  await page.keyboard.press('Tab')
  await expect(page.getByRole('link', { name: 'Jump to field notes' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { level: 2, name: 'Field notes', exact: true })).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(searchBox(page)).toBeFocused()
  await page.keyboard.type('graph')
  await expect(resultStatus(page)).toHaveText(/^\d+ posts? match(es)? “graph”\.$/)
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/\/\?q=graph$/)
  await searchBox(page).focus()
  await page.keyboard.press('Escape')
  await expect(searchBox(page)).toHaveValue('')
  await expect(page).toHaveURL(/\/$/)
  await expect(page.locator('.archive-row')).toHaveCount(sortedPosts.length - 1)
  await expect(searchBox(page)).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(pill(page, /^All\b/)).toBeFocused()
})

test('a search typed before the script runs is kept when the page hydrates', async ({ page }) => {
  await page.route(/\/assets\/.*\.js$/, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1500))
    await route.continue()
  })
  await page.goto('/', { waitUntil: 'commit' })
  await searchBox(page).pressSequentially('bitlocker')
  expect(await page.evaluate(() => Object.keys(document.querySelector('#root main') ?? {}).some((key) => key.startsWith('__react')))).toBe(false)
  await hydrated(page)
  await expect(searchBox(page)).toHaveValue('bitlocker')
  await expect.poll(() => listedTitles(page).then((titles) => titles.map((title) => title.trim()))).toEqual(titlesFound('bitlocker'))
  await expect(page).toHaveURL(/\/\?q=bitlocker$/)
})

test('on a search address, the address wins over text typed before the script runs, and stays', async ({ page }) => {
  await page.route(/\/assets\/.*\.js$/, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1500))
    await route.continue()
  })
  await page.goto('/?q=bitlocker', { waitUntil: 'commit' })
  await searchBox(page).pressSequentially('autopilot')
  await hydrated(page)
  await expect(searchBox(page)).toHaveValue('bitlocker')
  await page.waitForTimeout(1200)
  await expect(page).toHaveURL(/\/\?q=bitlocker$/)
  await expect(searchBox(page)).toHaveValue('bitlocker')
})

// robots.txt lets a crawler fetch a search address, so it reads this tag and
// folds the address into the listing's own.
test('a search address is its listing to a crawler: same canonical, every post in the built HTML', async ({ page, request }) => {
  for (const [address, canonical] of [
    ['/?q=intune', 'https://www.jorgeasaur.us/'],
    ['/topics/intune?q=graph', 'https://www.jorgeasaur.us/topics/intune'],
  ]) {
    const served = await (await request.get(address)).text()
    expect([...served.matchAll(/<link rel="canonical" href="([^"]*)"/gu)].map(([, href]) => href), address).toEqual([canonical])
    await page.goto(address)
    await hydrated(page)
    await expect(page.locator('head link[rel="canonical"]'), address).toHaveAttribute('href', canonical)
    await expect(page.locator('head meta[name="robots"]'), address).toHaveAttribute('content', 'index,follow')
  }

  const html = await (await request.get('/?q=bitlocker')).text()
  for (const post of sortedPosts) expect(html, post.slug).toContain(`href="/${post.slug}"`)
  expect(html).toMatch(/<input id="post-search"[^>]* value=""/)
})

test('a long unbroken search wraps its count inside the sheet on a narrow phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 })
  const query = 'Get-IntuneManagedDeviceCompliancePolicyAssignmentStatusReport'
  await page.goto(`/?q=${query}`)
  await hydrated(page)
  const status = page.locator('.post-filter-status:not(.visually-hidden)')
  await expect(status).toContainText(query)
  const { statusRight, sheetRight, scroll, client } = await status.evaluate((element) => ({
    statusRight: element.getBoundingClientRect().right,
    sheetRight: element.closest('.post-sheet')!.getBoundingClientRect().right,
    scroll: element.scrollWidth,
    client: element.clientWidth,
  }))
  expect(statusRight).toBeLessThanOrEqual(sheetRight)
  expect(scroll).toBeLessThanOrEqual(client)
})

test('typing, then Back and Forward before the search settles, leaves the restored search in the address', async ({ page }) => {
  await page.goto('/?q=bitlocker')
  await hydrated(page)
  await page.getByRole('link', { name: /^Intune\b/ }).first().click()
  await expect(page).toHaveURL(/\/topics\/intune\?q=bitlocker$/)
  await searchBox(page).fill('autopilot')
  await page.evaluate(() => { history.back(); setTimeout(() => history.forward(), 100) })
  await expect(page).toHaveURL(/\/topics\/intune\?q=bitlocker$/)
  await expect(searchBox(page)).toHaveValue('bitlocker')
  await page.waitForTimeout(1200)
  await expect(page).toHaveURL(/\/topics\/intune\?q=bitlocker$/)
  await expect(searchBox(page)).toHaveValue('bitlocker')
})
