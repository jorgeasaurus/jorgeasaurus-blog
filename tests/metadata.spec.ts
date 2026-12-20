import { serializeJsonLd } from '../src/lib/pageMetadata.mjs'
import { expect, test, type Page, type BrowserContext } from '@playwright/test'
import posts from '../src/content/posts'

const origin = 'https://www.jorgeasaur.us'
const [firstPost] = posts

// The first of an article's related field notes: an in-app link to another
// article, and that article.
async function relatedLink(page: Page) {
  const link = page.getByRole('region', { name: 'Related field notes' }).getByRole('link').first()
  const href = await link.getAttribute('href')
  const post = posts.find((candidate) => `/${candidate.slug}` === href)
  expect(post, `related link ${href}`).toBeTruthy()
  return { link, post: post! }
}

async function head(page: Page) {
  return page.evaluate(() => ({
    title: document.title,
    canonical: [...document.head.querySelectorAll('link[rel="canonical"]')]
      .map((node) => node.getAttribute('href')),
    meta: [...document.head.querySelectorAll<HTMLMetaElement>(
      'meta[name="description"], meta[name="robots"], meta[property^="og:"], meta[name^="twitter:"], meta[property^="article:"]',
    )].map((node) => [node.name || node.getAttribute('property'), node.content])
      .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b))),
    schema: [...document.head.querySelectorAll('script[type="application/ld+json"]')]
      .map((node) => JSON.parse(node.textContent || '{}')),
  }))
}

async function uniqueHead(page: Page) {
  const state = await head(page)
  expect(state.canonical.length).toBeLessThanOrEqual(1)
  expect(state.schema.length).toBeLessThanOrEqual(1)
  const singletons = state.meta.filter(([key]) => key !== 'article:tag').map(([key]) => key)
  expect(singletons.length).toBe(new Set(singletons).size)
  const tags = state.meta.filter(([key]) => key === 'article:tag').map(([, value]) => value)
  expect(tags.length).toBe(new Set(tags).size)
}

async function meta(page: Page, selector: string, value: string) {
  await expect(page.locator(`head meta[${selector}]`)).toHaveAttribute('content', value)
}

async function postHead(page: Page, post: typeof firstPost) {
  await expect(page.getByRole('heading', { level: 1, name: post.title, exact: true })).toBeVisible()
  // SEO-4: the site name only where both fit in 60 characters.
  const withSiteName = `${post.title} | Jorgeasaurus`
  await expect(page).toHaveTitle(withSiteName.length <= 60 ? withSiteName : post.title)
  await meta(page, 'name="description"', post.description || '')
  await meta(page, 'name="robots"', 'index,follow')
  await meta(page, 'property="og:type"', 'article')
  await expect(page.locator('head link[rel="canonical"]')).toHaveAttribute('href', `${origin}/${post.slug}`)
  // SEO-5: a post without a card of its own has a generated one.
  await meta(page, 'property="og:image"', `${origin}${post.socialImage?.src || `/images/og/${post.slug}.png`}`)
  await meta(page, 'name="twitter:image"', `${origin}${post.socialImage?.src || `/images/og/${post.slug}.png`}`)
  expect(await page.locator('head meta[property="article:tag"]').evaluateAll((nodes) =>
    nodes.map((node) => node.getAttribute('content')))).toEqual(post.tags || [])
  // SCH-1: the article's schema is a graph holding the Person node and the Article that points at it,
  // and (SCH-2) the trail from home through the category's hub to the article.
  expect((await head(page)).schema).toEqual([
    expect.objectContaining({
      '@graph': [
        expect.objectContaining({ '@type': 'Person', '@id': `${origin}/#person` }),
        expect.objectContaining({ '@type': 'Article', headline: post.title, url: `${origin}/${post.slug}` }),
        expect.objectContaining({
          '@type': 'BreadcrumbList',
          itemListElement: [
            expect.objectContaining({ position: 1, item: `${origin}/` }),
            expect.objectContaining({ position: 2, item: expect.stringMatching(new RegExp(`^${origin}/topics/[a-z-]+$`)) }),
            expect.objectContaining({ position: 3, name: post.title, item: `${origin}/${post.slug}` }),
          ],
        }),
      ],
    }),
  ])
  await uniqueHead(page)
}

async function homeHead(page: Page) {
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Endpoint drift, reconciled.')
  await meta(page, 'name="robots"', 'index,follow')
  await meta(page, 'property="og:type"', 'website')
  await meta(page, 'property="og:image"', `${origin}/images/social-card.png`)
  await expect(page.locator('head link[rel="canonical"]')).toHaveAttribute('href', `${origin}/`)
  await expect(page.locator('head meta[property^="article:"]')).toHaveCount(0)
  const schema = JSON.stringify((await head(page)).schema)
  expect(schema).toContain('WebSite')
  expect(schema).toContain('WebPage')
  expect(schema).not.toContain('"@type":"Article"')
  await uniqueHead(page)
}

