import { readFileSync, statSync } from 'node:fs'
import { expect, test, type Page, type Route } from '@playwright/test'
import { graphics, waitForField, watchGraphics } from './field.mjs'

/*
  Audit baseline 2026-12-05, phase 2: SPD-2 (backdrop; its viewport matrix is
  in review-fixes.spec.ts), SPD-3 (post images), SPD-4 (self-hosted fonts,
  route chunks, deferred Google Analytics), SPD-1 and the security headers
  (vercel.json; the responses themselves can only be checked on Vercel).
*/

const gtag = 'https://www.googletagmanager.com/gtag/js?id=G-C1DN56HMMV'
const gtm = 'https://www.googletagmanager.com/gtm.js?id=GTM-MMLB6G5S'
const slugs = [...readFileSync(new URL('../src/content/posts.ts', import.meta.url), 'utf8').matchAll(/slug: '([^']+)'/g)].map((match) => match[1])

test.beforeEach(async ({ context, baseURL }) => {
  const localOrigin = new URL(baseURL!).origin
  await context.route((url) => url.origin !== localOrigin, (route) => route.abort())
})

function recordRequests(page: Page) {
  const requested: string[] = []
  page.on('request', (request) => requested.push(request.url()))
  return requested
}

test('SPD-3: every post image is served as WebP under 300 KB, sized, and lazy after the first', async ({ page, baseURL }) => {
  test.setTimeout(120_000)
  const requested = recordRequests(page)
  const seen = new Set<string>()
  for (const slug of slugs) {
    await page.goto(`/${slug}`)
    await expect(page.locator('.post-content')).toBeVisible()
    // The author's photo in the byline and the author card (CON-1) is not a post
    // image; tests/audit-phase-3.spec.ts checks it is sized and small.
    const images = await page.locator('article img:not(.post-byline__photo, .author-card__photo)').evaluateAll((nodes) => nodes.map((node) => {
      const image = node as HTMLImageElement
      return {
        src: image.getAttribute('src')!,
        sized: image.hasAttribute('width') && image.hasAttribute('height'),
        loading: image.loading,
        hero: Boolean(image.closest('.post-hero-figure')),
      }
    }))
    for (const image of images) {
      expect(image.src, `${slug}: ${image.src}`).toMatch(/^\/images\/posts\/.+\.webp$/)
      expect(image.sized, `${slug}: ${image.src} has width and height`).toBe(true)
      // The single illustration above an article is its largest paint: never lazy.
      if (image.hero) expect(image.loading, `${slug}: ${image.src}`).toBe('eager')
      seen.add(image.src)
    }
    // Only an article's first image may load eagerly; the rest wait for the reader.
    expect(images.slice(1).filter((image) => image.loading !== 'lazy').map((image) => image.src), slug).toEqual([])
    const posters = await page.locator('article video[poster]').evaluateAll((nodes) => nodes.map((node) => node.getAttribute('poster')!))
    for (const poster of posters) {
      expect(poster).toMatch(/\.webp$/)
      seen.add(poster)
    }
  }
  expect(seen.size).toBeGreaterThan(40)
  for (const src of seen) {
    const bytes = statSync(new URL(`../public${decodeURIComponent(src)}`, import.meta.url)).size
    expect(bytes, src).toBeLessThanOrEqual(300_000)
  }
  // Nothing fetched the PNG, JPEG or GIF an image was authored as.
  const origin = new URL(baseURL!).origin
  const authored = requested.filter((url) => url.startsWith(`${origin}/images/posts/`) && /\.(png|jpe?g|gif)$/i.test(new URL(url).pathname))
  expect(authored).toEqual([])
})

test('SPD-3: the article shows the WebP copy; the lightbox opens the full-resolution file on demand', async ({ page }) => {
  const requested = recordRequests(page)
  await page.goto('/bitlocker-startup-pin-after-autopilot')
  const trigger = page.locator('.post-content .image-expand-trigger').first()
  await trigger.scrollIntoViewIfNeeded()
  await expect(trigger.locator('img')).toHaveAttribute('src', /\/enrollment\.webp$/)
  await expect.poll(() => trigger.locator('img').evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0)).toBe(true)
  expect(requested.filter((url) => url.endsWith('.png'))).toEqual([])
  await trigger.click()
  const expanded = page.locator('.image-lightbox__image')
  await expect(expanded).toBeVisible()
  await expect(expanded).toHaveAttribute('src', /\/enrollment\.png$/)
  await expect.poll(() => expanded.evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0)).toBe(true)
})

