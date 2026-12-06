// Audit phase 5, over the sources and the pages the build wrote to dist/:
// noindex posts (CON-2) and title and description lengths (SEO-4). Runs at
// the end of `npm run build`.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { descriptionLimit, getPageMetadata, lengthWarnings, siteName, siteUrl, titleLimit } from '../src/lib/pageMetadata.mjs'
import { loadPosts } from './lib/site.mjs'

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')
const run = (script) => execFileSync(process.execPath, [fileURLToPath(new URL(script, import.meta.url))])
const posts = await loadPosts()
const builtPage = (path) => read(`../dist${path === '/' ? '' : path}/index.html`)
const distDir = fileURLToPath(new URL('../dist/', import.meta.url))
const unescape = (value) => value
  .replaceAll('&quot;', '"').replaceAll('&apos;', "'").replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&amp;', '&')

// Every page the build wrote, by its path in dist/.
function builtFiles(dir = distDir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) return entry.name === 'assets' ? [] : builtFiles(path)
    return entry.name.endsWith('.html') ? [relative(distDir, path)] : []
  })
}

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

test('SEO-4: a title keeps the site name only where both fit in 60 characters', () => {
  const files = builtFiles()
  assert.ok(files.length > posts.length)
  let dropped = 0
  for (const file of files) {
    const html = read(`../dist/${file}`)
    const title = unescape(html.match(/<title>([^<]*)<\/title>/u)?.[1] ?? '')
    const own = unescape(html.match(/<meta property="og:title" content="([^"]*)"/u)?.[1] ?? '')
    const withSiteName = `${own} | ${siteName}`
    if (file === 'index.html') assert.equal(title, own, file)
    else assert.equal(title, withSiteName.length <= titleLimit ? withSiteName : own, file)
    if (file !== 'index.html' && title === own) dropped += 1
  }
  // The posts whose title fits only without the site name, and those that
  // do not fit either way.
  const overlong = posts.filter((post) => `${post.title} | ${siteName}`.length > titleLimit)
  assert.equal(dropped, overlong.length)
})

test('SEO-4: the build warns of each title over 60 and each description over 160 characters', () => {
  const warned = posts.flatMap((post) => lengthWarnings(`/${post.slug}`, getPageMetadata('post', { post })))
  const titles = posts.filter((post) => post.title.length > titleLimit)
  const descriptions = posts.filter((post) => post.description.length > descriptionLimit)
  assert.equal(warned.length, titles.length + descriptions.length)
  for (const post of titles) assert.ok(warned.includes(`/${post.slug}: title is ${post.title.length} characters (limit 60): ${post.title}`), post.slug)
  for (const post of descriptions) {
    assert.ok(warned.some((line) => line.startsWith(`/${post.slug}: description is ${post.description.length} characters`)), post.slug)
  }
  // The other pages' titles and descriptions fit.
  for (const kind of ['home', 'about', 'projects', 'topics']) assert.deepEqual([...lengthWarnings(kind, getPageMetadata(kind))], [], kind)
  // The build runs on: generate-post-html.mjs prints the warnings and exits 0
  // (its output is in the build log); here, the script does not exit on them.
  assert.doesNotMatch(read('./generate-post-html.mjs'), /process\.exit|exitCode/u)
})

