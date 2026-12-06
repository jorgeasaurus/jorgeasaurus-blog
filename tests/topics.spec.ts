import { expect, test, type Page } from '@playwright/test'
import posts from '../src/content/posts'
import { buildTopics } from '../src/lib/topics.mjs'

// CRO-4: "Start here" and "Topics" in the primary navigation, and /topics,
// the page listing every topic hub.

const origin = 'https://www.jorgeasaur.us'
const topics = buildTopics(posts)
const postCount = (count: number) => `${count} ${count === 1 ? 'post' : 'posts'}`

test.beforeEach(async ({ page, context, baseURL }) => {
  const localOrigin = new URL(baseURL!).origin
  await context.route((url) => url.origin !== localOrigin || url.pathname.startsWith('/_vercel/'), (route) =>
    route.fulfill({ status: 200, contentType: 'text/javascript', body: '' }))
  await page.addInitScript(() => localStorage.setItem('newsletter-popup-subscribed', 'true'))
})

test('/topics lists every hub, each with its post count', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await page.goto('/topics')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Topics')
  await expect(page.locator('h1')).toHaveCount(1)
  await expect(page).toHaveTitle('Topics | Jorgeasaurus')
  await expect(page.locator('head link[rel="canonical"]')).toHaveAttribute('href', `${origin}/topics`)
  await expect(page.locator('head meta[name="robots"]')).toHaveAttribute('content', 'index,follow')
  await expect(page.locator('head meta[name="description"]')).toHaveAttribute('content', /\S/)
  const schema = JSON.parse(await page.locator('head script[type="application/ld+json"]').textContent() ?? '{}')
  expect(schema['@graph']).toEqual(expect.arrayContaining([
    expect.objectContaining({ '@type': 'CollectionPage', url: `${origin}/topics` }),
    expect.objectContaining({
      '@type': 'BreadcrumbList',
      itemListElement: [
        expect.objectContaining({ position: 1, name: 'Home', item: `${origin}/` }),
        expect.objectContaining({ position: 2, name: 'Topics', item: `${origin}/topics` }),
      ],
    }),
  ]))

  const nav = page.getByRole('navigation', { name: 'Primary navigation' })
  await expect(nav.getByRole('link', { name: 'Topics', exact: true })).toHaveAttribute('aria-current', 'page')
  await expect(nav.locator('[aria-current="page"]')).toHaveCount(1)

  const rows = async (heading: string) => page.getByRole('heading', { level: 2, name: heading, exact: true })
    .locator('xpath=..').getByRole('listitem').evaluateAll((items) => items.map((item) => [
      item.querySelector('a')?.getAttribute('href'),
      item.querySelector('a')?.textContent,
      item.querySelector('.archive-row__date')?.textContent,
    ]))
  const shelves = topics.filter((topic) => topic.kind === 'category')
  const keywords = topics.filter((topic) => topic.kind === 'tag' && topic.indexed)
  const smaller = topics.filter((topic) => topic.kind === 'tag' && !topic.indexed)
  expect(shelves.length).toBeGreaterThan(0)
  expect(keywords.length).toBeGreaterThan(0)
  expect(smaller.length).toBeGreaterThan(0)
  expect(await rows('Categories')).toEqual(shelves.map((topic) => [topic.path, topic.label, postCount(topic.posts.length)]))
  expect(await rows('Keywords')).toEqual(keywords.map((topic) => [topic.path, topic.label, postCount(topic.posts.length)]))
  const more = page.getByRole('heading', { level: 2, name: 'More keywords', exact: true }).locator('xpath=..')
  expect(await more.getByRole('link').evaluateAll((links) => links.map((link) => link.getAttribute('href'))))
    .toEqual(smaller.map((topic) => topic.path))

  const intune = topics.find((topic) => topic.slug === 'intune')!
  await page.getByRole('link', { name: intune.label, exact: true }).click()
  await expect(page).toHaveURL(/\/topics\/intune$/)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(intune.label)
  await expect(page.locator('head link[rel="canonical"]')).toHaveAttribute('href', `${origin}/topics/intune`)
  await page.goBack()
  await expect(page).toHaveURL(/\/topics$/)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Topics')
})

