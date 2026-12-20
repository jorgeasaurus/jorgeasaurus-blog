import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'

/*
  SEO-1: every built page is hydrated, not rendered over, and hydrating it
  logs nothing. Each page is loaded from the production build and from a
  development build of React, which reports every mismatch between the built
  HTML and the first render, attributes included (production React reports
  only some, as a recoverable error).
*/

const siteUrl = 'https://www.jorgeasaur.us'
const dist = join(process.cwd(), 'dist')

// Every route a built page was rendered for, by the attribute the build
// writes on #root.
function builtRoutes(dir = dist): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) return path === join(dist, 'assets') ? [] : builtRoutes(path)
    if (entry.name !== 'index.html') return []
    const route = /<div id="root" data-prerendered="([^"]+)">/.exec(readFileSync(path, 'utf8'))?.[1]
    return route ? [route] : []
  })
}

const routes = builtRoutes().sort()
const sitemap = [...readFileSync(join(dist, 'sitemap.xml'), 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)]
  .map(([, loc]) => loc.slice(siteUrl.length) || '/')

test('every sitemap URL has a built page', () => {
  expect(sitemap.filter((path) => !routes.includes(path))).toEqual([])
})

const builds = [
  { name: 'development React', baseURL: 'http://127.0.0.1:4174' },
  { name: 'production', baseURL: 'http://127.0.0.1:4173' },
]

for (const build of builds) {
  test.describe(`hydration, ${build.name}`, () => {
    test.use({ baseURL: build.baseURL })

    for (const route of routes) {
      test(route, async ({ page, context }) => {
        const messages: string[] = []
        page.on('pageerror', (error) => messages.push(`pageerror: ${error.message}`))
        page.on('console', (message) => {
          if (message.type() === 'error' || message.type() === 'warning' || /hydrat/i.test(message.text())) {
            messages.push(`${message.type()}: ${message.text()}`)
          }
        })
        // Third-party scripts (Google Analytics, Vercel Analytics) answer empty, so
        // what is logged is the page's own.
        const origin = new URL(build.baseURL).origin
        await context.route(
          (url) => url.origin !== origin || url.pathname.startsWith('/_vercel/'),
          (route) => route.fulfill({ status: 200, contentType: 'text/javascript', body: '' }),
        )
        // The page's <main> as the HTML parser inserted it. It sits in the
        // page's frame beside the header and the footer (A11Y-3).
        await page.addInitScript(() => {
          new MutationObserver((_records, observer) => {
            const built = document.querySelector('#root main')
            if (!built) return
            Reflect.set(window, '__builtElement', built)
            observer.disconnect()
          }).observe(document, { childList: true, subtree: true })
        })

        const response = await page.goto(route)
        expect(response?.status()).toBe(200)
        expect(await response?.text()).toContain(`<div id="root" data-prerendered="${route}">`)

        // Hydrated: once React has rendered, the <main> it owns is the very
        // element the HTML carried. Rendering afresh, or recovering from a
        // mismatch, would have replaced it.
        await expect.poll(() => page.evaluate(() =>
          Object.keys(document.querySelector('#root main') ?? {}).some((key) => key.startsWith('__reactFiber$')),
        )).toBe(true)
        await page.waitForLoadState('load')
        const hydrated = await page.evaluate(() => Reflect.get(window, '__builtElement') === document.querySelector('#root main'))
        expect({ hydrated, messages }).toEqual({ hydrated: true, messages: [] })
        await expect(page.locator('h1')).toHaveCount(1)
      })
    }
  })
}

// A search address (`/?q=`) is served its listing's built page, which has
// no search. That page is hydrated as built, logging nothing, and the
// address's search narrows the listing after.
for (const build of builds) {
  test(`a search address hydrates its built listing, then shows the search (${build.name})`, async ({ page, context }) => {
    const messages: string[] = []
    page.on('pageerror', (error) => messages.push(`pageerror: ${error.message}`))
    page.on('console', (message) => {
      if (message.type() === 'error' || message.type() === 'warning' || /hydrat/i.test(message.text())) {
        messages.push(`${message.type()}: ${message.text()}`)
      }
    })
    const origin = new URL(build.baseURL).origin
    await context.route(
      (url) => url.origin !== origin || url.pathname.startsWith('/_vercel/'),
      (route) => route.fulfill({ status: 200, contentType: 'text/javascript', body: '' }),
    )
    await page.addInitScript(() => {
      new MutationObserver((_records, observer) => {
        const built = document.querySelector('#root main')
        if (!built) return
        Reflect.set(window, '__builtElement', built)
        observer.disconnect()
      }).observe(document, { childList: true, subtree: true })
    })

    for (const [path, listing] of [['/?q=bitlocker', '/'], ['/topics/intune?q=bitlocker', '/topics/intune']]) {
      const response = await page.goto(`${build.baseURL}${path}`)
      expect(await response?.text()).toContain(`<div id="root" data-prerendered="${listing}">`)
      await expect.poll(() => page.evaluate(() =>
        Object.keys(document.querySelector('#root main') ?? {}).some((key) => key.startsWith('__reactFiber$')),
      )).toBe(true)
      await page.waitForLoadState('load')
      await expect(page.getByRole('searchbox', { name: 'Search posts' })).toHaveValue('bitlocker')
      await expect(page.locator('.post-filter-status')).toHaveText(/^\d+ posts? match(es)? “bitlocker”\.$/)
      const hydrated = await page.evaluate(() => Reflect.get(window, '__builtElement') === document.querySelector('#root main'))
      expect({ path, hydrated, messages }).toEqual({ path, hydrated: true, messages: [] })
    }
  })
}

// A built page is also served at its path with a trailing slash. The app
// takes the slash-free address before it hydrates, so the page it draws is
// the one that was built (the current link in the navigation included).
test('a trailing slash opens the same page at its slash-free address', async ({ page }) => {
  const problems: string[] = []
  page.on('console', (message) => {
    if (['error', 'warning'].includes(message.type()) && !/_vercel|Failed to load resource/.test(message.text())) problems.push(message.text())
  })
  page.on('pageerror', (error) => problems.push(error.message))
  await page.goto('http://127.0.0.1:4174/about/')
  await expect(page).toHaveURL('http://127.0.0.1:4174/about')
  await expect.poll(() => page.evaluate(() =>
    Object.keys(document.querySelector('#root main') ?? {}).some((key) => key.startsWith('__react')),
  )).toBe(true)
  await expect(page.getByRole('navigation', { name: 'Primary navigation' }).getByRole('link', { name: 'About' })).toHaveAttribute('aria-current', 'page')
  expect(problems).toEqual([])
})

// A list that continues an earlier one is numbered from its `start` in the
// built HTML, before any script runs.
test('a continued list is numbered from its start without script', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false })
  const page = await context.newPage()
  await page.goto('http://127.0.0.1:4173/manage-vs-code-extensions-with-intune-remediations')
  const lists = await page.locator('.post-content > ol[start]').evaluateAll((items) =>
    items.map((list) => [list.getAttribute('start'), getComputedStyle(list).counterReset]))
  expect(lists).toEqual([['6', 'post-step 5']])
  await context.close()
})

// The signup form is in the built page before its handler: submitting it
// then must not put the address in the URL.
test('the signup form submitted without script leaves the address out of the URL', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false })
  const page = await context.newPage()
  await page.goto('http://127.0.0.1:4173/')
  await page.getByLabel('Email address').fill('reader@example.com')
  await page.getByRole('button', { name: 'Notify me' }).click()
  await page.waitForTimeout(300)
  expect(page.url()).toBe('http://127.0.0.1:4173/')
  await context.close()
})
