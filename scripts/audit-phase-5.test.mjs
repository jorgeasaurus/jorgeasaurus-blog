// Audit phase 5, over the sources and the pages the build wrote to dist/:
// noindex posts (CON-2), title and description lengths (SEO-4), the
// sitemap's dates and each page's link-preview card (SEO-5), each page's
// landmarks (A11Y-3), the newsletter signups (CRO-3), and each post's
// YouTube links (CRO-2). Runs at the end of `npm run build`.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'
import { descriptionLimit, getPageMetadata, lengthWarnings, postCardImage, siteCardImage, siteName, siteUrl, titleLimit } from '../src/lib/pageMetadata.mjs'
import { youtubeChannel, youtubeLinkFrom } from '../src/lib/youtube.mjs'
import { buildRss } from './generate-rss.mjs'
import { buildSitemap } from './generate-sitemap.mjs'
import { loadPosts, loadPostsWithModified } from './lib/site.mjs'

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

test('CON-2: /hello-world is deleted: no entry, no source, no page or card built for it', () => {
  assert.equal(posts.some((post) => post.slug === 'hello-world'), false)
  for (const path of ['../src/content/hello-world.mdx', `../public${postCardImage('hello-world').src}`, '../dist/hello-world/index.html']) {
    assert.equal(existsSync(new URL(path, import.meta.url)), false, path)
  }
  assert.equal(read('../public/sitemap.xml').includes('/hello-world'), false)
  assert.equal(read('../public/rss.xml').includes('/hello-world'), false)
})

test('CON-2: a post marked noindex is served noindex and left out of the sitemap and the feed', async () => {
  // No post is marked noindex now, so one stands in: a real post, flagged.
  const withModified = await loadPostsWithModified()
  const flagged = withModified.map((post, index) => index === 1 ? { ...post, noindex: true } : post)
  const sitemap = buildSitemap(flagged)
  const rss = buildRss(flagged)
  for (const post of flagged) {
    const url = `${siteUrl}/${post.slug}`
    const listed = !post.noindex
    assert.equal(sitemap.includes(`<loc>${url}</loc>`), listed, `sitemap: ${url}`)
    assert.equal(rss.includes(`<link>${url}</link>`), listed, `rss: ${url}`)
    const { meta, canonical } = getPageMetadata('post', { post })
    assert.equal(meta.find(({ name }) => name === 'robots').content, listed ? 'index,follow' : 'noindex,follow', `robots: ${url}`)
    assert.equal(canonical, url, `canonical: ${url}`)
  }
  assert.equal(flagged.filter((post) => post.noindex).length, 1)
})

test('CON-2: every post is listed in the sitemap and the feed, and its built page says index unless it is noindex', () => {
  run('./generate-sitemap.mjs')
  run('./generate-rss.mjs')
  const sitemap = read('../public/sitemap.xml')
  const rss = read('../public/rss.xml')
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
    if (title === own && posts.some((post) => file === `${post.slug}/index.html`)) dropped += 1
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
  // No post runs over now, so one stands in: a real post with a title and a
  // description one character over.
  const over = { ...posts[0], title: 'T'.repeat(titleLimit + 1), description: 'D'.repeat(descriptionLimit + 1) }
  assert.deepEqual(lengthWarnings(`/${over.slug}`, getPageMetadata('post', { post: over })), [
    `/${over.slug}: title is 61 characters (limit 60): ${over.title}`,
    `/${over.slug}: description is 161 characters (limit 160): ${over.description}`,
  ])
  // The other pages' titles and descriptions fit.
  for (const kind of ['home', 'about', 'projects', 'topics']) assert.deepEqual([...lengthWarnings(kind, getPageMetadata(kind))], [], kind)
  // The build runs on: generate-post-html.mjs prints the warnings and exits 0
  // (its output is in the build log); here, the script does not exit on them.
  assert.doesNotMatch(read('./generate-post-html.mjs'), /process\.exit|exitCode/u)
})

