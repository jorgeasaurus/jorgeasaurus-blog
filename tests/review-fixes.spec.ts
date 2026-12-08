import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { decodePng } from './contrast.mjs'

/*
  The fixes from the design review against production: the filters open the
  home sheet and never move when pressed; archive rows carry one quiet
  excerpt line on wide screens; the pressed pill has a 3:1 edge; no post
  scrolls a phone sideways; prose is 18px in one measure of about 66
  characters on desktop, with code, tables and images wider; tags
  are quiet links again; the chrome keeps a plate in forced colours; phones
  get the social card's smaller photograph; scrollable code takes keyboard
  focus.
*/

const slugs = [...readFileSync(new URL('../src/content/posts.ts', import.meta.url), 'utf8').matchAll(/slug: '([^']+)'/g)].map((match) => match[1])
const post = '/powershell-try-catch-misses-errors'

test.beforeEach(async ({ context, baseURL }) => {
  const localOrigin = new URL(baseURL!).origin
  await context.route((url) => url.origin !== localOrigin, (route) => route.abort())
  await context.route('**/api/subscribe', (route) => route.abort())
})

async function settle(page: Page) {
  await page.addStyleTag({ content: '*,*::before,*::after{animation:none !important;transition:none !important}' })
  await page.evaluate(() => document.fonts.ready)
}

function pageOverflow(page: Page) {
  return page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
}

// The category pills are links to the topic hubs (SEO-3); the current one is marked.
function pillLink(page: Page, name: RegExp) {
  return page.getByRole('group', { name: 'Category quick filters' }).getByRole('link', { name })
}

test('the pills open the sheet and a pressed pill stays where it was', async ({ page }) => {
  for (const [width, height] of [[1440, 900], [1024, 800], [390, 844], [320, 740]] as const) {
    await page.setViewportSize({ width, height })
    await page.goto('/')
    await settle(page)
    const order = await page.locator('.post-sheet > *').evaluateAll((nodes) => nodes.map((node) => node.className.split(' ')[0]))
    expect(order, `order at ${width}`).toEqual(['listing-tools', 'post-card', 'post-archive'])

    for (const [name, label] of [[/^Intune\b/, 'Intune'], [/^Career & AI\b/, 'Career & AI'], [/^PowerShell & Graph\b/, 'PowerShell & Graph'], [/^All\b/, '']] as const) {
      const pill = pillLink(page, name)
      await pill.scrollIntoViewIfNeeded()
      const box = async () => pill.evaluate((element) => {
        const rect = element.getBoundingClientRect()
        return { x: rect.x, y: rect.y + window.scrollY, width: rect.width, height: rect.height }
      })
      const before = await box()
      await pill.click()
      await expect(pill).toHaveAttribute('aria-current', 'page')
      await page.waitForTimeout(100)
      const after = await box()
      for (const key of ['x', 'y', 'width', 'height'] as const) {
        expect(Math.abs(after[key] - before[key]), `${name} ${key} at ${width}: ${before[key]} -> ${after[key]}`).toBeLessThanOrEqual(1)
      }
      // The lead still follows the filter: the newest note on the pressed shelf.
      if (label) await expect(page.locator('.post-card--featured .post-card__category')).toHaveText(label)
      expect(await pageOverflow(page), `page overflow at ${width}`).toBeLessThanOrEqual(0)
    }
  }
})

test('at 320px the pills are one row that scrolls sideways and keeps the pressed pill in view', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 })
  await page.goto('/topics/career')
  await settle(page)
  const row = page.locator('.category-pills')
  const layout = await row.evaluate((element) => ({
    tops: [...new Set([...element.querySelectorAll('.category-pill')].map((pill) => Math.round(pill.getBoundingClientRect().top)))],
    scrolls: element.scrollWidth > element.clientWidth,
    overflowX: getComputedStyle(element).overflowX,
  }))
  expect(layout.tops).toHaveLength(1)
  expect(layout.scrolls).toBe(true)
  expect(layout.overflowX).toBe('auto')
  expect(await pageOverflow(page)).toBeLessThanOrEqual(0)

  const inView = (name: RegExp) => pillLink(page, name).evaluate((pill) => {
    const scroller = pill.parentElement!.getBoundingClientRect()
    const box = pill.getBoundingClientRect()
    return box.left >= scroller.left - 1 && box.right <= scroller.right + 1
  })
  // Arriving on a hub, its pill (the last one) is scrolled into view.
  await expect(pillLink(page, /^Career & AI\b/)).toHaveAttribute('aria-current', 'page')
  expect(await inView(/^Career & AI\b/)).toBe(true)

  // Keyboard: each pill takes focus in turn and is scrolled into view.
  await pillLink(page, /^All\b/).focus()
  expect(await inView(/^All\b/)).toBe(true)
  for (const name of [/^Intune\b/, /^PowerShell & Graph\b/, /^Career & AI\b/]) {
    await page.keyboard.press('Tab')
    await expect(pillLink(page, name)).toBeFocused()
    expect(await inView(name), `${name} in view after Tab`).toBe(true)
  }
  expect(await pageOverflow(page)).toBeLessThanOrEqual(0)
})

