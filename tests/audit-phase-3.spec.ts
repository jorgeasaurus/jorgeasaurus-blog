import { readFileSync, statSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import posts from '../src/content/posts'
import { resolvePostModified, type PostEdits } from '../src/lib/postDates.mjs'

/*
  Audit baseline 2026-12-05, phase 3: SEO-2 (home title, tagline and
  descriptions), CON-1 (byline and author card), SCH-1 (one Person node),
  SCH-3 (page types), SCH-4 and CON-3 (updated dates). The schema checks on
  the built HTML of every sitemap URL are scripts/structured-data.test.mjs,
  and the date rules are in scripts/audit-phase-3.test.mjs; both run in the
  build this suite starts from.
*/

const origin = 'https://www.jorgeasaur.us'
const personId = `${origin}/#person`
const siteDescription = 'Field notes on PowerShell, endpoint management, Microsoft Graph, and automation.'
const edits: PostEdits = JSON.parse(readFileSync(new URL('../src/content/postEdits.json', import.meta.url), 'utf8'))
const dated = posts.map((post) => ({ post, modified: resolvePostModified(post, edits).date }))
const revised = dated.find(({ post, modified }) => modified !== post.date)!
const unrevised = dated.find(({ post, modified }) => modified === post.date)!
const longDate = (date: string) => {
  const [year, month, day] = date.split('-').map(Number)
  return new Date(year, month - 1, day).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })
}

test.beforeEach(async ({ context, page, baseURL }) => {
  const localOrigin = new URL(baseURL!).origin
  await context.route((url) => url.origin !== localOrigin, (route) => route.abort())
  await page.addInitScript(() => localStorage.setItem('newsletter-popup-subscribed', 'true'))
})

type Node = Record<string, unknown>

// The page's graph, once the route has written its own (the preview server
// answers every path with the home page's HTML first). The Person node's url
// is /about on every page, so it does not count as the page's own node.
async function graph(page: Page, path: string) {
  let nodes: Node[] = []
  await expect.poll(async () => {
    const data = await page.locator('head script#ld-graph').evaluate((node) => JSON.parse(node.textContent || '{}'))
    nodes = data['@graph'] ?? []
    return nodes.some((node) => node['@type'] !== 'Person' && (node['@id'] === `${origin}${path}` || node.url === `${origin}${path}`))
  }, { message: `structured data for ${path}` }).toBe(true)
  return nodes
}

const metaContent = (page: Page, selector: string) => page.locator(`head meta[${selector}]`).getAttribute('content')

test('SEO-2: the home page has a descriptive title, a visible tagline and one description everywhere', async ({ page, request }) => {
  await page.goto('/')
  const title = await page.title()
  expect(title).toBe('Jorgeasaurus: PowerShell, Intune and Microsoft Graph notes')
  expect(title.length).toBeLessThanOrEqual(60)

  await expect(page.getByRole('heading', { level: 1, name: 'Endpoint drift, reconciled.' })).toBeVisible()
  const heading = page.getByRole('heading', { level: 2, name: 'Field notes', exact: true })
  const tagline = page.locator('.site-tagline')
  await expect(tagline).toBeVisible()
  await expect(tagline).toHaveText('PowerShell, Intune and Microsoft Graph field notes')
  for (const term of ['PowerShell', 'Intune', 'Microsoft Graph']) expect(title).toContain(term)
  // Under the heading, and before the posts.
  const [headingBox, taglineBox, sheetBox] = await Promise.all(
    [heading, tagline, page.locator('.post-sheet')].map((locator) => locator.boundingBox()),
  )
  expect(taglineBox!.y).toBeGreaterThanOrEqual(headingBox!.y + headingBox!.height)
  expect(taglineBox!.y + taglineBox!.height).toBeLessThanOrEqual(sheetBox!.y)

  const feed = await (await request.get('/rss.xml')).text()
  expect(feed.match(/<channel>[\s\S]*?<description>([^<]*)<\/description>/)?.[1]).toBe(siteDescription)
  expect(await metaContent(page, 'name="description"')).toBe(siteDescription)
  expect(await metaContent(page, 'property="og:description"')).toBe(siteDescription)
  expect(await metaContent(page, 'name="twitter:description"')).toBe(siteDescription)

  // The HTML as served, before any script runs, says the same.
  const html = await (await request.get('/')).text()
  expect(html).toContain(`<title>${title}</title>`)
  for (const key of ['name="description"', 'property="og:description"', 'name="twitter:description"']) {
    expect(html).toContain(`<meta ${key} content="${siteDescription}" />`)
  }
})