test('SPD-4: both font families load from this origin, and only the preloaded text face is fetched early', async ({ page, baseURL, request }) => {
  const requested = recordRequests(page)
  await page.goto('/powershell-try-catch-misses-errors')
  await expect(page.locator('.post-content')).toBeVisible()
  const loaded = await page.evaluate(async () => {
    const faces = await Promise.all([
      document.fonts.load('500 16px "Instrument Sans"'),
      document.fonts.load('700 16px "Instrument Sans"'),
      document.fonts.load('400 16px "IBM Plex Mono"'),
      document.fonts.load('600 16px "IBM Plex Mono"'),
    ])
    await document.fonts.ready
    return {
      faces: faces.map((family) => family.filter((face) => face.status === 'loaded').length),
      body: getComputedStyle(document.body).fontFamily,
    }
  })
  expect(loaded.faces).toEqual([1, 1, 1, 1])
  expect(loaded.body).toContain('Instrument Sans')

  expect(requested.filter((url) => /fonts\.(googleapis|gstatic)\.com/.test(url))).toEqual([])
  const fonts = requested.filter((url) => url.endsWith('.woff2'))
  expect(fonts.length).toBeGreaterThan(0)
  for (const url of fonts) expect(url.startsWith(`${new URL(baseURL!).origin}/assets/`)).toBe(true)

  const html = await (await request.get('/')).text()
  expect(html).not.toContain('fonts.googleapis.com')
  expect(html).not.toContain('fonts.gstatic.com')
  const preloads = [...html.matchAll(/<link rel="preload" href="([^"]+)" as="font" type="font\/woff2" crossorigin/g)].map((match) => match[1])
  expect(preloads).toHaveLength(1)
  expect(preloads[0]).toMatch(/^\/assets\/instrument-sans-latin-wght-[\w-]+\.woff2$/)
  // The preloaded file is the one the page uses, fetched once.
  expect(fonts.filter((url) => new URL(url).pathname === preloads[0])).toHaveLength(1)
})

test('SPD-4: Google Analytics is requested once, after the page has loaded, with the data layer already in place', async ({ page }) => {
  await page.addInitScript(() => {
    const record = window as unknown as { gtagAppendedAt?: string; queuedBeforeGtag?: number }
    new MutationObserver((mutations) => {
      for (const mutation of mutations) {
        for (const node of mutation.addedNodes) {
          if (node instanceof HTMLScriptElement && node.src.includes('googletagmanager.com')) {
            record.gtagAppendedAt = document.readyState
            record.queuedBeforeGtag = (window as unknown as { dataLayer: unknown[] }).dataLayer.length
          }
        }
      }
    }).observe(document, { childList: true, subtree: true })
  })
  const requested = recordRequests(page)
  await page.goto('/')
  await expect(page.locator('.post-card')).toBeVisible()
  await expect.poll(() => requested.filter((url) => url === gtag).length, { timeout: 10_000 }).toBe(1)
  const record = await page.evaluate(() => {
    const state = window as unknown as { gtagAppendedAt?: string; queuedBeforeGtag?: number }
    return { appendedAt: state.gtagAppendedAt, queued: state.queuedBeforeGtag }
  })
  expect(record.appendedAt).toBe('complete')
  expect(record.queued).toBeGreaterThanOrEqual(1)
  await page.waitForTimeout(500)
  expect(requested.filter((url) => url.includes('googletagmanager.com'))).toEqual([gtag])
  expect(requested.filter((url) => url.includes('gtm.js') || url.includes('GTM-MMLB6G5S'))).toEqual([])
  expect(requested).not.toContain(gtm)
})

test('SPD-4: a client-side navigation queues a GA4 page_view after the route title is written', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('.post-card')).toBeVisible()
  await expect.poll(() => page.evaluate(() => {
    const layer = (window as unknown as { dataLayer?: ArrayLike<unknown>[] }).dataLayer ?? []
    return [...layer].some((entry) => entry[0] === 'config' && entry[1] === 'G-C1DN56HMMV')
  }), { timeout: 10_000 }).toBe(true)
  await page.locator('a[href="/about"]').first().click()
  await expect(page).toHaveURL(/\/about$/)
  await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible()
  await expect.poll(() => page.evaluate(() => {
    const layer = (window as unknown as { dataLayer: ArrayLike<unknown>[] }).dataLayer
    return [...layer].some((entry) => {
      const payload = entry[2] as { page_path?: string } | undefined
      return entry[0] === 'event' && entry[1] === 'page_view' && String(payload?.page_path ?? '').startsWith('/about')
    })
  }), { timeout: 5_000 }).toBe(true)
})

