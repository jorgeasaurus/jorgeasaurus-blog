import { expect, test, type Page } from '@playwright/test'
import posts from '../src/content/posts'
import { youtubeChannel, youtubeLinkFrom } from '../src/lib/youtube.mjs'

/*
  Audit baseline 2026-12-05, phase 5: CON-2 (a deleted post), A11Y-3
  (skip link and landmarks), CRO-3 (what the newsletter promises, and a
  signup near the top of a long post) and CRO-2 (each post's YouTube links). The checks on the sources and on the built HTML
  of every page are in scripts/audit-phase-5.test.mjs, which runs in the
  build this suite starts from.
*/

const origin = 'https://www.jorgeasaur.us'

test.beforeEach(async ({ context, page, baseURL }) => {
  const localOrigin = new URL(baseURL!).origin
  await context.route((url) => url.origin !== localOrigin, (route) => route.abort())
  await page.addInitScript(() => localStorage.setItem('newsletter-popup-subscribed', 'true'))
})

test('CON-2: /hello-world is deleted: the not-found page, and in neither the sitemap nor the feed', async ({ page, request }) => {
  expect(posts.some((post) => post.slug === 'hello-world')).toBe(false)
  await page.goto('/hello-world')
  await expect(page.getByRole('heading', { level: 1, name: 'Post Not Found' })).toBeVisible()
  await expect(page.locator('head meta[name="robots"]')).toHaveAttribute('content', 'noindex,nofollow')
  await expect(page.locator('head link[rel="canonical"]')).toHaveCount(0)
  for (const file of ['/sitemap.xml', '/rss.xml']) {
    const body = await (await request.get(file)).text()
    expect(body, file).not.toContain('/hello-world')
    expect(body, file).toContain(`${origin}/powershell-try-catch-misses-errors`)
  }
})

const landmarkPages = ['/', '/powershell-try-catch-misses-errors', '/about', '/projects', '/topics', '/topics/intune', '/missing/route']

// Once React owns the page: before that, the skip link is a plain link to #main.
async function hydrated(page: Page) {
  await expect.poll(() => page.evaluate(() =>
    Object.keys(document.querySelector('main#main') ?? {}).some((key) => key.startsWith('__reactFiber$')),
  )).toBe(true)
}

for (const colorScheme of ['dark', 'light'] as const) {
  for (const width of [320, 390, 1280]) {
    test(`A11Y-3: the skip link is the first stop, shows on focus and moves focus to main (${colorScheme}, ${width}px)`, async ({ page }) => {
      await page.emulateMedia({ colorScheme })
      await page.setViewportSize({ width, height: 800 })
      for (const path of landmarkPages) {
        await page.goto(path)
        await expect(page.locator('.loading-inline')).toHaveCount(0)
        await hydrated(page)
        const skip = page.getByRole('link', { name: 'Skip to content' })
        expect((await skip.boundingBox())!.width, `${path}: hidden until focused`).toBeLessThanOrEqual(1)
        await page.keyboard.press('Tab')
        await expect(skip, path).toBeFocused()
        await expect(skip, path).toBeInViewport({ ratio: 1 })
        const box = await skip.boundingBox()
        expect(box!.height, path).toBeGreaterThanOrEqual(40)
        await page.keyboard.press('Enter')
        await expect(page.locator('main#main'), path).toBeFocused()
        expect(new URL(page.url()).hash, path).toBe('')
        // The content shows that focus is on it: a line along its top edge,
        // in view, below the fixed top bar rather than above or behind it.
        const line = await page.evaluate(() => {
          const main = document.querySelector('main#main')!
          const style = getComputedStyle(main, '::before')
          return { content: style.content, height: style.height, top: main.getBoundingClientRect().top + parseFloat(style.top) }
        })
        const nav = (await page.getByRole('banner').getByRole('navigation', { name: 'Primary navigation' }).boundingBox())!
        expect(line.content, `${path}: focus line`).toBe('""')
        expect(line.height, `${path}: focus line`).toBe('2px')
        expect(line.top, `${path}: focus line below the top bar`).toBeGreaterThanOrEqual(nav.y + nav.height)
        expect(line.top + 2, `${path}: focus line in view`).toBeLessThanOrEqual(page.viewportSize()!.height)
        await page.keyboard.press('Tab')
        expect(await page.evaluate(() => Boolean(document.activeElement?.closest('main#main'))), `${path}: next stop`).toBe(true)
        expect(await page.evaluate(() => getComputedStyle(document.querySelector('main#main')!, '::before').content), `${path}: line gone`).toBe('none')
      }
    })
  }
}