test('archive rows carry a quiet excerpt of at most two lines from 700px wide and none below', async ({ page }) => {
  for (const width of [1440, 700]) {
    await page.setViewportSize({ width, height: 900 })
    await page.goto('/')
    const rows = await page.locator('.archive-row').evaluateAll((nodes) => nodes.map((row) => {
      const title = row.querySelector('.archive-row__link')!
      const excerpts = row.querySelectorAll('.archive-row__excerpt')
      const excerpt = excerpts[0] as HTMLElement | undefined
      if (!excerpt) return { count: 0 }
      // The excerpt runs on from the date in the line under the title; that
      // line is what is clamped.
      const line = excerpt.parentElement!
      const lineStyle = getComputedStyle(line)
      const style = getComputedStyle(excerpt)
      const probe = document.createElement('span')
      probe.style.color = 'var(--ink-3)'
      row.append(probe)
      const ink3 = getComputedStyle(probe).color
      probe.remove()
      return {
        count: excerpts.length,
        visible: excerpt.getBoundingClientRect().height > 0,
        lines: Math.round(line.getBoundingClientRect().height / Number.parseFloat(lineStyle.lineHeight)) <= 2,
        below: excerpt.getBoundingClientRect().top >= title.getBoundingClientRect().bottom - 1,
        smaller: Number.parseFloat(style.fontSize) < Number.parseFloat(getComputedStyle(title).fontSize),
        quiet: style.color === ink3,
        clamped: lineStyle.webkitLineClamp === '2' && lineStyle.overflow === 'hidden',
        links: row.querySelectorAll('a').length,
      }
    }))
    expect(rows.length).toBeGreaterThan(30)
    for (const row of rows) {
      expect(row, `row at ${width}`).toEqual({ count: 1, visible: true, lines: true, below: true, smaller: true, quiet: true, clamped: true, links: 1 })
    }
  }
  for (const width of [699, 390, 320]) {
    await page.setViewportSize({ width, height: 900 })
    await page.goto('/')
    await expect(page.locator('.archive-row').first()).toBeVisible()
    expect(await page.locator('.archive-row__excerpt').evaluateAll((nodes) => nodes.filter((node) => node.getBoundingClientRect().height > 0).length), `excerpts at ${width}`).toBe(0)
  }
})

