import { expect, test } from '@playwright/test'

// SEO-3: listing addresses from before the topic hubs land on the hub that
// replaced them. In production vercel.json redirects them first (checked in
// scripts/redirects.test.mjs); these are the app's own redirects, which
// `vite preview` and in-app navigation rely on.

const origin = 'https://www.jorgeasaur.us'

test.beforeEach(async ({ context, baseURL }) => {
  // Analytics stay off this origin and out of `vite preview`; answer them empty
  // so that a console error here is the page's own.
  const localOrigin = new URL(baseURL!).origin
  await context.route((url) => url.origin !== localOrigin || url.pathname.startsWith('/_vercel/'), (route) =>
    route.fulfill({ status: 200, contentType: 'text/javascript', body: '' }))
  await context.addInitScript(() => localStorage.setItem('newsletter-popup-subscribed', 'true'))
})

const cases = [
  ['/?category=intune', '/topics/intune', 'Intune'],
  ['/?category=powershell', '/topics/powershell', 'PowerShell & Graph'],
  ['/?category=career', '/topics/career', 'Career & AI'],
  // Old category slugs fold into a shelf.
  ['/?category=endpoint-management', '/topics/intune', 'Intune'],
  ['/?category=microsoft-graph', '/topics/powershell', 'PowerShell & Graph'],
  ['/?category=ai', '/topics/career', 'Career & AI'],
  ['/?tag=windows', '/topics/windows', 'Windows'],
  ['/?tag=microsoft-graph', '/topics/microsoft-graph', 'Microsoft Graph'],
  // A tag named like a shelf shares the shelf's hub.
  ['/?tag=intune', '/topics/intune', 'Intune'],
  // Given both, the tag wins; a page number is dropped wherever it appears.
  ['/?category=intune&tag=jamf', '/topics/jamf', 'jamf'],
  ['/?category=career&page=3', '/topics/career', 'Career & AI'],
  ['/?page=2', '/', 'Endpoint drift, reconciled.'],
  ['/?page=abc', '/', 'Endpoint drift, reconciled.'],
  // Other parameters stay.
  ['/?theme=classic&category=intune', '/topics/intune?theme=classic', 'Intune'],
  // What Vercel's redirect leaves behind: the hub, with the old query kept.
  ['/topics/windows?tag=windows', '/topics/windows', 'Windows'],
  ['/topics/intune?category=intune&utm_source=feed', '/topics/intune?utm_source=feed', 'Intune'],
] as const

test('old listing addresses land on the hub that replaced them, in place of the old entry', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()) })
  for (const [from, to, heading] of cases) {
    await page.goto('/about')
    await page.goto(from)
    await expect(page, from).toHaveURL(new RegExp(`${to.replace(/[?]/g, '\\?')}$`))
    await expect(page.getByRole('heading', { level: 1, name: heading, exact: true }), from).toBeVisible()
    await expect(page.locator('head link[rel="canonical"]'), from).toHaveAttribute('href', `${origin}${to.split('?')[0]}`)
    // The old address is replaced, not kept behind the hub in history.
    await page.goBack()
    await expect(page, from).toHaveURL(/\/about$/)
  }
  expect(errors).toEqual([])
})

test('an old address that names no hub is a missing page', async ({ page }) => {
  for (const from of ['/?category=no-such-shelf', '/?tag=no-such-tag']) {
    await page.goto(from)
    await expect(page, from).toHaveURL(/\/topics\/no-such-(shelf|tag)$/)
    await expect(page.getByRole('heading', { level: 1, name: 'Page not found' })).toBeVisible()
    await expect(page.locator('head meta[name="robots"]')).toHaveAttribute('content', 'noindex,nofollow')
  }
})

test('an old address reached inside the app is replaced the same way', async ({ page }) => {
  await page.goto('/about')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  for (const [from, to, heading] of [
    ['/?tag=windows', '/topics/windows', 'Windows'],
    ['/?category=ai', '/topics/career', 'Career & AI'],
    ['/?page=2', '/', 'Endpoint drift, reconciled.'],
  ] as const) {
    await page.evaluate((url) => {
      history.pushState(null, '', url)
      dispatchEvent(new PopStateEvent('popstate'))
    }, from)
    await expect(page, from).toHaveURL(new RegExp(`${to}$`))
    await expect(page.getByRole('heading', { level: 1, name: heading, exact: true }), from).toBeVisible()
  }
})

test('an old parameter on a path that starts with two slashes stays on this site', async ({ page, baseURL }) => {
  const local = new URL(baseURL!)
  for (const address of ['?page=1', '?tag=windows', '?category=intune', '/?page=1', '/']) {
    await page.goto(`${local.origin}//elsewhere.example${address}`)
    await expect(page.getByRole('heading', { level: 1, name: 'Page not found' }), address).toBeVisible()
    const url = new URL(page.url())
    expect(url.origin, address).toBe(local.origin)
    expect(url.search, address).toBe('')
  }
})