test('Start here opens the learning path, and Topics the list of hubs', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await page.goto('/')
  const nav = page.getByRole('navigation', { name: 'Primary navigation' })
  await nav.getByRole('link', { name: 'Start here', exact: true }).click()
  await expect(page).toHaveURL(/\/learn-intune-powershell-automation$/)
  await expect(page.locator('main h1')).toHaveCount(1)
  await expect(nav.getByRole('link', { name: 'Start here', exact: true })).toHaveAttribute('aria-current', 'page')
  await expect(nav.locator('[aria-current="page"]')).toHaveCount(1)
  await nav.getByRole('link', { name: 'Topics', exact: true }).click()
  await expect(page).toHaveURL(/\/topics$/)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Topics')
  expect(await page.evaluate(() => window.scrollY)).toBe(0)
  await expect(nav.getByRole('link', { name: 'Topics', exact: true })).toHaveAttribute('aria-current', 'page')
})

async function box(page: Page, selector: string) {
  return page.locator(selector).first().evaluate((element) => {
    const rect = element.getBoundingClientRect()
    return { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom }
  })
}

// The bar holds the wordmark, the five destinations and RSS whole at every
// width, in both schemes: inside the pill above 840px, behind the menu at
// and under it.
for (const colorScheme of ['dark', 'light'] as const) {
  test(`the primary navigation fits from 320 to 1280px (${colorScheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme })
    for (const width of [320, 390, 768, 901, 1080, 1280]) {
      await page.setViewportSize({ width, height: 800 })
      await page.goto('/topics')
      const nav = page.getByRole('navigation', { name: 'Primary navigation' })
      const pill = await box(page, '.topbar')
      const brand = nav.locator('.brand-name')
      await expect(brand, `wordmark at ${width}`).toBeVisible()
      await expect(brand).toHaveText('Jorgeasaurus')
      expect(await brand.evaluate((element) => element.scrollWidth <= element.clientWidth + 1), `wordmark whole at ${width}`).toBe(true)
      const name = await box(page, '.topbar .brand-name')
      expect(name.left, `wordmark at ${width}`).toBeGreaterThanOrEqual(pill.left - 1)
      expect(name.right, `wordmark at ${width}`).toBeLessThanOrEqual(pill.right + 1)
      expect(await nav.evaluate((element) => element.scrollWidth - element.clientWidth), `nav at ${width}`).toBeLessThanOrEqual(1)
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `page at ${width}`).toBeLessThanOrEqual(1)

      const toggle = nav.getByRole('button', { name: 'Menu' })
      if (width <= 840) {
        await expect(toggle, `menu at ${width}`).toBeVisible()
        const button = await box(page, '.topbar .nav-toggle')
        expect(button.right, `menu at ${width}`).toBeLessThanOrEqual(pill.right + 1)
        expect(button.left, `menu beside the wordmark at ${width}`).toBeGreaterThanOrEqual(name.right)
        await toggle.click()
      } else {
        await expect(toggle, `menu at ${width}`).toBeHidden()
      }
      const links = nav.locator('#primary-menu').getByRole('link')
      expect(await links.allTextContents(), `links at ${width}`).toEqual(['Home', 'Start here', 'Topics', 'Projects', 'About', 'RSS'])
      for (const link of await links.all()) {
        await expect(link).toBeVisible()
        const rect = await link.evaluate((element) => {
          const { left, right, top, bottom } = element.getBoundingClientRect()
          return { left, right, top, bottom }
        })
        const label = `${await link.textContent()} at ${width}`
        if (width > 840) {
          expect(rect.left, label).toBeGreaterThanOrEqual(pill.left - 1)
          expect(rect.right, label).toBeLessThanOrEqual(pill.right + 1)
          expect(rect.top, label).toBeGreaterThanOrEqual(pill.top - 1)
          expect(rect.bottom, label).toBeLessThanOrEqual(pill.bottom + 1)
          expect(rect.left, `${label} after the wordmark`).toBeGreaterThanOrEqual(name.right)
        } else {
          expect(rect.left, label).toBeGreaterThanOrEqual(-1)
          expect(rect.right, label).toBeLessThanOrEqual(width + 1)
        }
      }
    }
  })
}
