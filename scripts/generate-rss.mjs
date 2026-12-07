import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { comparePostDatesDesc, formatPostRssDate } from '../src/lib/postDates.mjs'
import { escapeXml, loadPosts, siteDescription, siteUrl } from './lib/site.mjs'

const __dirname = dirname(fileURLToPath(import.meta.url))
const rootDir = resolve(__dirname, '..')
const outputPath = resolve(rootDir, 'public/rss.xml')
// Keep published item IDs stable when the canonical hostname changes.
const itemIdPrefix = 'https://jorgeasaur.us'
const feedTitle = 'Jorgeasaurus'
// The same line as the home page's meta descriptions (SEO-2).
const feedDescription = siteDescription

export function buildRss(posts) {
  const sortedPosts = [...posts].sort(comparePostDatesDesc)
  const latestPost = sortedPosts[0]
  const lastBuildDate = latestPost
    ? formatPostRssDate(latestPost.date)
    : new Date().toUTCString()

  // A post marked noindex stays out of the feed (CON-2).
  const items = sortedPosts
    .filter((post) => !post.noindex)
    .map((post) => {
      const url = `${siteUrl}/${post.slug}`
      const categories = (post.tags ?? [])
        .map((tag) => `      <category>${escapeXml(tag)}</category>`)
        .join('\n')

      return `    <item>
      <title>${escapeXml(post.title)}</title>
      <link>${escapeXml(url)}</link>
      <guid isPermaLink="false">${escapeXml(`${itemIdPrefix}/${post.slug}`)}</guid>
      <pubDate>${formatPostRssDate(post.date)}</pubDate>
      <description>${escapeXml(post.description)}</description>
${categories}
    </item>`
    })
    .join('\n')

  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${escapeXml(feedTitle)}</title>
    <link>${escapeXml(siteUrl)}</link>
    <atom:link href="${escapeXml(siteUrl)}/rss.xml" rel="self" type="application/rss+xml" />
    <description>${escapeXml(feedDescription)}</description>
    <language>en-us</language>
    <lastBuildDate>${lastBuildDate}</lastBuildDate>
${items}
  </channel>
</rss>
`
}

async function main() {
  const posts = await loadPosts()
  await mkdir(dirname(outputPath), { recursive: true })
  await writeFile(outputPath, buildRss(posts), 'utf8')
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) await main()