test('SPD-4: the landing page_view keeps the address captured at boot', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('.post-card')).toBeVisible()
  await expect.poll(() => page.evaluate(() => {
    const layer = (window as unknown as { dataLayer?: ArrayLike<unknown>[] }).dataLayer ?? []
    return [...layer].some((entry) => {
      const payload = entry[2] as { page_path?: string; send_page_view?: boolean } | undefined
      return entry[0] === 'config' && entry[1] === 'G-C1DN56HMMV' && payload?.send_page_view === false
    })
  }), { timeout: 10_000 }).toBe(true)
  const order = await page.evaluate(() => {
    const layer = (window as unknown as { dataLayer: ArrayLike<unknown>[] }).dataLayer
    return [...layer].map((entry) => entry[0] === 'event' ? `event:${entry[1]}` : String(entry[0]))
  })
  expect(order.indexOf('js')).toBeGreaterThan(-1)
  expect(order.indexOf('config')).toBeGreaterThan(order.indexOf('js'))
  expect(order.indexOf('event:page_view')).toBeGreaterThan(order.indexOf('config'))
  await page.locator('a[href="/about"]').first().click()
  await expect(page).toHaveURL(/\/about$/)
  await expect.poll(() => page.evaluate(() => {
    const layer = (window as unknown as { dataLayer: ArrayLike<unknown>[] }).dataLayer
    return [...layer].filter((entry) => entry[0] === 'event' && entry[1] === 'page_view').map((entry) => (entry[2] as { page_path?: string }).page_path)
  }), { timeout: 5_000 }).toEqual(['/', '/about'])
})

test('SPD-4: trailing-slash cleanup does not queue a second landing page_view', async ({ page }) => {
  await page.goto('/about/')
  await expect(page).toHaveURL(/\/about$/)
  await expect(page.locator('.about-portrait')).toBeVisible()
  await expect.poll(() => page.evaluate(() => {
    const layer = (window as unknown as { dataLayer?: ArrayLike<unknown>[] }).dataLayer ?? []
    return [...layer].some((entry) => entry[0] === 'event' && entry[1] === 'page_view')
  }), { timeout: 10_000 }).toBe(true)
  const views = await page.evaluate(() => {
    const layer = (window as unknown as { dataLayer: ArrayLike<unknown>[] }).dataLayer
    return [...layer].filter((entry) => entry[0] === 'event' && entry[1] === 'page_view').map((entry) => (entry[2] as { page_path?: string }).page_path)
  })
  expect(views).toEqual(['/about'])
})

test('SPD-4: a search update then a result click records both views with the destination title', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('.post-card')).toBeVisible()
  await expect.poll(() => page.evaluate(() => {
    const layer = (window as unknown as { dataLayer?: ArrayLike<unknown>[] }).dataLayer ?? []
    return [...layer].some((entry) => entry[0] === 'config' && entry[1] === 'G-C1DN56HMMV')
  }), { timeout: 10_000 }).toBe(true)
  const homeTitle = await page.title()
  await page.getByRole('searchbox', { name: 'Search posts' }).fill('try catch')
  await expect(page).toHaveURL(/\/\?q=try\+catch$/)
  await page.locator('a[href="/powershell-try-catch-misses-errors"]').first().click()
  await expect(page.locator('.post-content')).toBeVisible()
  const postTitle = await page.title()
  expect(postTitle).not.toBe(homeTitle)
  await expect.poll(() => page.evaluate(() => {
    const layer = (window as unknown as { dataLayer: ArrayLike<unknown>[] }).dataLayer
    return [...layer].filter((entry) => entry[0] === 'event' && entry[1] === 'page_view').map((entry) => {
      const payload = entry[2] as { page_path?: string; page_title?: string }
      return { path: payload.page_path, title: payload.page_title }
    })
  }), { timeout: 5_000 }).toEqual([
    { path: '/', title: homeTitle },
    { path: '/?q=try+catch', title: homeTitle },
    { path: '/powershell-try-catch-misses-errors', title: postTitle },
  ])
})

test('SPD-4: clearing a listing search records the cleared address', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('.post-card')).toBeVisible()
  await expect.poll(() => page.evaluate(() => {
    const layer = (window as unknown as { dataLayer?: ArrayLike<unknown>[] }).dataLayer ?? []
    return [...layer].some((entry) => entry[0] === 'config' && entry[1] === 'G-C1DN56HMMV')
  }), { timeout: 10_000 }).toBe(true)
  await page.getByRole('searchbox', { name: 'Search posts' }).fill('try catch')
  await expect(page).toHaveURL(/\/\?q=try\+catch$/)
  await page.getByRole('searchbox', { name: 'Search posts' }).press('Escape')
  await expect(page).toHaveURL(/\/$/)
  await expect.poll(() => page.evaluate(() => {
    const layer = (window as unknown as { dataLayer: ArrayLike<unknown>[] }).dataLayer
    return [...layer].filter((entry) => entry[0] === 'event' && entry[1] === 'page_view').map((entry) => (entry[2] as { page_path?: string }).page_path)
  }), { timeout: 5_000 }).toEqual(['/', '/?q=try+catch', '/'])
})

