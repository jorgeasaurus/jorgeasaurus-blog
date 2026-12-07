// Audit phase 3: the home page's title and descriptions (SEO-2), the one
// Person node (SCH-1), page types (SCH-3), and the dates every page and the
// sitemap give a post (SCH-4). The rules that pick those dates are tested in
// scripts/post-dates.test.mjs.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { getPageMetadata, homeTitle, personId, siteDescription, siteTagline, siteUrl } from '../src/lib/pageMetadata.mjs'
import { person } from '../src/lib/person.mjs'
import { loadPosts, loadPostsWithModified } from './lib/site.mjs'

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')
const run = (script) => execFileSync(process.execPath, [fileURLToPath(new URL(script, import.meta.url))])
const unescape = (value) => value
  .replaceAll('&quot;', '"').replaceAll('&apos;', "'").replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&amp;', '&')
const posts = await loadPosts()

function nodesOf(value, found = []) {
  if (Array.isArray(value)) for (const item of value) nodesOf(item, found)
  else if (value && typeof value === 'object') {
    found.push(value)
    for (const item of Object.values(value)) nodesOf(item, found)
  }
  return found
}

test('SEO-2: the home title names the topics in 60 characters or fewer', () => {
  const { title } = getPageMetadata('home')
  assert.equal(title, homeTitle)
  assert.ok(title.length <= 60, `${title.length} characters`)
  for (const term of ['Jorgeasaurus', 'PowerShell', 'Intune', 'Microsoft Graph']) {
    assert.ok(title.includes(term), `title lacks ${term}`)
    assert.ok(term === 'Jorgeasaurus' || siteTagline.includes(term), `tagline lacks ${term}`)
  }
})

test('SEO-2: the home meta, Open Graph and Twitter descriptions are the RSS channel description', () => {
  run('./generate-rss.mjs')
  const channel = read('../public/rss.xml').match(/<channel>[\s\S]*?<description>([^<]*)<\/description>/u)?.[1]
  assert.equal(unescape(channel), siteDescription)
  const { meta } = getPageMetadata('home')
  for (const key of ['description', 'og:description', 'twitter:description']) {
    const tag = meta.find((entry) => (entry.name ?? entry.property) === key)
    assert.equal(tag?.content, siteDescription, key)
  }
})

test('SEO-2: index.html carries the same head as the home page metadata', () => {
  const html = read('../index.html')
  const expected = getPageMetadata('home')
  assert.equal(unescape(html.match(/<title>(.*?)<\/title>/u)?.[1]), expected.title)
  const found = new Map([...html.matchAll(/<meta (name|property)="([^"]+)" content="([^"]*)"/gu)]
    .map(([, , key, content]) => [key, unescape(content)]))
  for (const entry of expected.meta) {
    const key = entry.name ?? entry.property
    assert.equal(found.get(key), entry.content, key)
  }
  assert.equal(html.match(/<link rel="canonical" href="([^"]+)"/u)?.[1], expected.canonical)
  const json = html.match(/<script type="application\/ld\+json" id="ld-graph">([\s\S]*?)<\/script>/u)?.[1]
  assert.deepEqual(JSON.parse(json), expected.jsonLd)
  assert.equal(found.get('author'), person.name)
})