// The archive uses its sheet: each row runs from the sheet's left padding to
// its right. Under a title, one line starts with the date and runs on into
// the excerpt, so the row reads as one unit and the date adds no line, with
// nothing left alone at the sheet's right edge. The line keeps the excerpt's
// measure (48rem) plus the room the date takes (4rem).
test('archive rows span the archive sheet, with the date leading the line under the title', async ({ page }) => {
  for (const width of [1440, 1024, 700, 390]) {
    await page.setViewportSize({ width, height: 900 })
    await page.goto('/')
    await expect(page.locator('.archive-row').first()).toBeVisible()
    const layout = await page.locator('.post-archive').evaluate((sheet) => {
      const box = sheet.getBoundingClientRect()
      const style = getComputedStyle(sheet)
      const inner = {
        left: box.left + Number.parseFloat(style.paddingLeft) + Number.parseFloat(style.borderLeftWidth),
        right: box.right - Number.parseFloat(style.paddingRight) - Number.parseFloat(style.borderRightWidth),
      }
      const rows = [...sheet.querySelectorAll<HTMLElement>('.archive-row')].map((row) => {
        const rect = row.getBoundingClientRect()
        const title = row.querySelector('.archive-row__link')!.getBoundingClientRect()
        const date = row.querySelector('.archive-row__date')!.getBoundingClientRect()
        const lineElement = row.querySelector('.archive-row__date')!.parentElement!
        const line = lineElement.getBoundingClientRect()
        const excerpt = row.querySelector<HTMLElement>('.archive-row__excerpt')
        const first = excerpt && excerpt.getBoundingClientRect().height > 0 ? excerpt.getClientRects()[0] : null
        return {
          left: rect.left,
          right: rect.right,
          // The title's box is its grid track: nothing on the right holds a column.
          titleTrackRight: title.right,
          dateUnderTitle: date.top >= title.bottom - 1 && Math.abs(date.left - title.left) <= 1,
          excerptAfterDate: first ? first.left >= date.right - 1 && Math.abs(first.top - date.top) < 4 : null,
          lineWidth: line.width,
          text: lineElement.textContent ?? '',
        }
      })
      return { inner, rows }
    })
    expect(layout.rows.length, `rows at ${width}`).toBeGreaterThan(30)
    for (const row of layout.rows) {
      expect(Math.abs(row.left - layout.inner.left), `row left at ${width}`).toBeLessThanOrEqual(1)
      expect(Math.abs(row.right - layout.inner.right), `row right at ${width}`).toBeLessThanOrEqual(1)
      expect(row.dateUnderTitle, `date under its title at ${width}`).toBe(true)
      expect(Math.abs(row.titleTrackRight - row.right), `title spans its row at ${width}`).toBeLessThanOrEqual(1)
      expect(row.lineWidth, `line under the title at ${width}`).toBeLessThanOrEqual(832)
      // As text the line is the date, a space, then the excerpt; the dot between them is drawn.
      expect(row.text, `line text at ${width}`).toMatch(/^[A-Z][a-z]{2} \d{1,2}( \S|$)/)
    }
    // From 700px wide the excerpt shows, and it starts on the date's line.
    if (width >= 700) expect(layout.rows.every((row) => row.excerptAfterDate), `excerpts after dates at ${width}`).toBe(true)
  }
})

function luminance([r, g, b]: number[]) {
  const [R, G, B] = [r, g, b].map((channel) => {
    const value = channel / 255
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * R + 0.7152 * G + 0.0722 * B
}

function ratio(a: number[], b: number[]) {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (light + 0.05) / (dark + 0.05)
}

for (const scheme of ['dark', 'light'] as const) {
  test(`the pressed pill's edge holds 3:1 against the sheet, measured in pixels, in ${scheme}`, async ({ browser, baseURL }) => {
    for (const [width, height] of [[1440, 900], [390, 844]] as const) {
      const context = await browser.newContext({ baseURL, colorScheme: scheme, viewport: { width, height }, deviceScaleFactor: 1 })
      await context.route((url) => url.origin !== new URL(baseURL!).origin, (route) => route.abort())
      const page = await context.newPage()
      for (const path of ['/', '/?category=career']) {
        await page.goto(path)
        await settle(page)
        await page.waitForTimeout(150)
        const active = page.locator('.category-pill--active')
        const box = (await active.boundingBox())!
        const shot = decodePng(await page.screenshot({ type: 'png' }))
        const pixel = (x: number, y: number) => {
          const index = (Math.round(y) * shot.width + Math.round(x)) * 4
          return [...shot.pixels.slice(index, index + 3)]
        }
        const y = box.y + box.height / 2
        // The sheet just outside the pill, on both sides; the edge is the
        // pill's outermost pixel column on each side.
        const sides = [
          { edge: [box.x, box.x + 0.5], sheet: box.x - 3 },
          { edge: [box.x + box.width - 1, box.x + box.width - 1.5], sheet: box.x + box.width + 2 },
        ]
        for (const side of sides) {
          const sheet = pixel(side.sheet, y)
          const best = Math.max(...side.edge.map((x) => ratio(pixel(x, y), sheet)))
          console.log(`${scheme} ${width} ${path} pressed-pill edge ${best.toFixed(2)}:1 on rgb(${sheet.join(',')})`)
          expect(best, `${scheme} ${width} ${path}: edge vs sheet rgb(${sheet.join(',')})`).toBeGreaterThanOrEqual(3)
        }
        // Idle pills read as buttons: a wash and a hairline, not bare text.
        const idle = await page.locator('.category-pill:not(.category-pill--active)').first().evaluate((element) => {
          const style = getComputedStyle(element)
          return { background: style.backgroundColor, ring: style.boxShadow }
        })
        expect(idle.background).not.toBe('rgba(0, 0, 0, 0)')
        expect(idle.ring).toMatch(/0px 0px 0px 1px inset/)
      }
      await context.close()
    }
  })
}

test('no post scrolls the page sideways at 320 or 390px', async ({ page }) => {
  test.setTimeout(240_000)
  expect(slugs.length).toBeGreaterThan(30)
  const failures: string[] = []
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 800 })
    for (const slug of slugs) {
      await page.goto(`/${slug}`)
      await expect(page.locator('.post-content')).toBeVisible()
      const over = await pageOverflow(page)
      if (over > 0) failures.push(`${slug} at ${width}: ${over}px`)
    }
  }
  expect(failures).toEqual([])
})