test('SPD-4: returning from a listing search to the same listing records the new address', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('.post-card')).toBeVisible()
  await expect.poll(() => page.evaluate(() => {
    const layer = (window as unknown as { dataLayer?: ArrayLike<unknown>[] }).dataLayer ?? []
    return [...layer].some((entry) => entry[0] === 'config' && entry[1] === 'G-C1DN56HMMV')
  }), { timeout: 10_000 }).toBe(true)
  await page.getByRole('searchbox', { name: 'Search posts' }).fill('try catch')
  await expect(page).toHaveURL(/\/\?q=try\+catch$/)
  await page.locator('a.brand-link').click()
  await expect(page).toHaveURL(/\/$/)
  await expect.poll(() => page.evaluate(() => {
    const layer = (window as unknown as { dataLayer: ArrayLike<unknown>[] }).dataLayer
    return [...layer].filter((entry) => entry[0] === 'event' && entry[1] === 'page_view').map((entry) => (entry[2] as { page_path?: string }).page_path)
  }), { timeout: 5_000 }).toEqual(['/', '/?q=try+catch', '/'])
  await page.goBack()
  await expect(page).toHaveURL(/\/\?q=try\+catch$/)
  await page.goForward()
  await expect(page).toHaveURL(/\/$/)
  await expect.poll(() => page.evaluate(() => {
    const layer = (window as unknown as { dataLayer: ArrayLike<unknown>[] }).dataLayer
    return [...layer].filter((entry) => entry[0] === 'event' && entry[1] === 'page_view').map((entry) => (entry[2] as { page_path?: string }).page_path)
  }), { timeout: 5_000 }).toEqual(['/', '/?q=try+catch', '/', '/?q=try+catch', '/'])
})

test('SPD-4: Back before a lazy route commits does not record the abandoned path', async ({ page }) => {
  await page.route(/\/assets\/Post-[\w-]+\.js$/, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 800))
    await route.continue()
  })
  await page.goto('/')
  await expect(page.locator('.post-card')).toBeVisible()
  await expect.poll(() => page.evaluate(() => {
    const layer = (window as unknown as { dataLayer?: ArrayLike<unknown>[] }).dataLayer ?? []
    return [...layer].some((entry) => entry[0] === 'config' && entry[1] === 'G-C1DN56HMMV')
  }), { timeout: 10_000 }).toBe(true)
  await page.locator('a[href="/powershell-try-catch-misses-errors"]').first().click()
  await expect(page).toHaveURL(/\/powershell-try-catch-misses-errors$/)
  await page.goBack()
  await expect(page).toHaveURL(/\/$/)
  await expect(page.locator('.post-card')).toBeVisible()
  await page.waitForTimeout(2200)
  const views = await page.evaluate(() => {
    const layer = (window as unknown as { dataLayer: ArrayLike<unknown>[] }).dataLayer
    return [...layer].filter((entry) => entry[0] === 'event' && entry[1] === 'page_view').map((entry) => (entry[2] as { page_path?: string }).page_path)
  })
  expect(views).toEqual(['/'])
})

test('SPD-4: a slow route change waits for the destination title before the page_view', async ({ page }) => {
  await page.route(/\/assets\/Post-[\w-]+\.js$/, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 400))
    await route.continue()
  })
  await page.goto('/')
  await expect(page.locator('.post-card')).toBeVisible()
  await expect.poll(() => page.evaluate(() => {
    const layer = (window as unknown as { dataLayer?: ArrayLike<unknown>[] }).dataLayer ?? []
    return [...layer].some((entry) => entry[0] === 'config' && entry[1] === 'G-C1DN56HMMV')
  }), { timeout: 10_000 }).toBe(true)
  const homeTitle = await page.title()
  await page.locator('a[href="/powershell-try-catch-misses-errors"]').first().click()
  await expect(page.locator('.post-content')).toBeVisible()
  const postTitle = await page.title()
  expect(postTitle).not.toBe(homeTitle)
  await expect.poll(() => page.evaluate(() => {
    const layer = (window as unknown as { dataLayer: ArrayLike<unknown>[] }).dataLayer
    return [...layer].filter((entry) => entry[0] === 'event' && entry[1] === 'page_view').map((entry) => {
      const payload = entry[2] as { page_path?: string; page_title?: string }
      return { path: payload.page_path, title: payload.page_title }
    })
  }), { timeout: 5_000 }).toEqual([
    { path: '/', title: homeTitle },
    { path: '/powershell-try-catch-misses-errors', title: postTitle },
  ])
})

