import { readFileSync, statSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'

/*
  Audit baseline 2026-12-05, phase 2: SPD-2 (backdrop; its viewport matrix is
  in review-fixes.spec.ts), SPD-3 (post images), SPD-4 (self-hosted fonts,
  route chunks, deferred Tag Manager), SPD-1 and the security headers
  (vercel.json; the responses themselves can only be checked on Vercel).
*/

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

test('SPD-4: Tag Manager is requested once, after the page has loaded, with the data layer already in place', async ({ page }) => {
  await page.addInitScript(() => {
    const record = window as unknown as { gtmAppendedAt?: string; queuedBeforeGtm?: number }
    new MutationObserver((mutations) => {
      for (const mutation of mutations) {
        for (const node of mutation.addedNodes) {
          if (node instanceof HTMLScriptElement && node.src.includes('googletagmanager.com')) {
            record.gtmAppendedAt = document.readyState
            record.queuedBeforeGtm = (window as unknown as { dataLayer: unknown[] }).dataLayer.length
          }
        }
      }
    }).observe(document, { childList: true, subtree: true })
  })
  const requested = recordRequests(page)
  await page.goto('/')
  await expect(page.locator('.post-card')).toBeVisible()
  await expect.poll(() => requested.filter((url) => url === gtm).length, { timeout: 10_000 }).toBe(1)
  const record = await page.evaluate(() => {
    const state = window as unknown as { gtmAppendedAt?: string; queuedBeforeGtm?: number }
    return { appendedAt: state.gtmAppendedAt, queued: state.queuedBeforeGtm }
  })
  expect(record.appendedAt).toBe('complete')
  expect(record.queued).toBeGreaterThanOrEqual(1)
  await page.waitForTimeout(500)
  expect(requested.filter((url) => url.includes('googletagmanager.com'))).toEqual([gtm])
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
  // Enforced: framing only. The full policy is report-only for now.
  expect(everywhere['content-security-policy']).toBe("frame-ancestors 'self'")
  const reportOnly = everywhere['content-security-policy-report-only']
  for (const directive of ["default-src 'self'", 'script-src', 'style-src', 'img-src', 'font-src', 'connect-src', 'frame-src', "object-src 'none'", "base-uri 'self'", "form-action 'self'"]) {
    expect(reportOnly).toContain(directive)
  }
  for (const host of ['https://*.googletagmanager.com', 'https://*.google-analytics.com', 'https://www.youtube-nocookie.com']) {
    expect(reportOnly).toContain(host)
  }
})

/* vite preview does not send vercel.json's headers, so these two tests add the
   ones for "/(.*)" to every response from this origin and watch the browser. */
const siteHeaders = Object.fromEntries(
  (JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8')) as {
    headers: { source: string; headers: { key: string; value: string }[] }[]
  }).headers.find((rule) => rule.source === '/(.*)')!.headers.map(({ key, value }) => [key.toLowerCase(), value]),
)

async function serveWithSiteHeaders(page: Page, origins: string[]) {
  await page.route((url) => origins.includes(url.origin), async (route) => {
    const response = await route.fetch()
    await route.fulfill({ response, headers: { ...response.headers(), ...siteHeaders } })
  })
}

test('security headers: the report-only policy reports nothing on the site\'s own pages, with Tag Manager loaded', async ({ page, baseURL }) => {
  const origin = new URL(baseURL!).origin
  await serveWithSiteHeaders(page, [origin])
  // Tag Manager itself is not reachable from the tests; an empty script stands in.
  await page.route('https://www.googletagmanager.com/**', (route) => route.fulfill({ contentType: 'text/javascript', body: 'window.gtmLoaded = true' }))
  await page.addInitScript(() => {
    const record = window as unknown as { cspViolations: string[] }
    record.cspViolations = []
    document.addEventListener('securitypolicyviolation', (event) => {
      record.cspViolations.push(`${event.disposition} ${event.effectiveDirective} ${event.blockedURI}`)
    })
  })
  for (const path of ['/', '/powershell-try-catch-misses-errors', '/bitlocker-startup-pin-after-autopilot', '/intune-hydration-kit-has-a-tui-now', '/about', '/projects']) {
    const response = await page.goto(path)
    expect(response!.headers()['content-security-policy-report-only']).toContain("default-src 'self'")
    await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible()
    await expect.poll(() => page.evaluate(() => (window as unknown as { gtmLoaded?: boolean }).gtmLoaded ?? false), { timeout: 10_000 }).toBe(true)
    await page.evaluate(() => document.fonts.ready)
    await page.waitForLoadState('networkidle')
    // Scripts, styles, images, fonts, requests: none may be reported. (Vercel's
    // analytics script does not exist under vite preview.)
    const violations = await page.evaluate(() => (window as unknown as { cspViolations: string[] }).cspViolations)
    expect(violations.filter((entry) => !entry.includes('/_vercel/insights/')), path).toEqual([])
  }
})

test('security headers: another origin cannot frame the site; the site can frame itself', async ({ page, baseURL }) => {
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

  await serveWithSiteHeaders(page, [origin, other])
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
