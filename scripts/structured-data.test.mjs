// The structured data of every page in the sitemap, as built in dist/ (SCH-1,
// SCH-3, SCH-4). Runs at the end of `npm run build`, after the prerendered
// pages are written.
//
// For each sitemap URL: the page's JSON-LD parses; it holds exactly one
// Person node, the one at /#person; every author, publisher and profile
// subject points at it by @id; a post has one Article whose dates are the
// post's, and the sitemap's <lastmod> is its dateModified; /about is a
// ProfilePage; /projects, /topics and every topic hub are CollectionPages. A
// post's graph holds a BreadcrumbList from home through its category's hub to
// the post, and a hub's (and /topics') one from home to the hub, each named by
// the page it describes and each step a page the sitemap lists (SCH-2); no
// other page has one.

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { personId, siteUrl } from '../src/lib/pageMetadata.mjs'
import { person } from '../src/lib/person.mjs'
import { categoryLabel, listingCategory } from '../src/lib/postSearch.mjs'
import { buildTopics } from '../src/lib/topics.mjs'
import { loadPostsWithModified } from './lib/site.mjs'

const dist = new URL('../dist/', import.meta.url)
const sitemap = readFileSync(new URL('sitemap.xml', dist), 'utf8')
const entries = [...sitemap.matchAll(/<url>([\s\S]*?)<\/url>/gu)].map(([, body]) => ({
  loc: body.match(/<loc>([^<]+)<\/loc>/u)?.[1],
  lastmod: body.match(/<lastmod>([^<]+)<\/lastmod>/u)?.[1],
}))
const posts = new Map((await loadPostsWithModified()).map((post) => [`${siteUrl}/${post.slug}`, post]))
const pageTypes = { '': 'WebPage', about: 'ProfilePage', projects: 'CollectionPage', topics: 'CollectionPage' }
const hubs = new Map(buildTopics([...posts.values()]).map((topic) => [`${siteUrl}${topic.path}`, topic]))
const reference = { '@id': personId }

function nodesOf(value, found = []) {
  if (Array.isArray(value)) {
    for (const item of value) nodesOf(item, found)
  } else if (value && typeof value === 'object') {
    found.push(value)
    for (const item of Object.values(value)) nodesOf(item, found)
  }
  return found
}

const typesOf = (node) => [node['@type']].flat().filter(Boolean)

// Except a post marked noindex (CON-2, scripts/audit-phase-5.test.mjs).
test('the sitemap lists every post', () => {
  assert.ok(entries.length > posts.size)
  const listed = new Set(entries.map(({ loc }) => loc))
  for (const [url, post] of posts) {
    if (!post.noindex) assert.ok(listed.has(url), `${url} is missing from the sitemap`)
  }
})

for (const { loc, lastmod } of entries) {
  test(`structured data: ${loc}`, () => {
    assert.ok(loc.startsWith(`${siteUrl}/`), 'a URL on this site')
    const path = loc.slice(siteUrl.length + 1)
    const html = readFileSync(new URL(path ? `${path}/index.html` : 'index.html', dist), 'utf8')

    const blocks = [...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gu)]
    assert.equal(blocks.length, 1, 'JSON-LD blocks')
    const nodes = nodesOf(JSON.parse(blocks[0][1]))

    const people = nodes.filter((node) => typesOf(node).includes('Person'))
    assert.equal(people.length, 1, 'Person nodes')
    const [author] = people
    assert.equal(author['@id'], personId)
    assert.equal(author.name, person.name)
    for (const key of ['alternateName', 'image', 'jobTitle', 'description', 'knowsAbout', 'sameAs']) {
      assert.ok(author[key]?.length > 0, `the Person node has a ${key}`)
    }
    assert.ok(author.sameAs.includes('https://x.com/jorgeasaurus'), 'sameAs lists the X profile')

    for (const node of nodes) {
      for (const key of ['author', 'publisher']) {
        if (key in node) assert.deepEqual(node[key], reference, `${typesOf(node)} ${key}`)
      }
    }

    // SCH-2: the trail to this page, as [name, url] steps.
    const crumbs = nodes.filter((node) => typesOf(node).includes('BreadcrumbList'))
    const post = posts.get(loc)
    const hub = hubs.get(loc)
    const trail = post
      ? [['Home', `${siteUrl}/`], [categoryLabel(post.category), `${siteUrl}/topics/${listingCategory(post.category)}`], [post.title, loc]]
      : hub ? [['Home', `${siteUrl}/`], [hub.label, loc]]
        : loc === `${siteUrl}/topics` ? [['Home', `${siteUrl}/`], ['Topics', loc]] : null
    if (!trail) {
      assert.equal(crumbs.length, 0, 'BreadcrumbList nodes on a page with no trail')
    } else {
      assert.equal(crumbs.length, 1, 'BreadcrumbList nodes')
      const [list] = crumbs
      assert.equal(list['@id'], `${loc}#breadcrumb`)
      assert.deepEqual(list.itemListElement.map((item) => [item['@type'], item.position]), trail.map((_, index) => ['ListItem', index + 1]))
      assert.deepEqual(list.itemListElement.map((item) => [item.name, item.item]), trail)
      const listed = new Set(entries.map((entry) => entry.loc))
      for (const [, url] of trail) assert.ok(listed.has(url), `${url} is a step in the trail and in the sitemap`)
      const page = nodes.find((node) => node['@id'] === loc)
      assert.deepEqual(page?.breadcrumb, { '@id': list['@id'] }, 'the page points at its trail')
    }

    const articles = nodes.filter((node) => typesOf(node).includes('Article'))
    if (!post) {
      assert.equal(articles.length, 0, 'Article nodes on a page that is not a post')
      const type = pageTypes[path] ?? (path.startsWith('topics/') ? 'CollectionPage' : undefined)
      if (type) {
        const page = nodes.find((node) => node['@id'] === loc)
        assert.deepEqual(typesOf(page ?? {}), [type], 'page type')
        if (type === 'ProfilePage') assert.deepEqual(page.mainEntity, reference)
      }
      return
    }

    assert.equal(articles.length, 1, 'Article nodes')
    const [article] = articles
    assert.deepEqual(article.author, reference)
    assert.deepEqual(article.publisher, reference)
    assert.equal(article.datePublished, post.date)
    assert.equal(article.dateModified, post.modified)
    assert.ok(article.dateModified >= article.datePublished, 'modified on or after publication')
    assert.equal(lastmod, article.dateModified, 'sitemap lastmod')
  })
}