test('A11Y-3: one banner, one main and one contentinfo, top level, and every navigation named apart', async ({ page }) => {
  for (const path of landmarkPages) {
    await page.goto(path)
    await expect(page.locator('.loading-inline')).toHaveCount(0)
    await expect(page.getByRole('banner'), path).toHaveCount(1)
    await expect(page.getByRole('main'), path).toHaveCount(1)
    await expect(page.getByRole('contentinfo'), path).toHaveCount(1)
    await expect(page.getByRole('banner').getByRole('navigation', { name: 'Primary navigation' }), path).toHaveCount(1)
    await expect(page.getByRole('contentinfo').getByRole('link', { name: 'Colchuck Lake' }), path).toHaveCount(1)
    expect(await page.evaluate(() => ['header.site-header', 'footer.site-footer']
      .map((selector) => document.querySelector(selector)?.closest('main, article, aside, nav, section') ?? null)), path).toEqual([null, null])
    const names = await page.getByRole('navigation').evaluateAll((navs) => navs.map((nav) => nav.getAttribute('aria-label')))
    expect(names.every(Boolean), `${path}: ${names.join(', ')}`).toBe(true)
    expect(new Set(names).size, `${path}: ${names.join(', ')}`).toBe(names.length)
  }
})

const expectations = 'No spam. Just new posts when they ship.'
const longPost = '/powershell-try-catch-misses-errors'
const shortPost = '/find-registry-uninstall-keys-with-powershell'

test('CRO-3: the line under "Get new field notes" says what a subscriber gets', async ({ page }) => {
  for (const [path, selector] of [['/', '.newsletter-signup--panel'], [shortPost, '.newsletter-signup--inline'], [longPost, '.newsletter-signup--inline']]) {
    await page.goto(path)
    await hydrated(page)
    const signup = page.locator(selector)
    const heading = signup.getByRole('heading', { name: 'Get new field notes' })
    const note = signup.getByText(expectations, { exact: true })
    await note.scrollIntoViewIfNeeded()
    await expect(note, path).toBeVisible()
    const [headingBox, noteBox] = [await heading.boundingBox(), await note.boundingBox()]
    expect(noteBox!.y, `${path}: under the heading`).toBeGreaterThanOrEqual(headingBox!.y + headingBox!.height)
    expect(noteBox!.y - (headingBox!.y + headingBox!.height), `${path}: right under it`).toBeLessThan(24)
    await expect(signup.getByRole('textbox', { name: 'Email address', exact: true }), path).toHaveAccessibleDescription(expectations)
  }
})

for (const colorScheme of ['dark', 'light'] as const) {
  for (const width of [320, 1280]) {
    test(`CRO-3: a long post opens with a compact signup that subscribes through /api/subscribe (${colorScheme}, ${width}px)`, async ({ page }) => {
      await page.emulateMedia({ colorScheme })
      await page.setViewportSize({ width, height: 800 })
      const requests: unknown[] = []
      await page.route('**/api/subscribe', async (route) => {
        requests.push(route.request().postDataJSON())
        await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ message: "You're on the list." }) })
      })

      await page.goto(shortPost)
      await hydrated(page)
      await expect(page.locator('.newsletter-signup')).toHaveCount(1)

      await page.goto(longPost)
      await hydrated(page)
      await expect(page.locator('.newsletter-signup')).toHaveCount(2)
      const compact = page.locator('.newsletter-signup--compact')
      await expect(compact).toBeVisible()
      await expect(compact.getByText('Get new field notes.', { exact: true })).toBeVisible()
      await expect(compact.getByText(/No spam/)).toHaveText(`Get new field notes. ${expectations}`)
      // Before the body, after the title, and in reach: inside the first two
      // screens on a phone, the first on a desktop.
      const [title, box, body] = await Promise.all([
        page.getByRole('heading', { level: 1 }).boundingBox(),
        compact.boundingBox(),
        page.locator('.post-content').boundingBox(),
      ])
      expect(box!.y).toBeGreaterThan(title!.y + title!.height)
      expect(box!.y + box!.height).toBeLessThanOrEqual(body!.y)
      expect(box!.y + box!.height).toBeLessThan(width < 600 ? 1600 : 800)
      expect(box!.x).toBeGreaterThanOrEqual(0)
      expect(box!.x + box!.width).toBeLessThanOrEqual(width)
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)

      const email = compact.getByRole('textbox', { name: 'Email address', exact: true })
      await expect(email).toHaveAccessibleDescription(`Get new field notes. ${expectations}`)
      await email.fill('reader@example.com')
      await compact.getByRole('button', { name: 'Notify me', exact: true }).click()
      await expect(compact.getByRole('status')).toHaveText("You're on the list.")
      expect(requests).toEqual([{ email: 'reader@example.com', website: '' }])
      // The signup at the end of the post is its own form.
      await expect(page.locator('.newsletter-signup--inline').getByRole('status')).toHaveText('')
    })
  }
}