test('SCH-1: every page kind has one Person node, and everything else points at it', () => {
  const [post] = posts
  const graphs = [
    ['home', getPageMetadata('home')],
    ['about', getPageMetadata('about')],
    ['projects', getPageMetadata('projects')],
    ['post', getPageMetadata('post', { post })],
  ]
  for (const [kind, { jsonLd, meta }] of graphs) {
    const nodes = nodesOf(jsonLd)
    const people = nodes.filter((node) => node['@type'] === 'Person')
    assert.equal(people.length, 1, kind)
    const [node] = people
    assert.equal(node['@id'], `${siteUrl}/#person`)
    assert.equal(node['@id'], personId)
    assert.equal(node.name, 'Jorge Suarez')
    assert.equal(node.name, person.name)
    assert.equal(node.alternateName, 'Jorgeasaurus')
    assert.equal(node.image, `${siteUrl}/images/me.jpeg`)
    assert.ok(node.jobTitle && node.description)
    assert.deepEqual(node.knowsAbout.map((topic) => topic.toLowerCase()),
      ['powershell', 'microsoft intune', 'microsoft graph', 'endpoint management'])
    for (const host of ['github.com', 'www.linkedin.com', 'www.youtube.com']) {
      assert.ok(node.sameAs.some((url) => new URL(url).host === host), `${kind}: sameAs lacks ${host}`)
    }
    // The X profile of the handle each page names in twitter:site.
    assert.equal(meta.find(({ name }) => name === 'twitter:site').content, '@jorgeasaurus', kind)
    assert.ok(node.sameAs.includes('https://x.com/jorgeasaurus'), `${kind}: sameAs lacks the X profile`)
    for (const other of nodes) {
      for (const key of ['author', 'publisher']) {
        if (key in other) assert.deepEqual(other[key], { '@id': personId }, `${kind} ${other['@type']} ${key}`)
      }
    }
  }
  const article = nodesOf(getPageMetadata('post', { post }).jsonLd).find((node) => node['@type'] === 'Article')
  assert.deepEqual(article.author, { '@id': personId })
  assert.deepEqual(article.publisher, { '@id': personId })
})

test('SCH-1: the author details are the ones the About page shows', () => {
  const about = read('../src/pages/About.tsx')
  for (const use of ['{person.name}', '{person.description}', '{person.siteNote}', 'person.credentialUrl', 'person.image.src']) {
    assert.ok(about.includes(use), `About.tsx does not render ${use}`)
  }
  assert.ok(person.description.startsWith(person.jobTitle))
  assert.ok(person.description.includes(person.credential))
})

test('SCH-3: /about is a ProfilePage about the person; /projects is a CollectionPage', () => {
  const page = (kind) => getPageMetadata(kind).jsonLd['@graph'].find((node) => node['@id'] === `${siteUrl}/${kind}`)
  assert.equal(page('about')['@type'], 'ProfilePage')
  assert.deepEqual(page('about').mainEntity, { '@id': personId })
  assert.equal(page('projects')['@type'], 'CollectionPage')
  assert.equal(getPageMetadata('home').jsonLd['@graph'].find((node) => node['@id'] === `${siteUrl}/`)['@type'], 'WebPage')
})

test('SCH-4: Article dateModified, article:modified_time and sitemap lastmod are the same day', async () => {
  run('./generate-sitemap.mjs')
  const sitemap = read('../public/sitemap.xml')
  let later = 0
  for (const post of await loadPostsWithModified()) {
    const { jsonLd, meta } = getPageMetadata('post', { post, modified: post.modified })
    const article = jsonLd['@graph'].find((node) => node['@type'] === 'Article')
    assert.equal(article.datePublished, post.date)
    assert.equal(article.dateModified, post.modified)
    assert.ok(article.dateModified >= article.datePublished, post.slug)
    const lastmod = sitemap.match(new RegExp(`<loc>${siteUrl}/${post.slug}</loc>\\s*<lastmod>([^<]+)</lastmod>`, 'u'))?.[1]
    // A noindex post is not in the sitemap (CON-2, scripts/audit-phase-5.test.mjs).
    assert.equal(lastmod, post.noindex ? undefined : post.modified, `${post.slug}: sitemap lastmod`)
    const modifiedTime = meta.find((entry) => entry.property === 'article:modified_time')?.content
    assert.equal(modifiedTime, post.modified === post.date ? undefined : post.modified)
    if (post.modified !== post.date) later += 1
  }
  // Dates are not bumped across the board: most posts have never been revised.
  assert.ok(later < posts.length / 2, `${later} of ${posts.length} posts carry a later date`)
})