const navigation = (page: Page) => page.getByRole('navigation', { name: 'Primary navigation' })

async function blockExternalRequests(context: BrowserContext, baseURL: string) {
  const localOrigin = new URL(baseURL).origin
  await context.route((url) => url.origin !== localOrigin, (route) => route.abort())
}

test.beforeEach(async ({ page, context, baseURL }) => {
  await blockExternalRequests(context, baseURL!)
  await page.addInitScript(() => localStorage.setItem('newsletter-popup-subscribed', 'true'))
})

test('static HTML matches hydrated metadata on public and utility pages', async ({ browser, page, baseURL }) => {
  const crawler = await browser.newContext({ javaScriptEnabled: false, baseURL })
  await blockExternalRequests(crawler, baseURL!)
  const rawPage = await crawler.newPage()
  try {
    for (const path of ['/', '/about', '/projects', '/topics', '/topics/intune', `/${firstPost.slug}`, '/social-card', '/404.html']) {
      // Vite preview uses the SPA fallback for extensionless URLs, unlike production.
      const htmlPath = path === '/' || path.endsWith('.html') ? path : `${path}/index.html`
      await rawPage.goto(htmlPath, { waitUntil: 'domcontentloaded' })
      const expected = await head(rawPage)
      await page.route((url) => url.pathname === path, async (route) => {
        const response = await page.request.get(htmlPath)
        await route.fulfill({ response })
      }, { times: 1 })
      await page.goto(path, { waitUntil: 'domcontentloaded' })
      await expect(page.locator('#root')).not.toBeEmpty()
      await expect.poll(() => head(page)).toEqual(expected)
      await uniqueHead(page)
    }
  } finally {
    await crawler.close()
  }
})

test('real links and browser history replace metadata and clear article-specific values', async ({ page }) => {
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await homeHead(page)
  const home = await head(page)
  await navigation(page).getByRole('link', { name: 'About', exact: true }).click()
  await expect(page).toHaveTitle('About | Jorgeasaurus')
  await meta(page, 'name="description"', 'About Jorgeasaurus — engineering notes on PowerShell, endpoint management, Microsoft Graph, and automation.')
  await expect(page.locator('head link[rel="canonical"]')).toHaveAttribute('href', `${origin}/about`)
  const about = await head(page)
  await navigation(page).getByRole('link', { name: 'Projects', exact: true }).click()
  await expect(page).toHaveTitle('Projects | Jorgeasaurus')
  await meta(page, 'name="description"', 'Projects by Jorgeasaurus: endpoint engineering tools, Microsoft Graph apps, PowerShell modules, and automation projects.')
  await expect(page.locator('head link[rel="canonical"]')).toHaveAttribute('href', `${origin}/projects`)
  const projects = await head(page)
  await page.goBack({ waitUntil: 'domcontentloaded' })
  await expect.poll(() => head(page)).toEqual(about)
  await page.goForward({ waitUntil: 'domcontentloaded' })
  await expect.poll(() => head(page)).toEqual(projects)
  await navigation(page).getByRole('link', { name: 'Home', exact: true }).click()
  await page.getByRole('link', { name: firstPost.title, exact: true }).click()
  await postHead(page, firstPost)
  const related = await relatedLink(page)
  await related.link.click()
  await postHead(page, related.post)
  await page.goBack({ waitUntil: 'domcontentloaded' })
  await postHead(page, firstPost)
  await navigation(page).getByRole('link', { name: 'Home', exact: true }).click()
  await homeHead(page)
  await expect.poll(() => head(page)).toEqual(home)
})

test('a small tag hub and utility noindex state do not leak to public pages', async ({ page }) => {
  // A tag hub with fewer than three notes is noindex (SEO-3).
  const notes = (tag: string) => posts.filter((post) => post.tags?.includes(tag)).length
  const post = posts.find((candidate) => candidate.tags?.some((tag) => notes(tag) < 3))!
  const tag = post.tags!.find((name) => notes(name) < 3)!
  await page.goto(`/topics/${tag}`, { waitUntil: 'domcontentloaded' })
  await expect(page.locator('.post-filters__keyword')).toHaveText(`Keyword ${tag}`)
  await meta(page, 'name="robots"', 'noindex,follow')
  await page.getByRole('link', { name: post.title, exact: true }).click()
  await postHead(page, post)
  await page.goto('/social-card', { waitUntil: 'domcontentloaded' })
  await meta(page, 'name="robots"', 'noindex,nofollow')
  await expect(page.locator('head link[rel="canonical"]')).toHaveCount(0)
  await expect(page.locator('head script[type="application/ld+json"]')).toHaveCount(0)
  await page.goBack({ waitUntil: 'domcontentloaded' })
  await postHead(page, post)
})

