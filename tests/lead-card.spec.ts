import { expect, test, type Page } from '@playwright/test'
import posts from '../src/content/posts'
import { sortPostsByDate } from '../src/lib/posts'
import { searchPosts } from '../src/lib/postSearch.mjs'
import { contrastRatio, decodePng } from './contrast.mjs'

/*
  The listing's lead. From 960px wide, a post whose image fits the lead
  (scripts/lib/lead-images.mjs) shows it in a well beside the text, at the
  image's own shape; any other lead sets its title across the card in larger
  type. A phone or tablet never shows the image and never fetches it. On a
  topic's hub the lead stays under the topic's heading in size.
*/

const sorted = sortPostsByDate(posts)

// A search that makes the post the lead: its own title.
function leadSearch(slug: string) {
  const post = sorted.find((candidate) => candidate.slug === slug)
  if (!post) throw new Error(`No post ${slug}`)
  expect(searchPosts(sorted, post.title)[0]?.slug, `searching for ${post.title}`).toBe(slug)
  return `/?${new URLSearchParams({ q: post.title })}`
}

const lead = (page: Page) => page.locator('.post-card--featured')

async function openLead(page: Page, slug: string) {
  await page.goto(leadSearch(slug))
  await expect(lead(page).locator('.post-card-link')).toHaveAttribute('href', `/${slug}`)
}

const fontSize = (page: Page, selector: string) =>
  page.locator(selector).evaluate((element) => parseFloat(getComputedStyle(element).fontSize))

const diagram = 'ai-agents-changed-how-i-build-things'

test('from 960px a lead with a fitting image sets it beside the text, at its own shape', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await openLead(page, diagram)
  const image = lead(page).locator('img')
  await expect(image).toBeVisible()
  await expect(image).toHaveAttribute('alt', '')
  await expect(image).toHaveAttribute('src', '/images/posts/ai-agents-changed-how-i-build-things/ai-in-the-loop.webp')
  await expect.poll(() => image.evaluate((element: HTMLImageElement) => element.complete && element.naturalWidth)).toBe(1536)

  const boxes = await lead(page).evaluate((card) => {
    const box = (selector: string) => card.querySelector(selector)!.getBoundingClientRect()
    return { title: box('.post-card-title'), desc: box('.post-card-desc'), image: box('img'), well: box('.post-card__image') }
  })
  // Beside the text, not under it.
  expect(boxes.image.left).toBeGreaterThan(Math.max(boxes.title.right, boxes.desc.right))
  expect(boxes.image.top).toBeLessThan(boxes.desc.bottom)
  // The well is the image's own shape: nothing cropped, no bands of empty well.
  expect(boxes.image.width / boxes.image.height).toBeCloseTo(1536 / 1024, 2)
  expect(boxes.well.width).toBeCloseTo(boxes.image.width, 0)
  expect(boxes.well.height).toBeCloseTo(boxes.image.height, 0)

  await page.setViewportSize({ width: 959, height: 900 })
  await expect(image).toBeHidden()
})

test('a lead without an image sets its title across the card in larger type', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/')
  await expect(lead(page)).toBeVisible()
  await expect(lead(page).locator('img')).toHaveCount(0)
  // About 60px at this width, against 42px for the archive's largest type.
  expect(await fontSize(page, '.post-card--featured .post-card-title')).toBeGreaterThanOrEqual(54)
  expect(await fontSize(page, '.post-card--featured .post-card-desc')).toBeGreaterThanOrEqual(21)
})