test('the long-string posts wrap their title, lede and prose on phones, and code keeps its own scroll', async ({ page }) => {
  const cases = [
    [390, '/automating-device-management-with-powershell-function-invoke-appinstalleddevicesgroup'],
    [390, '/using-net-methods-in-powershell-with-practical-examples-youll-actually-reuse'],
    [320, '/learn-intune-powershell-automation'],
  ] as const
  for (const [width, path] of cases) {
    await page.setViewportSize({ width, height: 800 })
    await page.goto(path)
    await expect(page.locator('.post-content')).toBeVisible()
    expect(await pageOverflow(page), `${path} at ${width}`).toBeLessThanOrEqual(0)
    const wraps = await page.locator('.post__header h1, .post__lede, .post-content p, .post-content li, .post-content a').evaluateAll((nodes) => [...new Set(nodes.map((node) => getComputedStyle(node).overflowWrap))])
    expect(wraps).toEqual(['anywhere'])
  }
  await page.goto('/using-net-methods-in-powershell-with-practical-examples-youll-actually-reuse')
  await expect(page.locator('.post-content pre').first()).toBeAttached()
  const code = await page.locator('.post-content pre').evaluateAll((nodes) => nodes.map((node) => ({
    overflowX: getComputedStyle(node).overflowX,
    wraps: getComputedStyle(node).whiteSpace,
  })))
  expect(code.length).toBeGreaterThan(0)
  for (const block of code) expect(block).toEqual({ overflowX: 'auto', wraps: 'pre' })
})

test('at a 200% root font size home and a post do not scroll sideways on phones', async ({ page }) => {
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 800 })
    for (const path of ['/', post, '/learn-intune-powershell-automation']) {
      await page.goto(path)
      await page.addStyleTag({ content: 'html { font-size: 200% }' })
      // The page's one h1: on the home page, the site's name in the hero.
      await expect(page.locator('h1')).toBeVisible()
      await page.waitForTimeout(100)
      expect(await pageOverflow(page), `${path} at ${width}`).toBeLessThanOrEqual(0)
    }
  }
})

// The left and right edges of what the selector finds in the article, and
// how many characters each full line of its paragraphs holds (a paragraph's
// last line is short by nature, so it is left out).
function articleLayout(page: Page) {
  return page.evaluate(() => {
    const edges = (selector: string) => [...document.querySelectorAll(selector)]
      .filter((element) => element.getBoundingClientRect().width > 0)
      .map((element) => {
        const box = element.getBoundingClientRect()
        return { left: Math.round(box.left), right: Math.round(box.right) }
      })
    const lines: number[] = []
    for (const paragraph of document.querySelectorAll('.post-content > p:not(:has(img))')) {
      const counts = new Map<number, number>()
      const walker = document.createTreeWalker(paragraph, NodeFilter.SHOW_TEXT)
      for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
        for (let index = 0; index < node.data.length; index++) {
          const range = document.createRange()
          range.setStart(node, index)
          range.setEnd(node, index + 1)
          const rect = range.getClientRects()[0]
          if (!rect) continue
          const top = Math.round(rect.top)
          counts.set(top, (counts.get(top) ?? 0) + 1)
        }
      }
      lines.push(...[...counts.values()].slice(0, -1))
    }
    lines.sort((a, b) => a - b)
    return {
      text: edges('.post-content > :is(p, ul, ol, h2, h3, blockquote, hr):not(:has(img))'),
      wide: edges('.post-content > :is(.code-block, .post-table-scroll)'),
      header: edges('.post__header h1'),
      lede: edges('.post__lede'),
      closing: edges('article > :is(.author-card, .related-notes, .newsletter-signup)'),
      sheet: edges('article.content-panel')[0],
      median: lines[Math.floor(lines.length / 2)],
      longest: lines.at(-1)!,
      size: getComputedStyle(document.querySelector('.post-content > p')!).fontSize,
    }
  })
}

