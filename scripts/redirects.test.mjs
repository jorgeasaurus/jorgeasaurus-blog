// SEO-3: the listing addresses from before the topic hubs (`/?tag=`,
// `/?category=`) are permanent redirects in vercel.json to the hub that
// replaced them. The rules are checked by value, then run, the way Vercel runs
// them, against the client's own redirect (legacyListingRedirect), which
// handles what reaches the app (`vite preview`, in-app links, and `/?page=`,
// which Vercel cannot redirect to `/` because it keeps the query string).

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { categories, foldedCategories, legacyListingRedirect, topicPath } from '../src/lib/postSearch.mjs'
import { buildTopics } from '../src/lib/topics.mjs'
import { loadPostsWithModified } from './lib/site.mjs'

const config = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'))
const listingRules = config.redirects.filter((rule) => rule.source === '/')
const topics = buildTopics(await loadPostsWithModified())
const hubPaths = new Set(topics.map((topic) => topic.path))

const rule = (key, value, destination) => ({
  source: '/',
  has: [{ type: 'query', key, value }],
  destination,
  permanent: true,
})

test('vercel.json sends each old listing query to its hub, the tag first', () => {
  assert.deepEqual(listingRules, [
    rule('tag', '^(?<tag>[a-z0-9-]+)$', '/topics/:tag'),
    ...Object.entries(foldedCategories).map(([old, shelf]) => rule('category', `^${old}$`, topicPath(shelf))),
    rule('category', '^(?<category>[a-z0-9-]+)$', '/topics/:category'),
  ])
  // No rule for `?page=`: its target is `/` itself, and the kept query string would loop.
  assert.equal(listingRules.some((entry) => entry.has.some((condition) => condition.key === 'page')), false)
})

// One request through the listing rules as Vercel applies them: the first
// rule whose conditions all hold wins, named groups fill the destination, and
// the query string is kept. The values carry their own anchors, so this holds
// whether or not Vercel anchors them as well.
function vercel(search) {
  const params = new URLSearchParams(search)
  for (const entry of listingRules) {
    const groups = {}
    const matched = entry.has.every(({ key, value }) => {
      if (!params.has(key)) return false
      const match = new RegExp(value).exec(params.get(key))
      if (match) Object.assign(groups, match.groups)
      return Boolean(match)
    })
    if (matched) {
      const path = entry.destination.replace(/:([a-z]+)/g, (_, name) => groups[name])
      return { path, search: search ? `?${params}` : '' }
    }
  }
  return { path: '/', search }
}

// Where the browser ends up: the server's answer, then the app's own redirect.
function landing({ path, search }) {
  return legacyListingRedirect(path, search) ?? `${path}${search}`
}

const tags = [...new Set(topics.flatMap((topic) => topic.posts.flatMap((post) => post.tags ?? [])))]
const categorySlugs = [...categories.map(({ slug }) => slug), ...Object.keys(foldedCategories)]
const searches = [
  ...categorySlugs.map((slug) => `?category=${slug}`),
  ...tags.map((tag) => `?tag=${encodeURIComponent(tag)}`),
  ...categorySlugs.flatMap((slug) => [`?category=${slug}&tag=windows`, `?tag=jamf&category=${slug}`, `?category=${slug}&page=2`]),
  '?page=2', '?page=abc', '?tag=', '?category=', '?category=Intune', '?category=no-such-shelf', '?tag=no-such-tag',
  '?theme=classic&category=intune', '?tag=windows&theme=admin', '?category=ai&page=3&utm_source=feed',
]

test('the server and the app land every old listing address on the same page', () => {
  for (const search of searches) {
    const direct = landing({ path: '/', search })
    const redirected = landing(vercel(search))
    assert.equal(redirected, direct, search)
    assert.doesNotMatch(direct, /[?&](category|tag|page)=/, search)
  }
})

test('every category and every tag lands on a hub that is built', () => {
  for (const slug of categorySlugs) {
    const { path } = vercel(`?category=${slug}`)
    assert.ok(hubPaths.has(path), `${slug} -> ${path}`)
  }
  for (const tag of tags) {
    const { path } = vercel(`?tag=${encodeURIComponent(tag)}`)
    assert.ok(hubPaths.has(path), `${tag} -> ${path}`)
  }
  assert.deepEqual(vercel('?page=2'), { path: '/', search: '?page=2' })
  assert.equal(landing(vercel('?page=2')), '/')
})

// The link-preview cards were JPEGs until they became PNGs; sites that cached
// a card's old address are sent on to the card that replaced it.
test('vercel.json sends each old JPEG card address to its PNG', async () => {
  const { existsSync } = await import('node:fs')
  const cardRules = config.redirects.filter((entry) => entry.source.startsWith('/images/'))
  const send = (path) => {
    for (const { source, destination } of cardRules) {
      const pattern = new RegExp(`^${source.replace(/\./g, '\\.').replace(/:([a-z]+)/g, '(?<$1>[^/]+?)')}$`)
      const match = pattern.exec(path)
      if (match) return destination.replace(/:([a-z]+)/g, (_, name) => match.groups[name])
    }
  }
  const { readdirSync } = await import('node:fs')
  const cards = readdirSync(new URL('../public/images/og/', import.meta.url)).filter((name) => name.endsWith('.png'))
  assert.ok(cards.length > 0)
  const old = ['/images/social-card.jpg', ...cards.map((name) => `/images/og/${name.replace(/\.png$/, '.jpg')}`)]
  for (const path of old) {
    const target = send(path)
    assert.equal(target, path.replace(/\.jpg$/, '.png'), path)
    assert.ok(existsSync(new URL(`../public${target}`, import.meta.url)), target)
  }
  assert.equal(send('/images/posts/some-post/socialcard.jpg'), undefined)
})