test('SEO-2: the tagline fits the page from 320px to 1440px in both schemes', async ({ page }) => {
  for (const colorScheme of ['dark', 'light'] as const) {
    await page.emulateMedia({ colorScheme })
    for (const width of [320, 390, 768, 1280, 1440]) {
      await page.setViewportSize({ width, height: 800 })
      await page.goto('/')
      const tagline = page.locator('.site-tagline')
      await expect(tagline).toBeVisible()
      const box = (await tagline.boundingBox())!
      expect(box.x, `left edge at ${width}`).toBeGreaterThanOrEqual(0)
      expect(box.x + box.width, `right edge at ${width}`).toBeLessThanOrEqual(width)
      expect(await page.evaluate(() => document.documentElement.scrollWidth), `page width at ${width}`).toBeLessThanOrEqual(width)
    }
  }
})

test('CON-1, CON-3: an article has a byline under its title with the author, a link to /about and its dates', async ({ page }) => {
  for (const { post, modified } of [revised, unrevised]) {
    await page.goto(`/${post.slug}`)
    const header = page.locator('.post__header')
    const byline = header.locator('.post-byline')
    await expect(byline).toBeVisible()

    // Directly under the title.
    expect(await header.locator('h1 + *').getAttribute('class')).toBe('post-byline')
    await expect(byline.locator('.post-byline__author')).toHaveText('Jorge Suarez, Microsoft MVP')
    const link = byline.getByRole('link')
    await expect(link).toHaveCount(1)
    await expect(link).toHaveText('Jorge Suarez')
    await expect(link).toHaveAttribute('href', '/about')

    // The photo is the About page's portrait; beside the name it is decorative.
    const photo = byline.locator('img')
    await expect(photo).toHaveAttribute('src', '/images/me.jpeg')
    await expect(photo).toHaveAttribute('alt', '')
    await expect(photo).toHaveAttribute('width', '40')
    await expect(photo).toHaveAttribute('height', '40')
    expect(await photo.evaluate((image) => [image.clientWidth, image.clientHeight])).toEqual([40, 40])
    expect(statSync(new URL('../public/images/me.jpeg', import.meta.url)).size).toBeLessThanOrEqual(20_000)

    const times = byline.locator('time')
    await expect(times.first()).toHaveAttribute('datetime', post.date)
    await expect(times.first()).toHaveText(longDate(post.date))
    await expect(byline).toContainText('Published')
    if (modified === post.date) {
      await expect(times).toHaveCount(1)
      await expect(byline).not.toContainText('Updated')
    } else {
      await expect(times).toHaveCount(2)
      await expect(times.nth(1)).toHaveAttribute('datetime', modified)
      await expect(times.nth(1)).toHaveText(longDate(modified))
      await expect(byline).toContainText('Updated')
    }
    // The date is stated once in the header.
    await expect(header.locator('time')).toHaveCount(await times.count())
    await expect(header.locator('.post-card-date')).toHaveCount(1)

    // The visible name is the schema's name, and the dates are the schema's dates.
    const nodes = await graph(page, `/${post.slug}`)
    const person = nodes.find((node) => node['@type'] === 'Person')!
    const article = nodes.find((node) => node['@type'] === 'Article')!
    expect(await link.textContent()).toBe(person.name)
    expect(article.datePublished).toBe(post.date)
    expect(article.dateModified).toBe(modified)
    if (modified === post.date) {
      await expect(page.locator('head meta[property="article:modified_time"]')).toHaveCount(0)
    } else {
      expect(await metaContent(page, 'property="article:modified_time"')).toBe(modified)
    }
  }
})