test('SEO-5: every sitemap URL has a <lastmod>, /about and /projects included', () => {
  run('./generate-sitemap.mjs')
  const entries = [...read('../public/sitemap.xml').matchAll(/<url>([\s\S]*?)<\/url>/gu)].map(([, body]) => ({
    loc: body.match(/<loc>([^<]+)<\/loc>/u)?.[1],
    lastmod: body.match(/<lastmod>([^<]+)<\/lastmod>/u)?.[1],
  }))
  const today = new Date().toISOString().slice(0, 10)
  for (const { loc, lastmod } of entries) {
    assert.match(lastmod ?? '', /^\d{4}-\d{2}-\d{2}$/u, `${loc}: lastmod`)
    assert.ok(lastmod <= today, `${loc}: ${lastmod} is in the future`)
  }
  for (const path of ['/about', '/projects']) assert.ok(entries.some(({ loc }) => loc === `${siteUrl}${path}`), path)
})

const metaContent = (html, key) => html.match(new RegExp(`<meta (?:name|property)="${key}" content="([^"]*)"`, 'u'))?.[1]

// The card a built page points at, read from dist/, against its meta tags.
async function assertCard(html, label) {
  const url = metaContent(html, 'og:image')
  assert.ok(url?.startsWith(`${siteUrl}/images/`), `${label}: og:image ${url}`)
  assert.equal(metaContent(html, 'og:image:secure_url'), url, `${label}: og:image:secure_url`)
  assert.equal(metaContent(html, 'twitter:image'), url, `${label}: twitter:image`)
  const file = new URL(`../dist${url.slice(siteUrl.length)}`, import.meta.url)
  const { width, height, format } = await sharp(fileURLToPath(file)).metadata()
  const { size } = statSync(file)
  assert.equal(metaContent(html, 'og:image:width'), String(width), `${label}: og:image:width`)
  assert.equal(metaContent(html, 'og:image:height'), String(height), `${label}: og:image:height`)
  assert.equal(metaContent(html, 'og:image:type'), `image/${format}`, `${label}: og:image:type`)
  return { path: url.slice(siteUrl.length), width, height, size }
}

test('SEO-5: each post without a card of its own points at its own 1200x630 card, well under 300 KB', async () => {
  const generated = posts.filter((post) => !post.socialImage)
  const seen = new Set()
  for (const post of posts) {
    const card = await assertCard(builtPage(`/${post.slug}`), post.slug)
    if (post.socialImage) {
      assert.equal(card.path, post.socialImage.src, post.slug)
      continue
    }
    assert.equal(card.path, postCardImage(post.slug).src, post.slug)
    assert.deepEqual([card.width, card.height], [1200, 630], post.slug)
    assert.ok(card.size < 150_000, `${post.slug}: ${card.size} bytes`)
    seen.add(card.path)
  }
  assert.equal(seen.size, generated.length, 'one card per post')
})

test('SEO-5: every post\'s social card, its own or generated, is under 300 KB', async () => {
  for (const post of posts) {
    const card = await assertCard(builtPage(`/${post.slug}`), post.slug)
    assert.ok(card.size < 300_000, `${post.slug}: ${card.path} is ${card.size} bytes`)
  }
})

test('SEO-5: every other page points at the compressed site card', async () => {
  for (const file of builtFiles().filter((file) => !posts.some((post) => file === `${post.slug}/index.html`))) {
    const card = await assertCard(read(`../dist/${file}`), file)
    assert.equal(card.path, siteCardImage.src, file)
    assert.deepEqual([card.width, card.height], [1200, 630], file)
    assert.ok(card.size < 100_000, `${file}: ${card.size} bytes`)
  }
  assert.match(read('../index.html'), new RegExp(`<meta property="og:image" content="${siteUrl}${siteCardImage.src}" />`, 'u'))
})