// One measure for an article's text, about 66 characters a line: its prose,
// lists, headings and quotes share one left and one right edge, the lede
// keeps within it, and the title and the closing blocks start where the
// text does. Code and tables
// are wider and reach past the text evenly on both sides; on a phone
// everything takes the column's width.
test('article text keeps one measure; code, tables and images reach past it evenly', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/export-bitlocker-keys-before-deleting-stale-entra-devices')
  await expect(page.locator('.post-content')).toBeVisible()
  await settle(page)
  const desktop = await articleLayout(page)
  expect(desktop.size).toBe('18px')
  const [text] = desktop.text
  expect(desktop.text.filter((box) => box.left !== text.left || box.right !== text.right)).toEqual([])
  expect(desktop.median).toBeGreaterThanOrEqual(60)
  expect(desktop.median).toBeLessThanOrEqual(70)
  expect(desktop.longest).toBeLessThanOrEqual(80)
  expect(desktop.header[0].left).toBe(text.left)
  // The lede is prose: it starts where the text does and keeps to its measure.
  expect(desktop.lede[0].left).toBe(text.left)
  expect(desktop.lede[0].right).toBeLessThanOrEqual(text.right)
  expect(desktop.closing.length).toBeGreaterThanOrEqual(3)
  expect(desktop.closing.filter((box) => box.left !== text.left)).toEqual([])
  expect(desktop.wide.length).toBeGreaterThanOrEqual(2)
  for (const box of desktop.wide) {
    expect(text.left - box.left).toBeGreaterThan(40)
    expect(Math.abs((text.left - box.left) - (box.right - text.right))).toBeLessThanOrEqual(1)
    expect(box.right).toBeLessThanOrEqual(desktop.sheet.right)
  }

  await page.setViewportSize({ width: 390, height: 844 })
  const phone = await articleLayout(page)
  expect(phone.size).toBe('16.48px')
  const [column] = phone.text
  for (const box of [...phone.text, ...phone.wide, ...phone.closing]) expect(box).toEqual(column)

  // An image is centred on the text and may be wider than it.
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/bitlocker-startup-pin-after-autopilot')
  await expect(page.locator('.post-content')).toBeVisible()
  await settle(page)
  const images = await page.evaluate(() => {
    const text = document.querySelector('.post-content > p:not(:has(img))')!.getBoundingClientRect()
    return [...document.querySelectorAll('.post-content > p > .image-expand-trigger img')].map((image) => {
      const box = image.getBoundingClientRect()
      return { offset: Math.abs((box.left + box.right) / 2 - (text.left + text.right) / 2), width: box.width, text: text.width }
    })
  })
  expect(images.length).toBeGreaterThan(2)
  for (const image of images) expect(image.offset).toBeLessThanOrEqual(1)
  expect(images.some((image) => image.width > image.text)).toBe(true)
})

