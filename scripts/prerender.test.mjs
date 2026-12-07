// The HTML each sitemap URL serves before any script runs (SEO-1). Runs at
// the end of `npm run build`, over the pages written to dist/.
//
// For each sitemap URL: the page has exactly one <h1> and is canonical to
// itself. A post's HTML holds its first paragraph and every internal link in
// its source (an in-page link by the id of the heading it names), read from
// the MDX rather than from the render; with two headings or more it holds its
// outline, each h2 and h3 by the id the outline links to. A topic hub's HTML
// (SEO-3) holds its name, its intro and a link to each of its posts; so do
// the hubs left out of the sitemap, which are noindex. /topics (CRO-4) links
// to every hub. A post left out of the sitemap (CON-2) is still built, with
// its heading and first paragraph, and is noindex; with no such post now, a
// flagged copy of a real one stands in for its head.

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { compile } from '@mdx-js/mdx'
import remarkFrontmatter from 'remark-frontmatter'
import remarkGfm from 'remark-gfm'
import { getPageMetadata, siteUrl } from '../src/lib/pageMetadata.mjs'
import { buildTopics } from '../src/lib/topics.mjs'
import { headingIds, resolveAnchor } from '../src/lib/anchors.mjs'
import { readAnchors } from './lib/mdx-anchors.mjs'
import { escapeXml, loadPosts } from './lib/site.mjs'

const dist = new URL('../dist/', import.meta.url)
const sitemap = readFileSync(new URL('sitemap.xml', dist), 'utf8')
const urls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/gu)].map(([, loc]) => loc)
const allPosts = await loadPosts()
const posts = new Map(allPosts.map((post) => [`${siteUrl}/${post.slug}`, post]))
const topics = buildTopics(allPosts)

function builtPage(url) {
  const path = url.slice(siteUrl.length + 1)
  return readFileSync(new URL(path ? `${path}/index.html` : 'index.html', dist), 'utf8')
}