test('the lead leaves out images that do not fit it, and sets a cutout logo on a light plate', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  // A portrait strip, and a title card that shows the post's earlier title.
  for (const slug of [
    'back-up-or-restore-jamf-pro-objects-with-powershell',
    'supercharge-microsoft-graph-api-data-retrieval-with-powershell-batch-requests',
  ]) {
    await openLead(page, slug)
    await expect(lead(page).locator('img'), slug).toHaveCount(0)
    expect(await fontSize(page, '.post-card--featured .post-card-title'), slug).toBeGreaterThanOrEqual(54)
  }

  // The Intune Hydration Kit logo is dark ink on a transparent ground: its
  // wordmark keeps a readable contrast in both schemes and in forced colours.
  for (const [colorScheme, forcedColors] of [['dark', 'none'], ['light', 'none'], ['dark', 'active']] as const) {
    await page.emulateMedia({ colorScheme, forcedColors })
    await openLead(page, 'bootstrap-your-intune-tenant-in-a-single-command')
    const image = lead(page).locator('img')
    await expect(image).toBeVisible()
    await image.evaluate((element: HTMLImageElement) => element.decode())
    await page.evaluate(() => Promise.allSettled(document.getAnimations().map((animation) => animation.finished)))
    // The image's own box: its corner is the transparent ground, so it shows
    // what is behind the logo; its darkest pixel is the logo's darkest ink.
    const shot = decodePng(await image.screenshot())
    const pixel = (x: number, y: number) => {
      const index = (y * shot.width + x) * 4
      return [...shot.pixels.slice(index, index + 3)]
    }
    const ground = pixel(4, 4)
    let ink = ground
    for (let y = 0; y < shot.height; y += 1) {
      for (let x = 0; x < shot.width; x += 1) {
        const color = pixel(x, y)
        if (color[0] + color[1] + color[2] < ink[0] + ink[1] + ink[2]) ink = color
      }
    }
    expect(contrastRatio(ink, ground), `${colorScheme}, forced colours ${forcedColors}: ink rgb(${ink}) on rgb(${ground})`).toBeGreaterThanOrEqual(4.5)
  }
})

test('phones and tablets do not download the lead image; wide screens do', async ({ browser, baseURL }) => {
  // A search draws the lead after the page loads; a hub's built page already
  // holds its lead's image.
  const cases = [
    { path: leadSearch(diagram), image: '/ai-in-the-loop.' },
    { path: '/topics/dotnet', image: '/dotnetPS.' },
  ]
  for (const { path, image } of cases) {
    for (const width of [390, 959, 1440]) {
      const context = await browser.newContext({ baseURL, viewport: { width, height: 900 }, colorScheme: 'dark' })
      const page = await context.newPage()
      const requested: string[] = []
      page.on('request', (request) => requested.push(request.url()))
      await page.goto(path)
      await expect(lead(page)).toBeVisible()
      await page.waitForLoadState('networkidle')
      const fetched = requested.some((url) => url.includes(image))
      expect(fetched, `${path}: lead image requested at ${width}px`).toBe(width >= 960)
      await context.close()
    }
  }
})

test('on a hub the lead does not outrank the topic heading, and spreads across the card', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  for (const hub of ['/topics/intune', '/topics/dotnet']) {
    await page.goto(hub)
    const heading = await fontSize(page, '.topic-intro h1')
    expect(await fontSize(page, '.post-card--featured .post-card-title'), hub).toBeLessThanOrEqual(heading)
  }

  // A lead without an image: its title on the left, its summary on the right.
  await page.goto('/topics/intune')
  await expect(lead(page).locator('img')).toHaveCount(0)
  const halves = await lead(page).evaluate((card) => {
    const box = (selector: string) => card.querySelector(selector)!.getBoundingClientRect()
    const cardBox = card.getBoundingClientRect()
    return { middle: cardBox.left + cardBox.width / 2, title: box('.post-card-title'), desc: box('.post-card-desc') }
  })
  expect(halves.title.right).toBeLessThanOrEqual(halves.middle)
  expect(halves.desc.left).toBeGreaterThanOrEqual(halves.middle)
  expect(Math.abs(halves.desc.top - halves.title.top)).toBeLessThan(24)

  // A phone keeps one column: the summary under the title.
  await page.setViewportSize({ width: 390, height: 844 })
  const stacked = await lead(page).evaluate((card) => {
    const box = (selector: string) => card.querySelector(selector)!.getBoundingClientRect()
    return box('.post-card-desc').top >= box('.post-card-title').bottom
  })
  expect(stacked).toBe(true)
})