test('SPD-4: hash-only history changes do not queue another page_view', async ({ page }) => {
  await page.goto('/powershell-try-catch-misses-errors')
  await expect(page.locator('.post-content')).toBeVisible()
  await expect.poll(() => page.evaluate(() => {
    const layer = (window as unknown as { dataLayer?: ArrayLike<unknown>[] }).dataLayer ?? []
    return [...layer].some((entry) => entry[0] === 'config' && entry[1] === 'G-C1DN56HMMV')
  }), { timeout: 10_000 }).toBe(true)
  const outline = page.locator('.wayfinder a[href^="#"]').first()
  if (!(await outline.isVisible())) {
    await page.getByRole('button', { name: /On this page/ }).click()
  }
  await outline.click()
  await expect(page).toHaveURL(/#/)
  await page.goBack()
  await expect(page).toHaveURL(/\/powershell-try-catch-misses-errors$/)
  await page.waitForTimeout(2200)
  const views = await page.evaluate(() => {
    const layer = (window as unknown as { dataLayer: ArrayLike<unknown>[] }).dataLayer
    return [...layer].filter((entry) => entry[0] === 'event' && entry[1] === 'page_view').map((entry) => (entry[2] as { page_path?: string }).page_path)
  })
  expect(views).toEqual(['/powershell-try-catch-misses-errors'])
})

test('SPD-4: the listing does not fetch the article reader; a post page module-preloads its reader and content', async ({ page, request }) => {
  const requested = recordRequests(page)
  await page.goto('/')
  await expect(page.locator('.post-card')).toBeVisible()
  await page.waitForLoadState('networkidle')
  const scripts = requested.map((url) => new URL(url).pathname).filter((path) => path.startsWith('/assets/') && path.endsWith('.js'))
  expect(scripts.filter((path) => /^\/assets\/index-/.test(path))).toHaveLength(1)
  expect(scripts.filter((path) => /^\/assets\/(Post|About|Projects)-/.test(path))).toEqual([])

  const slug = 'powershell-try-catch-misses-errors'
  // vite preview answers /slug with the root document; Vercel serves this file.
  const html = await (await request.get(`/${slug}/index.html`)).text()
  const preloads = [...html.matchAll(/<link rel="modulepreload" crossorigin href="([^"]+)"/g)].map((match) => match[1])
  expect(preloads.some((href) => /^\/assets\/Post-[\w-]+\.js$/.test(href))).toBe(true)
  expect(preloads.some((href) => href.startsWith(`/assets/${slug}-`))).toBe(true)
  for (const href of preloads) expect((await request.get(href)).status(), href).toBe(200)

  // Opening the post from the listing swaps straight to the article: the
  // listing stays until the reader's chunk is in, then the article renders.
  await page.locator(`a[href="/${slug}"]`).first().click()
  await expect(page).toHaveURL(new RegExp(`/${slug}$`))
  await expect(page.locator('.post-content')).toBeVisible()
})

test('SPD-4: About and Projects paint as themselves on a first load, with no loading sheet', async ({ page }) => {
  // With a trailing slash vite preview serves the page's own document, which
  // module-preloads its chunk, as Vercel does for /about and /projects.
  for (const [path, landmark] of [['/about/', '.about-portrait'], ['/projects/', '.project-card']] as const) {
    await page.addInitScript(() => {
      const record = window as unknown as { sawLoadingSheet?: boolean }
      new MutationObserver(() => {
        if (document.querySelector('.loading-inline')) record.sawLoadingSheet = true
      }).observe(document, { childList: true, subtree: true })
    })
    await page.goto(path)
    await expect(page.locator(landmark).first()).toBeVisible()
    expect(await page.evaluate(() => (window as unknown as { sawLoadingSheet?: boolean }).sawLoadingSheet ?? false)).toBe(false)
  }
})

test('SPD-1: theme-init is a hashed asset under /assets/', async ({ request }) => {
  const html = await (await request.get('/')).text()
  expect(html).toMatch(/src="\/assets\/theme-init-[a-f0-9]+\.js"/)
  expect(html).not.toContain('src="/theme-init.js"')
  const href = html.match(/src="(\/assets\/theme-init-[a-f0-9]+\.js)"/)?.[1]
  expect(href).toBeTruthy()
  expect((await request.get(href!)).status()).toBe(200)
})

test('SPD-4: analytics-init is a hashed asset under /assets/, and the document has no inline tag bootstrap', async ({ request }) => {
  const html = await (await request.get('/')).text()
  expect(html).toMatch(/src="\/assets\/analytics-init-[a-f0-9]+\.js"/)
  expect(html).toContain('defer')
  expect(html).not.toContain('src="/analytics-init.js"')
  expect(html).not.toContain('GTM-MMLB6G5S')
  expect(html).not.toContain('gtm.js')
  expect(html).not.toMatch(/<script>\s*window\.dataLayer/)
  const href = html.match(/src="(\/assets\/analytics-init-[a-f0-9]+\.js)"/)?.[1]
  expect(href).toBeTruthy()
  const body = await (await request.get(href!)).text()
  expect(body).toContain('G-C1DN56HMMV')
  expect(body).toContain('https://www.googletagmanager.com/gtag/js?id=')
  expect((await request.get(href!)).status()).toBe(200)
})

test('SPD-1 and security headers: vercel.json caches hashed assets for a year, images for 30 days, and sets the headers', () => {
  const config = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8')) as {
    headers: { source: string; headers: { key: string; value: string }[] }[]
  }
  const headersFor = (source: string) => Object.fromEntries(
    (config.headers.find((rule) => rule.source === source)?.headers ?? []).map(({ key, value }) => [key.toLowerCase(), value]),
  )
  expect(headersFor('/assets/(.*)')['cache-control']).toBe('public, max-age=31536000, immutable')
  expect(headersFor('/images/(.*)')['cache-control']).toBe('public, max-age=2592000')

  const everywhere = headersFor('/(.*)')
  expect(everywhere['cache-control']).toBeUndefined()
  expect(everywhere['x-content-type-options']).toBe('nosniff')
  expect(everywhere['referrer-policy']).toBe('strict-origin-when-cross-origin')
  expect(everywhere['permissions-policy']).toBe('camera=(), microphone=(), geolocation=()')
  // One policy, enforced, framing included; nothing is only reported.
  expect(everywhere['content-security-policy-report-only']).toBeUndefined()
  const policy = everywhere['content-security-policy']
  for (const directive of ["default-src 'self'", 'script-src', 'style-src', 'img-src', 'font-src', 'connect-src', 'frame-src', "object-src 'none'", "base-uri 'self'", "form-action 'self'", "frame-ancestors 'self'"]) {
    expect(policy).toContain(directive)
  }
  const scriptSrc = policy.split(';').map((directive) => directive.trim()).find((directive) => directive.startsWith('script-src'))
  expect(scriptSrc).toBeTruthy()
  expect(scriptSrc).not.toContain("'unsafe-inline'")
  expect(scriptSrc).not.toContain("'sha256-")
  for (const host of ['https://*.googletagmanager.com', 'https://*.google-analytics.com', 'https://www.youtube-nocookie.com']) {
    expect(policy).toContain(host)
  }
  expect(policy).toContain('https://*.analytics.google.com')
})