// The cards are the listing's field round the text, which sits on the page's
// tone: most of a card is that tone (--deep-forest), and the field shows in
// its full green (--sprout). A photograph has neither.
test('SEO-5: every generated card is the field on the page\'s tone, not a photograph', async () => {
  const near = (pixel, [red, green, blue], tolerance) =>
    Math.abs(pixel[0] - red) <= tolerance && Math.abs(pixel[1] - green) <= tolerance && Math.abs(pixel[2] - blue) <= tolerance
  const files = [siteCardImage.src, ...posts.filter((post) => !post.socialImage).map((post) => postCardImage(post.slug).src)]
  for (const file of files) {
    const { data, info } = await sharp(fileURLToPath(new URL(`../public${file}`, import.meta.url))).removeAlpha().raw().toBuffer({ resolveWithObject: true })
    let tone = 0
    let ink = 0
    for (let index = 0; index < data.length; index += 3) {
      const pixel = data.subarray(index, index + 3)
      if (near(pixel, [4, 8, 6], 6)) tone += 1
      if (near(pixel, [157, 240, 182], 16)) ink += 1
    }
    const pixels = info.width * info.height
    assert.ok(tone / pixels > 0.5, `${file}: ${(100 * tone / pixels).toFixed(1)}% on the page's tone`)
    assert.ok(ink / pixels > 0.002, `${file}: ${(100 * ink / pixels).toFixed(2)}% in the field's green`)
  }
})

test('SEO-5: the cards are served with the image cache rule and allowed by the CSP', () => {
  const { headers } = JSON.parse(read('../vercel.json'))
  // Vercel's sources here are path patterns: (.*) matches any rest of the path.
  const matching = (path) => headers.filter(({ source }) => new RegExp(`^${source}$`, 'u').test(path))
  for (const path of [siteCardImage.src, postCardImage('powershell-command-to-module').src]) {
    const rules = matching(path).flatMap(({ headers: list }) => list)
    assert.equal(rules.find(({ key }) => key === 'Cache-Control')?.value, 'public, max-age=2592000', path)
    const policy = rules.find(({ key }) => key === 'Content-Security-Policy')?.value ?? ''
    assert.match(policy, /img-src 'self'/u, path)
  }
})

test('A11Y-3: each page opens with a skip link to <main id="main">; the header and footer sit beside main; each nav is named', () => {
  const pages = builtFiles().filter((file) => file !== 'social-card/index.html')
  assert.ok(pages.length > posts.length)
  for (const file of pages) {
    const html = read(`../dist/${file}`)
    const body = html.slice(html.indexOf('<div id="root"'))
    const firstStop = body.match(/<(?:a|button|input|select|textarea|summary)\b[^>]*>/u)?.[0]
    assert.equal(firstStop, '<a class="skip-link" href="#main">', `${file}: first focusable element`)
    assert.equal(body.match(/<main\b/gu)?.length, 1, `${file}: one <main>`)
    assert.match(body, /<main id="main" class="page-main" tabindex="-1">/u, `${file}: <main id="main">`)
    const [mainStart, mainEnd] = [body.indexOf('<main'), body.indexOf('</main>')]
    const header = body.indexOf('<header class="site-header"><nav class="topbar')
    const footer = body.indexOf('<footer class="site-footer">')
    assert.ok(header > -1 && header < mainStart, `${file}: the site header precedes <main>`)
    assert.ok(footer > mainEnd, `${file}: the footer follows <main>`)
    assert.equal(body.match(/<footer\b/gu)?.length, 1, `${file}: one <footer>`)
    const labels = [...body.matchAll(/<nav\b[^>]*>/gu)].map(([tag]) => tag.match(/aria-label="([^"]+)"/u)?.[1])
    assert.ok(labels.length > 0 && labels.every(Boolean), `${file}: every <nav> is named`)
    assert.equal(new Set(labels).size, labels.length, `${file}: nav names ${labels.join(', ')}`)
  }
})

const expectations = 'No spam. Just new posts when they ship.'

test('CRO-3: every signup says what a subscriber gets, under "Get new field notes", and the email field reads it', () => {
  for (const path of ['/', ...posts.map((post) => `/${post.slug}`)]) {
    const html = builtPage(path)
    const notes = [...html.matchAll(/<h2 id="[^"]+-heading">Get new field notes<\/h2><p id="([^"]+)" class="newsletter-signup__note">([^<]*)<\/p>/gu)]
    assert.deepEqual(notes.map(([, , text]) => text), [expectations], `${path}: the line under the heading`)
    const [[, noteId]] = notes
    assert.match(html, new RegExp(`aria-describedby="${noteId} `, 'u'), `${path}: the email field is described by the line`)
  }
})

test('CRO-3: a post opens with its body: the one signup follows the article, and the tags close it', () => {
  for (const post of posts) {
    const html = builtPage(`/${post.slug}`)
    const headerStart = html.indexOf('<header class="post__header">')
    assert.ok(headerStart > 0, `${post.slug}: the article has a header`)
    const header = html.slice(headerStart, html.indexOf('</header>', headerStart))
    const body = html.indexOf('<div class="post-content">')
    const forms = [...html.matchAll(/<form class="newsletter-signup__form" method="dialog">/gu)]
    assert.equal(forms.length, 1, `${post.slug}: signup forms`)
    assert.ok(body > 0 && forms[0].index > body, `${post.slug}: the signup comes after the body`)
    assert.doesNotMatch(header, /aria-label="Tags"/u, `${post.slug}: no tags in the header`)
    if (!post.tags?.length) continue
    const tags = html.indexOf('aria-label="Tags"')
    assert.ok(tags > body && tags < html.indexOf('class="author-card'), `${post.slug}: the tags sit between the body and the author`)
  }
})

const walkthrough = /Watch the walkthrough: \[[^\]]+\]\((https:\/\/[^)\s]+)\)/u