test('tags are quiet links to the keyword hub on the article and on the lead', async ({ page }) => {
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 })
    await page.goto('/export-bitlocker-keys-before-deleting-stale-entra-devices')
    await expect(page.locator('.post-content')).toBeVisible()
    await expect(page.locator('.post__header').getByRole('list', { name: 'Tags' })).toHaveCount(0)
    const tags = page.locator('article').getByRole('list', { name: 'Tags' }).getByRole('link')
    expect(await tags.allTextContents()).toEqual(['intune', 'microsoft-graph', 'powershell', 'windows', 'bitlocker', 'endpoint-management'])
    for (const tag of await tags.all()) {
      const text = (await tag.textContent())!.trim()
      await expect(tag).toHaveAttribute('href', `/topics/${text}`)
      const style = await tag.evaluate((element) => {
        const computed = getComputedStyle(element)
        return { transform: computed.textTransform, background: computed.backgroundColor, size: Number.parseFloat(computed.fontSize) }
      })
      expect(style).toEqual({ transform: 'none', background: 'rgba(0, 0, 0, 0)', size: 13 })
    }
    // The tags close the article: after its body, before the author, inside the column.
    const placement = await page.evaluate(() => {
      const list = document.querySelector('article .post-tags')!.getBoundingClientRect()
      const body = document.querySelector('.post-content')!.getBoundingClientRect()
      const author = document.querySelector('.author-card')!.getBoundingClientRect()
      return {
        after: list.top >= body.bottom,
        before: list.bottom <= author.top,
        inside: list.left >= body.left - 1 && list.right <= body.right + 1,
      }
    })
    expect(placement).toEqual({ after: true, before: true, inside: true })
    expect(await pageOverflow(page)).toBeLessThanOrEqual(0)
  }

  await page.goto('/')
  const leadTag = page.locator('.post-card--featured').getByRole('list', { name: 'Tags' }).getByRole('link', { name: 'microsoft-graph', exact: true })
  await leadTag.click()
  await expect(page).toHaveURL(/\/topics\/microsoft-graph$/)
  await expect(page.locator('.post-filters__keyword')).toHaveText('Keyword microsoft-graph')
  await expect(page.locator('.archive-row .post-tags, .archive-row a[href^="/topics/"]')).toHaveCount(0)
})

test('in forced colours the top bar keeps a Canvas plate and a CanvasText edge', async ({ page }) => {
  await page.emulateMedia({ forcedColors: 'active' })
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 800 })
    await page.goto('/')
    const nav = page.locator('nav.topbar')
    await expect(nav).toBeVisible()
    const read = await nav.evaluate((element) => {
      const probe = document.createElement('div')
      probe.style.cssText = 'background: Canvas; color: CanvasText; position: absolute'
      document.body.append(probe)
      const system = { canvas: getComputedStyle(probe).backgroundColor, text: getComputedStyle(probe).color }
      probe.remove()
      const style = getComputedStyle(element)
      return {
        system,
        background: style.backgroundColor,
        widths: [style.borderTopWidth, style.borderRightWidth, style.borderBottomWidth, style.borderLeftWidth],
        colors: [...new Set([style.borderTopColor, style.borderRightColor, style.borderBottomColor, style.borderLeftColor])],
        styles: [...new Set([style.borderTopStyle, style.borderBottomStyle])],
      }
    })
    expect(read.background).toBe(read.system.canvas)
    expect(read.widths).toEqual(['1px', '1px', '1px', '1px'])
    expect(read.colors).toEqual([read.system.text])
    expect(read.styles).toEqual(['solid'])
    // The home sheets sit on the canvas too, not on the band.
    const sheets = await page.locator('.post-sheet > *').evaluateAll((nodes) => [...new Set(nodes.map((node) => getComputedStyle(node).backgroundColor))])
    expect(sheets).toEqual([read.system.canvas])
    for (const path of ['/about', '/projects', '/no-such-page', post]) {
      await page.goto(path)
      await expect(page.locator('main h1').first()).toBeVisible()
      const sheet = page.locator('main .glass-panel:not(.topbar)').first()
      await expect.poll(() => sheet.evaluate((element) => getComputedStyle(element).backgroundColor), { message: `${path} at ${width}` }).toBe(read.system.canvas)
    }
    await page.goto('/')
    if (width === 390) {
      await page.getByRole('button', { name: 'Menu' }).click()
      const menu = await page.locator('.topbar-menu').evaluate((element) => [getComputedStyle(element).borderTopWidth, getComputedStyle(element).borderTopStyle])
      expect(menu).toEqual(['1px', 'solid'])
    }
  }
})