/* vite preview does not send vercel.json's headers, so these tests add the
   ones for "/(.*)" to the responses they name and watch the browser. */
const siteHeaders = Object.fromEntries(
  (JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8')) as {
    headers: { source: string; headers: { key: string; value: string }[] }[]
  }).headers.find((rule) => rule.source === '/(.*)')!.headers.map(({ key, value }) => [key.toLowerCase(), value]),
)

async function serveWithSiteHeaders(page: Page, serves: (url: URL) => boolean) {
  await page.route(serves, async (route) => {
    const response = await route.fetch()
    await route.fulfill({ response, headers: { ...response.headers(), ...siteHeaders } })
  })
}

/* The site as Vercel serves it, under its enforced policy. Google Analytics
   and Vercel's analytics script are not reachable from the tests: stand-ins
   make the requests the real ones make in production (a GA4 tag's script and
   hits, at the hosts Google's CSP guide lists; Vercel's script and beacon on
   this origin), each answered empty. Returns every refusal, from every
   document the page opens: the event, and the error the browser logs. */
async function serveLikeProduction(page: Page, baseURL: string) {
  const origin = new URL(baseURL).origin
  await serveWithSiteHeaders(page, (url) => url.origin === origin)
  const reached: string[] = []
  const answer = (contentType: string, body = '') => (route: Route) => {
    reached.push(route.request().url())
    return route.fulfill({ contentType, body })
  }
  await page.route('https://*.google-analytics.com/**', answer('text/plain'))
  await page.route('https://*.analytics.google.com/**', answer('text/plain'))
  await page.route('https://www.googletagmanager.com/gtag/**', answer('text/javascript', `
    window.gtagLoaded = true
    navigator.sendBeacon('https://region1.google-analytics.com/g/collect?v=2')
    fetch('https://region1.analytics.google.com/g/collect?v=2', { method: 'POST', mode: 'no-cors', keepalive: true })
    new Image().src = 'https://www.google-analytics.com/g/collect?v=2'
  `))
  await page.route('https://www.googletagmanager.com/gtm.js**', answer('text/javascript', 'window.gtmLoaded = true'))
  await page.route(`${origin}/_vercel/insights/view`, answer('text/plain'))
  await page.route(`${origin}/_vercel/insights/script.js`, answer('text/javascript', `
    window.vercelAnalyticsLoaded = true
    navigator.sendBeacon('/_vercel/insights/view', '{}')
  `))

  const refused: string[] = []
  await page.exposeFunction('reportRefusal', (entry: string) => refused.push(entry))
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (event) => {
      const report = (window as unknown as { reportRefusal: (entry: string) => Promise<void> }).reportRefusal
      void report(`${location.pathname}: ${event.disposition} ${event.effectiveDirective} ${event.blockedURI}`)
    })
  })
  page.on('console', (message) => {
    if (message.text().includes('Content Security Policy')) refused.push(`${new URL(page.url()).pathname}: ${message.text()}`)
  })
  return { refused, reached }
}

