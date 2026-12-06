// Audit phase 5, over the sources and the pages the build wrote to dist/:
// noindex posts (CON-2). Runs at the end of `npm run build`.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { siteUrl } from '../src/lib/pageMetadata.mjs'
import { loadPosts } from './lib/site.mjs'

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')
const run = (script) => execFileSync(process.execPath, [fileURLToPath(new URL(script, import.meta.url))])
const posts = await loadPosts()
const builtPage = (path) => read(`../dist${path === '/' ? '' : path}/index.html`)

test('CON-2: a noindex post is served noindex and left out of the sitemap and the feed', () => {
  run('./generate-sitemap.mjs')
  run('./generate-rss.mjs')
  const sitemap = read('../public/sitemap.xml')
  const rss = read('../public/rss.xml')
  const hidden = posts.filter((post) => post.noindex)
  assert.deepEqual([...hidden.map((post) => post.slug)], ['hello-world'])
  for (const post of posts) {
    const url = `${siteUrl}/${post.slug}`
    const listed = !post.noindex
    assert.equal(sitemap.includes(`<loc>${url}</loc>`), listed, `sitemap: ${url}`)
    assert.equal(rss.includes(`<link>${url}</link>`), listed, `rss: ${url}`)
    const html = builtPage(`/${post.slug}`)
    const robots = html.match(/<meta name="robots" content="([^"]*)"/u)?.[1]
    assert.equal(robots, listed ? 'index,follow' : 'noindex,follow', `robots: ${url}`)
    assert.deepEqual([...html.matchAll(/<link rel="canonical" href="([^"]*)"/gu)].map(([, href]) => href), [url], `canonical: ${url}`)
  }
})