const entities = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }
// The text a reader sees in the page's body: no tags, entities decoded.
function bodyText(html) {
  return html
    .slice(html.indexOf('<body'))
    .replace(/<script[\s\S]*?<\/script>/gu, ' ')
    .replace(/<!--[\s\S]*?-->/gu, '')
    .replace(/<[^>]+>/gu, '')
    .replace(/&(?:#x([\da-f]+)|#(\d+)|(\w+));/giu, (entity, hex, decimal, name) =>
      hex ? String.fromCodePoint(Number.parseInt(hex, 16))
        : decimal ? String.fromCodePoint(Number(decimal))
          : entities[name] ?? entity)
    .replace(/\s+/gu, ' ')
}

function textOf(node) {
  if (node.type === 'text') return node.value
  return (node.children ?? []).map(textOf).join('')
}

// A post's first paragraph and its links to this site, from the tree MDX
// renders.
async function readSource(slug) {
  const source = readFileSync(new URL(`../src/content/${slug}.mdx`, import.meta.url), 'utf8')
  let firstParagraph
  const links = []
  const collect = () => (tree) => {
    const walk = (node) => {
      if (node.type === 'element' && node.tagName === 'p' && firstParagraph === undefined) {
        const text = textOf(node).replace(/\s+/gu, ' ').trim()
        if (text) firstParagraph = text
      }
      const href = node.type === 'element' && node.tagName === 'a' ? node.properties?.href : undefined
      if (typeof href === 'string' && /^(?:\/|#|https:\/\/www\.jorgeasaur\.us\/)/u.test(href)) links.push(href)
      for (const child of node.children ?? []) walk(child)
    }
    walk(tree)
  }
  await compile(source, { remarkPlugins: [remarkFrontmatter, remarkGfm], rehypePlugins: [collect] })
  return { firstParagraph, links }
}

function assertHub(html, topic) {
  const text = bodyText(html)
  assert.ok(text.includes(topic.label), `hub name: ${topic.label}`)
  assert.ok(text.includes(topic.intro), 'hub intro')
  assert.ok(topic.posts.length > 0, 'hub posts')
  for (const post of topic.posts) assert.ok(html.includes(`href="/${post.slug}"`), `link to /${post.slug}`)
}

test('the posts left out of the sitemap are built, noindex, with their text', async () => {
  // Each post is in the sitemap (and checked below) unless it is noindex.
  for (const post of allPosts) assert.equal(urls.includes(`${siteUrl}/${post.slug}`), !post.noindex, post.slug)
  // No post is marked noindex now (CON-2), so one stands in for the head
  // the build gives such a post: a real post, flagged.
  const flagged = { ...allPosts[0], noindex: true }
  const head = getPageMetadata('post', { post: flagged })
  assert.equal(head.meta.find(({ name }) => name === 'robots').content, 'noindex,follow')
  assert.equal(head.canonical, `${siteUrl}/${flagged.slug}`)
  for (const post of allPosts.filter((candidate) => candidate.noindex)) {
    const url = `${siteUrl}/${post.slug}`
    const html = builtPage(url)
    assert.equal(html.match(/<h1\b/gu)?.length ?? 0, 1, `${url}: <h1> elements`)
    assert.match(html, /<meta name="robots" content="noindex,follow"/u, url)
    assert.deepEqual([...html.matchAll(/<link rel="canonical" href="([^"]*)"/gu)].map(([, href]) => href), [url], `${url}: canonical`)
    const { firstParagraph } = await readSource(post.slug)
    assert.ok(bodyText(html).includes(firstParagraph), `${url}: first paragraph`)
  }
})

test('the hubs left out of the sitemap are built, noindex, with their posts', () => {
  const unlisted = topics.filter((topic) => !topic.indexed)
  assert.ok(unlisted.length > 0)
  for (const topic of unlisted) {
    const url = `${siteUrl}${topic.path}`
    assert.equal(urls.includes(url), false, url)
    const html = builtPage(url)
    assert.equal(html.match(/<h1\b/gu)?.length ?? 0, 1, `${url}: <h1> elements`)
    assert.match(html, /<meta name="robots" content="noindex,follow"/u, url)
    assert.deepEqual([...html.matchAll(/<link rel="canonical" href="([^"]*)"/gu)].map(([, href]) => href), [url], `${url}: canonical`)
    assertHub(html, topic)
  }
})

for (const url of urls) {
  test(`built HTML: ${url}`, async () => {
    const html = builtPage(url)
    assert.equal(html.match(/<h1\b/gu)?.length ?? 0, 1, '<h1> elements')
    const canonical = [...html.matchAll(/<link rel="canonical" href="([^"]*)"/gu)].map(([, href]) => href)
    assert.deepEqual(canonical, [url], 'canonical')

    const topic = topics.find((candidate) => `${siteUrl}${candidate.path}` === url)
    if (topic) {
      assert.equal(topic.indexed, true, 'only indexed hubs are in the sitemap')
      assertHub(html, topic)
    }
    if (url === `${siteUrl}/topics`) {
      for (const { path } of topics) assert.ok(html.includes(`href="${path}"`), `link to ${path}`)
    }
    const post = posts.get(url)
    if (!post) return
    const { firstParagraph, links } = await readSource(post.slug)
    assert.ok(firstParagraph, 'the post has a paragraph')
    assert.ok(bodyText(html).includes(firstParagraph), `first paragraph: ${firstParagraph.slice(0, 80)}`)
    const { headings } = await readAnchors(readFileSync(new URL(`../src/content/${post.slug}.mdx`, import.meta.url), 'utf8'))
    const ids = headingIds(headings)
    // An in-page link names its heading's id, in whichever slug style it was written.
    const built = (href) => href.startsWith('#') ? `#${resolveAnchor(decodeURIComponent(href.slice(1)), ids) ?? href.slice(1)}` : href
    for (const href of links) {
      assert.ok(html.includes(`href="${escapeXml(built(href)).replaceAll('&apos;', '&#x27;')}"`), `link to ${href}`)
    }
    assert.equal(html.includes('<nav class="wayfinder" aria-label="On this page">'), ids.length >= 2, 'outline')
    if (ids.length < 2) return
    for (const id of ids) {
      assert.match(html, new RegExp(`<h[23] id="${id}"`, 'u'), `heading #${id}`)
      assert.ok(html.includes(`href="#${id}"`), `outline link to #${id}`)
    }
  })
}