// Loaded and settled: its heading, Google Analytics' and Vercel's stand-ins, fonts.
async function settled(page: Page) {
  await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible()
  await expect.poll(() => page.evaluate(() => {
    const loaded = window as unknown as { gtagLoaded?: boolean; vercelAnalyticsLoaded?: boolean }
    return Boolean(loaded.gtagLoaded && loaded.vercelAnalyticsLoaded)
  }), { timeout: 10_000 }).toBe(true)
  await page.evaluate(() => document.fonts.ready)
  await page.waitForLoadState('networkidle')
}

test('security headers: the policy is enforced; a script the site did not ship does not run', async ({ page, baseURL }) => {
  const { refused } = await serveLikeProduction(page, baseURL!)
  const response = await page.goto('/about')
  expect(response!.headers()['content-security-policy']).toContain("default-src 'self'")
  await settled(page)
  expect(refused).toEqual([])
  const ran = await page.evaluate(() => {
    const script = document.createElement('script')
    script.textContent = 'window.injected = true'
    document.body.append(script)
    return (window as unknown as { injected?: boolean }).injected ?? false
  })
  expect(ran).toBe(false)
  await expect.poll(() => refused.filter((entry) => entry.includes('enforce script-src-elem inline'))).toEqual(['/about: enforce script-src-elem inline'])
})

const enforcedPages = [
  '/', '/topics', '/topics/intune', '/about', '/projects',
  // What Vercel answers a missing address with, and the app's own not-found page.
  '/404.html', '/missing/route',
  // Posts with code samples and tables, images, self-hosted
  // videos, and a YouTube walkthrough link.
  '/powershell-try-catch-misses-errors',
  '/bitlocker-startup-pin-after-autopilot',
  '/intune-hydration-kit-has-a-tui-now',
  '/build-terminal-presentations-with-powershell',
  '/intune-assignments-dos-and-donts',
]

test('security headers: every kind of page loads under the enforced policy with nothing refused, analytics included', async ({ page, baseURL }) => {
  test.setTimeout(90_000)
  const { refused, reached } = await serveLikeProduction(page, baseURL!)
  for (const path of enforcedPages) {
    const response = await page.goto(path)
    expect(response!.headers()['content-security-policy'], path).toContain("default-src 'self'")
    await settled(page)
  }
  expect(refused).toEqual([])
  const origin = new URL(baseURL!).origin
  expect(new Set(reached)).toEqual(new Set([
    gtag,
    'https://region1.google-analytics.com/g/collect?v=2',
    'https://region1.analytics.google.com/g/collect?v=2',
    'https://www.google-analytics.com/g/collect?v=2',
    `${origin}/_vercel/insights/script.js`,
    `${origin}/_vercel/insights/view`,
  ]))
  expect([...reached].some((url) => url.includes('gtm.js') || url.includes('GTM-MMLB6G5S'))).toBe(false)
})