test('CRO-2: a post has a video exactly when its text links its own walkthrough, and it is that URL verbatim', (t) => {
  const withVideo = []
  for (const post of posts) {
    const linked = read(`../src/content/${post.slug}.mdx`).match(walkthrough)?.[1]
    assert.equal(post.video, linked, post.slug)
    if (post.video) withVideo.push(post.slug)
  }
  assert.ok(withVideo.length > 0)
  t.diagnostic(`posts with a video: ${withVideo.join(', ')}`)
})

test('CRO-2: each post ends with its YouTube links, offers its walkthrough at the top, and tags every YouTube link with its slug', () => {
  const youtubeHref = /<a\b[^>]*\bhref="(https?:\/\/(?:www\.|m\.)?(?:youtube\.com|youtu\.be)\/[^"]*)"[^>]*>/gu
  for (const post of posts) {
    const html = builtPage(`/${post.slug}`)
    const tags = [...html.matchAll(youtubeHref)]
    assert.ok(tags.length >= 2, `${post.slug}: the channel at the end and in the footer`)
    for (const [, href] of tags) {
      const url = new URL(unescape(href))
      assert.deepEqual(
        ['utm_source', 'utm_medium', 'utm_campaign'].map((key) => url.searchParams.get(key)),
        ['jorgeasaur.us', 'blog', post.slug],
        `${post.slug}: ${href}`,
      )
    }

    const body = html.indexOf('<div class="post-content">')
    const endStart = html.indexOf('<div class="youtube-links">')
    assert.ok(body > -1 && endStart > body, `${post.slug}: the links follow the body`)
    const end = html.slice(endStart, html.indexOf('</div>', endStart))
    const endLinks = [...end.matchAll(/<a\b[^>]*href="([^"]*)"[^>]*>(.*?)<\/a>/gu)]
      .map(([tag, href, inner]) => {
        assert.match(tag, /target="_blank" rel="noopener noreferrer"/u, `${post.slug}: ${tag}`)
        return [unescape(href), inner.replace(/<svg[\s\S]*?<\/svg>/gu, '')]
      })
    const header = html.slice(html.indexOf('<header class="post__header">'), html.indexOf('</header>', html.indexOf('<header class="post__header">')))
    const watch = [...header.matchAll(/(<a\b[^>]*aria-label="Watch the walkthrough on YouTube"[^>]*>).*?<span>Watch<\/span><\/a>/gu)]
      .map(([, tag]) => {
        assert.match(tag, /target="_blank" rel="noopener noreferrer"/u, `${post.slug}: ${tag}`)
        return unescape(tag.match(/href="([^"]*)"/u)[1])
      })
    const channel = ['Subscribe on YouTube @jorgeasaurus', youtubeLinkFrom(post.slug, youtubeChannel)]
    if (post.video) {
      const video = youtubeLinkFrom(post.slug, post.video)
      assert.deepEqual(endLinks.map(([href, text]) => [text, href]), [['Watch the walkthrough', video], channel], post.slug)
      assert.deepEqual(watch, [video], `${post.slug}: Watch at the top`)
    } else {
      assert.deepEqual(endLinks.map(([href, text]) => [text, href]), [channel], post.slug)
      assert.deepEqual(watch, [], `${post.slug}: no Watch without a video`)
    }
  }
})