test('missing posts and unmatched routes remove canonical and schema, then recover', async ({ page }) => {
  for (const path of ['/missing-seo-regression-post', '/missing/seo/route']) {
    await page.goto(path, { waitUntil: 'domcontentloaded' })
    await expect(page.getByRole('heading', { level: 1, name: 'Page not found' })).toBeVisible()
    await meta(page, 'name="robots"', 'noindex,nofollow')
    await expect(page.locator('head link[rel="canonical"]')).toHaveCount(0)
    await expect(page.locator('head script[type="application/ld+json"]')).toHaveCount(0)
    await expect(page.locator('head meta[property^="article:"]')).toHaveCount(0)
    await navigation(page).getByRole('link', { name: 'Home', exact: true }).click()
    await homeHead(page)
  }
})


test('a failed article download clears generated article metadata and recovers', async ({ page }) => {
  let blocked = false
  await page.route((url) => url.pathname === `/${firstPost.slug}`, async (route) => {
    const response = await page.request.get(`/${firstPost.slug}/index.html`)
    await route.fulfill({ response })
  }, { times: 1 })
  await page.route(`**/assets/${firstPost.slug}-*.js`, async (route) => {
    blocked = true
    await route.abort('failed')
  })
  await page.goto(`/${firstPost.slug}`, { waitUntil: 'domcontentloaded' })
  await expect(page.getByRole('heading', { level: 1, name: 'Page not found' })).toBeVisible()
  expect(blocked).toBe(true)
  await meta(page, 'name="robots"', 'noindex,nofollow')
  await expect(page.locator('head link[rel="canonical"]')).toHaveCount(0)
  await expect(page.locator('head script[type="application/ld+json"]')).toHaveCount(0)
  await expect(page.locator('head meta[property^="article:"]')).toHaveCount(0)
  await navigation(page).getByRole('link', { name: 'Home', exact: true }).click()
  await homeHead(page)
})


test('back navigation restores a loaded article after a related article fails', async ({ page }) => {
  await page.goto(`/${firstPost.slug}`, { waitUntil: 'domcontentloaded' })
  await postHead(page, firstPost)
  const related = await relatedLink(page)
  let blocked = false
  await page.route(`**/assets/${related.post.slug}-*.js`, async (route) => {
    blocked = true
    await route.abort('failed')
  })
  await related.link.click()
  await expect(page.getByRole('heading', { level: 1, name: 'Page not found' })).toBeVisible()
  expect(blocked).toBe(true)
  await meta(page, 'name="robots"', 'noindex,nofollow')
  await expect(page.locator('head link[rel="canonical"]')).toHaveCount(0)
  await expect(page.locator('head script[type="application/ld+json"]')).toHaveCount(0)
  await page.goBack({ waitUntil: 'domcontentloaded' })
  await postHead(page, firstPost)
})


test('JSON-LD survives HTML serialization without creating injected markup', async ({ page }) => {
  const text = '</script><script>window.injected = true</script><img id="injected"> < & " Unicode: café'
  const value = { '@context': 'https://schema.org', '@type': 'Article', headline: text, description: text, keywords: text }
  const serialized = serializeJsonLd(value)
  await page.setContent(`<script type="application/ld+json" id="ld-graph">${serialized}</script>`)
  await expect(page.locator('script')).toHaveCount(1)
  await expect(page.locator('#injected')).toHaveCount(0)
  expect(await page.evaluate(() => Reflect.has(window, 'injected'))).toBe(false)
  expect(await page.locator('#ld-graph').evaluate((node) => JSON.parse(node.textContent || '{}'))).toEqual(value)
})

test('unknown paths return 404, built pages return 200, and legacy post paths redirect 301', async ({ request }) => {
  const missing = await request.get('/this-page-does-not-exist')
  expect(missing.status()).toBe(404)
  expect(await missing.text()).toContain('Page not found')

  const about = await request.get('/about')
  expect(about.status()).toBe(200)

  const redirected = await request.get(`/post/${firstPost.slug}`, { maxRedirects: 0 })
  expect(redirected.status()).toBe(301)
  expect(redirected.headers()['location']).toBe(`/${firstPost.slug}`)
})