test('CON-1: the byline keeps its place while the photo loads and fits narrow screens', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 })
  let release = () => {}
  const held = new Promise<void>((resolve) => { release = resolve })
  await page.route('**/images/me.jpeg', async (route) => {
    await held
    await route.continue()
  })
  // The photo is in the built page (SEO-1), so the page's load waits for it.
  await page.goto(`/${revised.post.slug}`, { waitUntil: 'domcontentloaded' })
  const byline = page.locator('.post-byline')
  await expect(byline).toBeVisible()
  const measure = () => page.evaluate(() => {
    const rect = (selector: string) => {
      const box = document.querySelector(selector)!.getBoundingClientRect()
      return [box.x, box.y, box.width, box.height].map((value) => Math.round(value))
    }
    return { byline: rect('.post-byline'), photo: rect('.post-byline__photo'), lede: rect('.post__lede') }
  })
  const before = await measure()
  expect(await byline.locator('img').evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0)).toBe(false)
  release()
  await expect.poll(() => byline.locator('img').evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0)).toBe(true)
  expect(await measure()).toEqual(before)
  expect(before.photo.slice(2)).toEqual([40, 40])
  expect(before.byline[0] + before.byline[2]).toBeLessThanOrEqual(320)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
})

test('CON-1: an article ends with an author card in the About page\'s words', async ({ page }) => {
  await page.goto('/about')
  const lede = (await page.locator('.about-lede').textContent())!.trim()
  const aboutText = (await page.locator('.about-content').textContent())!.replace(/\s+/g, ' ')
  expect(lede.length).toBeGreaterThan(40)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Jorge Suarez')
  // The About page supports the byline's credential.
  expect(lede).toContain('Microsoft MVP')
  await expect(page.getByRole('link', { name: 'Microsoft MVP profile' })).toHaveAttribute('href', /^https:\/\/mvp\.microsoft\.com\//)

  await page.goto(`/${unrevised.post.slug}`)
  const card = page.getByRole('region', { name: 'About the author' })
  await expect(card).toBeVisible()
  const paragraphs = (await card.locator('.author-card__text p:not(.author-card__name)').allTextContents()).map((text) => text.trim())
  expect(paragraphs.length).toBeGreaterThan(0)
  expect(paragraphs[0]).toBe(lede)
  for (const paragraph of paragraphs.slice(1)) expect(aboutText).toContain(paragraph)

  const link = card.getByRole('link')
  await expect(link).toHaveCount(1)
  await expect(link).toHaveText('Jorge Suarez')
  await expect(link).toHaveAttribute('href', '/about')
  const photo = card.locator('img')
  await expect(photo).toHaveAttribute('alt', '')
  await expect(photo).toHaveAttribute('width', '64')
  await expect(photo).toHaveAttribute('height', '64')

  // After the article's text, before the related notes.
  const order = await page.locator('article.content-panel > *').evaluateAll((nodes) => nodes.map((node) => node.className.split(' ')[0]))
  expect(order.indexOf('author-card')).toBeGreaterThan(order.indexOf('post-content'))
  if (order.includes('related-notes')) expect(order.indexOf('author-card')).toBeLessThan(order.indexOf('related-notes'))

  for (const width of [320, 1440]) {
    await page.setViewportSize({ width, height: 800 })
    const box = (await card.boundingBox())!
    expect(box.x + box.width, `card at ${width}`).toBeLessThanOrEqual(width)
    expect(await page.evaluate(() => document.documentElement.scrollWidth), `page at ${width}`).toBeLessThanOrEqual(width)
  }
})

test('SCH-1: every page carries one Person node and articles point at it', async ({ page }) => {
  for (const path of ['/', '/about', '/projects', `/${revised.post.slug}`]) {
    await page.goto(path)
    await expect(page.locator('#root')).not.toBeEmpty()
    const nodes = await graph(page, path)
    const people = nodes.filter((node) => node['@type'] === 'Person')
    expect(people, path).toHaveLength(1)
    expect(people[0]).toMatchObject({
      '@id': personId,
      name: 'Jorge Suarez',
      alternateName: 'Jorgeasaurus',
      image: `${origin}/images/me.jpeg`,
      knowsAbout: ['PowerShell', 'Microsoft Intune', 'Microsoft Graph', 'Endpoint management'],
    })
    expect(people[0].jobTitle).toBeTruthy()
    expect(people[0].description).toBeTruthy()
    for (const article of nodes.filter((node) => node['@type'] === 'Article')) {
      expect(article.author).toEqual({ '@id': personId })
      expect(article.publisher).toEqual({ '@id': personId })
    }
  }

  // sameAs lists the profiles the site links, and the X profile of the
  // handle the page names in twitter:site, which no page links.
  await page.goto('/about')
  const sameAs = (await graph(page, '/about')).find((node) => node['@type'] === 'Person')!.sameAs as string[]
  const linked = await page.locator('a[href^="http"]').evaluateAll((links) => links.map((link) => link.getAttribute('href')))
  const handle = await page.locator('head meta[name="twitter:site"]').getAttribute('content')
  const x = `https://x.com/${handle!.slice(1)}`
  expect(x).toBe('https://x.com/jorgeasaurus')
  expect(sameAs).toContain(x)
  expect(sameAs.length).toBeGreaterThanOrEqual(4)
  for (const url of sameAs.filter((url) => url !== x)) expect(linked, url).toContain(url)
  // The schema's description and job title are the page's own words.
  const person = (await graph(page, '/about')).find((node) => node['@type'] === 'Person')!
  const lede = (await page.locator('.about-lede').textContent())!.trim()
  expect(person.description).toBe(lede)
  expect(lede.startsWith(person.jobTitle as string)).toBe(true)
})

test('SCH-3: /about is a ProfilePage about the person and /projects is a CollectionPage', async ({ page }) => {
  await page.goto('/about')
  const about = (await graph(page, '/about')).find((node) => node['@id'] === `${origin}/about`)!
  expect(about['@type']).toBe('ProfilePage')
  expect(about.mainEntity).toEqual({ '@id': personId })

  await page.goto('/projects')
  const projects = (await graph(page, '/projects')).find((node) => node['@id'] === `${origin}/projects`)!
  expect(projects['@type']).toBe('CollectionPage')
})

test('SCH-4, CON-3: only revised posts carry a later date, in the page and in the sitemap', async ({ request }) => {
  const sitemap = await (await request.get('/sitemap.xml')).text()
  const later = dated.filter(({ post, modified }) => modified !== post.date)
  expect(later.length).toBeGreaterThan(0)
  expect(later.length).toBeLessThan(posts.length / 2)
  for (const { post, modified } of dated) {
    expect(modified >= post.date, post.slug).toBe(true)
    const lastmod = sitemap.match(new RegExp(`<loc>${origin}/${post.slug}</loc>\\s*<lastmod>([^<]+)</lastmod>`))?.[1]
    // A noindex post is not in the sitemap (CON-2).
    expect(lastmod, post.slug).toBe(post.noindex ? undefined : modified)
    const html = await (await request.get(`/${post.slug}/index.html`)).text()
    const data = JSON.parse(html.match(/<script type="application\/ld\+json" id="ld-graph">([\s\S]*?)<\/script>/)![1])
    const article = data['@graph'].find((node: Record<string, unknown>) => node['@type'] === 'Article')
    expect(article.datePublished, post.slug).toBe(post.date)
    expect(article.dateModified, post.slug).toBe(modified)
  }
})