/*
  The listing's field draws under the enforced policy on either of its
  engine's paths (tests/field.mjs): its code is a chunk from this origin, and
  it runs nothing inline and starts no worker. The pointer is moved over the
  band, which the field answers, and a pill leads to a hub.
*/
for (const [renderer, hardware] of [['2D', false], ['WebGL', true]] as const) {
  test(`security headers: the listing's field draws under the enforced policy on the ${renderer} path, with nothing refused`, async ({ page, baseURL }) => {
    await watchGraphics(page.context(), { hardware })
    const { refused } = await serveLikeProduction(page, baseURL!)
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/')
    await settled(page)
    await waitForField(page)
    await page.mouse.move(1200, 120)
    await page.mouse.move(1260, 200, { steps: 6 })
    await page.getByRole('group', { name: 'Category quick filters' }).getByRole('link', { name: /^Intune\b/ }).click()
    await expect(page.locator('.topic-intro')).toBeVisible()
    await waitForField(page)
    await page.mouse.move(1200, 120, { steps: 6 })
    await page.waitForTimeout(500)
    expect((await graphics(page)).draws > 0, 'drawn with WebGL').toBe(hardware)
    expect(page.workers()).toEqual([])
    expect(refused).toEqual([])
  })
}

test('security headers: nothing is refused while following an old address, filtering, opening a post, subscribing and opening an image', async ({ page, baseURL }) => {
  const { refused } = await serveLikeProduction(page, baseURL!)
  await page.route('**/api/subscribe', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ message: "You're on the list." }) }))

  // An old listing address on a first load: the app replaces it with the hub.
  await page.goto('/?tag=windows')
  await expect(page).toHaveURL(/\/topics\/windows$/)
  await expect(page.getByRole('heading', { level: 1, name: 'Windows', exact: true })).toBeVisible()
  await settled(page)

  // The category filters, then a post opened from the listing (its chunk loads then).
  await page.goto('/')
  await settled(page)
  await page.getByRole('group', { name: 'Category quick filters' }).getByRole('link', { name: /^Intune\b/ }).click()
  await expect(page).toHaveURL(/\/topics\/intune$/)
  await page.getByRole('link', { name: 'Clear filter ×' }).click()
  await expect(page).toHaveURL(/\/$/)
  await page.locator('a[href="/powershell-try-catch-misses-errors"]').first().click()
  await expect(page.locator('.post-content')).toBeVisible()

  // The signup at the end of the post.
  const signup = page.locator('.newsletter-signup--inline')
  await signup.getByRole('textbox', { name: 'Email address', exact: true }).fill('reader@example.com')
  await signup.getByRole('button', { name: 'Notify me', exact: true }).click()
  await expect(signup.getByRole('status')).toHaveText("You're on the list.")

  // An image opened full size.
  await page.goto('/bitlocker-startup-pin-after-autopilot')
  await settled(page)
  await page.locator('.post-content .image-expand-trigger').first().click()
  const expanded = page.locator('.image-lightbox__image')
  await expect.poll(() => expanded.evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0)).toBe(true)
  await page.waitForLoadState('networkidle')
  expect(refused).toEqual([])
})

test('security headers: another origin cannot frame the site; its own origin may', async ({ page, baseURL }) => {
  const origin = new URL(baseURL!).origin
  // The same server under its other loopback name is a different origin.
  const other = origin.replace('127.0.0.1', 'localhost')
  expect(other).not.toBe(origin)

  const framed = async (parent: string) => {
    await page.goto(`${parent}/robots.txt`)
    await page.evaluate((src) => {
      const frame = document.createElement('iframe')
      frame.src = src
      document.body.append(frame)
      return new Promise((resolve) => frame.addEventListener('load', resolve))
    }, `${origin}/about/`)
    // A refused document is replaced by the browser's error page.
    return page.frameLocator('iframe').locator('#root').count()
  }
  // Without the headers (vite preview sends none) another origin can frame it.
  await page.route((url) => url.origin === other, (route) => route.continue())
  expect(await framed(other)).toBe(1)

  // With them on the framed page only: the framing page's own frame-src
  // (YouTube only) would refuse any frame of this site before frame-ancestors
  // is asked.
  await serveWithSiteHeaders(page, (url) => url.href === `${origin}/about/`)
  expect(await framed(origin)).toBe(1)
  expect(await framed(other)).toBe(0)
})

test('SPD-4: a route chunk that fails once reloads the page and the article renders; a second failure shows not found', async ({ page }) => {
  const slug = 'powershell-try-catch-misses-errors'
  let failures = 1
  await page.route(/\/assets\/Post-[\w-]+\.js$/, (route) => (failures-- > 0 ? route.abort() : route.continue()))
  await page.goto('/')
  await page.locator(`a[href="/${slug}"]`).first().click()
  await expect(page.locator('.post-content')).toBeVisible()
  await expect(page).toHaveURL(new RegExp(`/${slug}$`))

  // The same path failing again in this tab does not reload in a loop.
  failures = Infinity
  await page.goto(`/${slug}`)
  await expect(page.getByRole('heading', { level: 1 })).toContainText(/not found|404/i)
})