// SPD-2: the social card's photograph is chosen by viewport width and pixel
// density, as AVIF where the browser takes it, and the 3840px master is
// never downloaded. No other page fetches it.
for (const [width, height, scale, expected] of [
  [390, 844, 3, '/images/site/wallpaper-1080w.avif'],
  [900, 1200, 2, '/images/site/wallpaper-1080w.avif'],
  [1280, 800, 1, '/images/site/wallpaper-1440w.avif'],
  [1440, 900, 1, '/images/site/wallpaper-1440w.avif'],
  [1024, 768, 2, '/images/site/wallpaper-1920w.avif'],
  [1920, 1080, 1, '/images/site/wallpaper-1920w.avif'],
  [1280, 800, 2, '/images/site/wallpaper-2560w.avif'],
  [1440, 900, 2, '/images/site/wallpaper-2560w.avif'],
  [2560, 1440, 1, '/images/site/wallpaper-2560w.avif'],
  [2560, 1440, 2, '/images/site/wallpaper-3840w.avif'],
] as const) {
  test(`a ${width}px viewport at ${scale}x loads ${expected} and no other backdrop`, async ({ browser, baseURL }) => {
    const context = await browser.newContext({ baseURL, viewport: { width, height }, deviceScaleFactor: scale, colorScheme: 'dark' })
    await context.route((url) => url.origin !== new URL(baseURL!).origin, (route) => route.abort())
    const page = await context.newPage()
    const requested: string[] = []
    page.on('request', (request) => requested.push(new URL(request.url()).pathname))
    await page.goto('/social-card')
    await expect(page.locator('.social-card-panel')).toBeVisible()
    await expect.poll(() => requested.includes(expected)).toBe(true)
    await page.waitForTimeout(300)
    expect(requested.filter((path) => path.startsWith('/images/site/'))).toEqual([expected])
    await context.close()
  })
}

test('scrollable code takes keyboard focus with a name; the active top-bar link is the current page', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/using-net-methods-in-powershell-with-practical-examples-youll-actually-reuse')
  await expect(page.locator('.post-content')).toBeVisible()
  // The built page's blocks carry no tab stop; React gives each scrollable
  // one its tab stop, all in one render, once it has hydrated the page.
  await expect(page.locator('.post-content pre[tabindex="0"]').first()).toBeAttached()
  const blocks = await page.locator('.post-content pre').evaluateAll((nodes) => nodes.map((node) => ({
    scrollable: node.scrollWidth > node.clientWidth + 1,
    tabIndex: node.getAttribute('tabindex'),
    role: node.getAttribute('role'),
    label: node.getAttribute('aria-label') ?? '',
  })))
  const scrollable = blocks.filter((block) => block.scrollable)
  expect(scrollable.length).toBeGreaterThan(0)
  for (const block of scrollable) {
    expect(block.tabIndex).toBe('0')
    expect(block.role).toBe('region')
    expect(block.label).toMatch(/ode sample$/)
  }
  for (const block of blocks.filter((item) => !item.scrollable)) expect(block.tabIndex).toBeNull()

  const pre = page.locator('.post-content pre[tabindex="0"]').first()
  await pre.focus()
  await expect(pre).toBeFocused()
  expect(await pre.evaluate((element) => getComputedStyle(element).outlineStyle)).not.toBe('none')
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowRight')
  await expect.poll(() => pre.evaluate((element) => element.scrollLeft)).toBeGreaterThan(0)

  for (const [path, name] of [['/', 'Home'], ['/learn-intune-powershell-automation', 'Start here'], ['/topics', 'Topics'], ['/projects', 'Projects'], ['/about', 'About']] as const) {
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.goto(path)
    const nav = page.getByRole('navigation', { name: 'Primary navigation' })
    await expect(nav.getByRole('link', { name, exact: true })).toHaveAttribute('aria-current', 'page')
    await expect(nav.locator('[aria-current]')).toHaveCount(1)
  }
})

test('narrowing the window to the scrolling row keeps the pressed pill in view', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/topics/career')
  await settle(page)
  const pill = pillLink(page, /^Career & AI\b/)
  await expect(pill).toHaveAttribute('aria-current', 'page')
  await page.setViewportSize({ width: 320, height: 740 })
  await expect.poll(() => pill.evaluate((element) => {
    const scroller = element.parentElement!.getBoundingClientRect()
    const box = element.getBoundingClientRect()
    return box.left >= scroller.left - 1 && box.right <= scroller.right + 1
  })).toBe(true)
})