const videoPost = posts.find((post) => post.slug === 'intune-assignments-dos-and-donts')!

for (const colorScheme of ['dark', 'light'] as const) {
  for (const width of [320, 1280]) {
    test(`CRO-2: a post offers its walkthrough at the top, and its walkthrough and the channel at the end (${colorScheme}, ${width}px)`, async ({ page }) => {
      await page.emulateMedia({ colorScheme })
      await page.setViewportSize({ width, height: 800 })
      const tagged = (href: string, slug = videoPost.slug) => youtubeLinkFrom(slug, href)
      await page.goto(`/${videoPost.slug}`)
      await hydrated(page)

      const watch = page.locator('.post__header').getByRole('link', { name: 'Watch the walkthrough on YouTube' })
      await expect(watch).toHaveText('Watch')
      await expect(watch).toHaveAttribute('href', tagged(videoPost.video!))
      await expect(watch).toHaveAttribute('target', '_blank')
      await watch.scrollIntoViewIfNeeded()
      await expect(watch).toBeInViewport({ ratio: 1 })
      // Near the top: before the article's body.
      expect((await watch.boundingBox())!.y).toBeLessThan((await page.locator('.post-content').boundingBox())!.y)

      const end = page.locator('.youtube-links')
      const links = end.getByRole('link')
      await expect(links).toHaveText(['Watch the walkthrough', 'Subscribe on YouTube @jorgeasaurus'])
      expect(await links.evaluateAll((nodes) => nodes.map((node) => node.getAttribute('href'))))
        .toEqual([tagged(videoPost.video!), tagged(youtubeChannel)])
      await end.scrollIntoViewIfNeeded()
      for (const link of await links.all()) {
        await expect(link).toBeInViewport({ ratio: 1 })
        expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(40)
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
      // The walkthrough the post's own text links, and the footer's channel
      // link, carry the same tags.
      await expect(page.locator('.post-content').getByRole('link', { name: /Intune assignments: Do's and don'ts/ })).toHaveAttribute('href', tagged(videoPost.video!))
      await expect(page.getByRole('contentinfo').getByRole('link', { name: 'YouTube' })).toHaveAttribute('href', tagged(youtubeChannel))
    })
  }
}

test('CRO-2: a post without a video ends with the channel alone; links stay tagged after an in-app visit; other pages keep the plain channel link', async ({ page }) => {
  const plain = posts.find((post) => post.slug === 'find-registry-uninstall-keys-with-powershell')!
  await page.goto(`/${plain.slug}`)
  await hydrated(page)
  await expect(page.locator('.post__header').getByRole('link', { name: /Watch/ })).toHaveCount(0)
  await expect(page.locator('.youtube-links').getByRole('link')).toHaveText(['Subscribe on YouTube @jorgeasaurus'])
  await expect(page.locator('.youtube-links').getByRole('link')).toHaveAttribute('href', youtubeLinkFrom(plain.slug, youtubeChannel))

  // Reached from a link, the post is drawn by the browser, not the build.
  await page.goto('/')
  await hydrated(page)
  await page.locator(`a[href="/${videoPost.slug}"]`).first().click()
  await expect(page).toHaveURL(new RegExp(`/${videoPost.slug}$`))
  await expect(page.locator('.post-content').getByRole('link', { name: /Intune assignments: Do's and don'ts/ }))
    .toHaveAttribute('href', youtubeLinkFrom(videoPost.slug, videoPost.video!))
  await expect(page.locator('.post__header').getByRole('link', { name: 'Watch the walkthrough on YouTube' }))
    .toHaveAttribute('href', youtubeLinkFrom(videoPost.slug, videoPost.video!))

  for (const path of ['/', '/about', '/topics/intune']) {
    await page.goto(path)
    await expect(page.getByRole('contentinfo').getByRole('link', { name: 'YouTube' }), path).toHaveAttribute('href', youtubeChannel)
  }
})