test('wrapped tag links do not overlap, stay 24px tall, and the lists keep their role', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 })
  await page.goto('/export-bitlocker-keys-before-deleting-stale-entra-devices')
  await expect(page.locator('.post-content')).toBeVisible()
  const boxes = await page.locator('article .post-tags__link').evaluateAll((nodes) => nodes.map((node) => {
    const rect = node.getBoundingClientRect()
    return { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom }
  }))
  expect(new Set(boxes.map((box) => Math.round(box.top))).size).toBeGreaterThan(1)
  for (const [index, a] of boxes.entries()) {
    expect(a.bottom - a.top).toBeGreaterThanOrEqual(24)
    for (const b of boxes.slice(index + 1)) {
      const overlaps = a.left < b.right && b.left < a.right && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5
      expect(overlaps).toBe(false)
    }
  }
  await expect(page.locator('article .post-tags')).toHaveAttribute('role', 'list')
  await page.goto('/')
  await expect(page.locator('.archive-list').first()).toHaveAttribute('role', 'list')
  // On the lead, no tag target reaches into the category link's target.
  for (const width of [320, 390, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    const gap = await page.locator('.post-card--featured').evaluate((card) => {
      const category = card.querySelector('.post-card__category')!.getBoundingClientRect()
      const tops = [...card.querySelectorAll('.post-tags__link')].map((link) => link.getBoundingClientRect().top)
      return Math.min(...tops) - category.bottom
    })
    expect(gap, `lead tag gap at ${width}`).toBeGreaterThanOrEqual(-0.5)
  }
})

test('the top bar is a separate plate over the sheets, and the current page is marked, in both schemes', async ({ browser, baseURL }) => {
  for (const scheme of ['dark', 'light'] as const) {
    const context = await browser.newContext({ baseURL, colorScheme: scheme, viewport: { width: 1440, height: 900 } })
    await context.route((url) => url.origin !== new URL(baseURL!).origin, (route) => route.abort())
    const page = await context.newPage()
    await page.goto('/')
    const bar = await page.locator('nav.topbar').evaluate((element) => getComputedStyle(element).boxShadow)
    expect(bar, scheme).toMatch(/0px 0px 0px 1px/)
    const current = await page.locator('.nav-link--active').evaluate((element) => getComputedStyle(element).boxShadow)
    expect(current, scheme).toMatch(/0px 0px 0px 1px inset/)
    await context.close()
  }
})

test('the whole lead is its link, a filter change is announced, and Clear filter hands focus to All', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/')
  const lead = page.locator('.post-card--featured')
  const href = await lead.locator('.post-card-link').getAttribute('href')
  const box = (await lead.boundingBox())!
  await page.mouse.click(box.x + box.width - 60, box.y + box.height / 2)
  await expect(page).toHaveURL(new RegExp(`${href}$`))

  await page.goto('/topics/career')
  await expect(page.locator('.post-filter-status')).toHaveText(/^\d+ posts shown\.$/)
  await page.getByRole('link', { name: 'Clear filter ×' }).focus()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/\/$/)
  await expect(pillLink(page, /^All\b/)).toBeFocused()
  await expect(page.locator('.post-filter-status')).toHaveText('')
})

test('a table is a tab stop only when it scrolls sideways', async ({ page }) => {
  const path = '/microsoft-graph-delegated-vs-application-permissions'
  // At 640px tables are still tables, and the widest of them scrolls. Below
  // 600px they stack into cards, and none scrolls.
  for (const [width, scrolling] of [[1440, null], [640, true], [320, false]] as const) {
    await page.setViewportSize({ width, height: 800 })
    await page.goto(path)
    await expect(page.locator('.post-table-scroll').first()).toBeAttached()
    const tables = await page.locator('.post-table-scroll').evaluateAll((nodes) => nodes.map((node) => ({
      scrolls: node.scrollWidth > node.clientWidth + 1,
      stop: node.getAttribute('tabindex') === '0',
      named: node.getAttribute('aria-label') === 'Scrollable table',
    })))
    for (const table of tables) expect(table.stop && table.named, `${width}: ${JSON.stringify(table)}`).toBe(table.scrolls)
    if (scrolling !== null) expect(tables.some((table) => table.scrolls), `a table scrolls at ${width}`).toBe(scrolling)
  }
})
