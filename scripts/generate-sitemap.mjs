import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { comparePostDatesDesc, formatPostDateIso } from '../src/lib/postDates.mjs'
import { buildTopics } from '../src/lib/topics.mjs'
import { escapeXml, loadPostsWithModified, siteUrl } from './lib/site.mjs'

const __dirname = dirname(fileURLToPath(import.meta.url))
const rootDir = resolve(__dirname, '..')
const outputPath = resolve(rootDir, 'public/sitemap.xml')

// The day each page's text last changed (SEO-5); change it with the page.
// /about is src/pages/About.tsx and src/lib/person.mjs (its last visible
// change added the YouTube link); /projects is src/pages/Projects.tsx (the
// two cards hidden for CRO-1).
const pageUpdated = { about: '2026-10-23', projects: '2026-12-06' }

export function buildSitemap(posts) {
  const sortedPosts = [...posts].sort(comparePostDatesDesc)
  const latestDate = sortedPosts[0]
    ? formatPostDateIso(sortedPosts[0].date)
    : new Date().toISOString().slice(0, 10)

  const entries = [
    `  <url>
    <loc>${siteUrl}/</loc>
    <lastmod>${latestDate}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>1.0</priority>
  </url>`,
    `  <url>
    <loc>${siteUrl}/about</loc>
    <lastmod>${pageUpdated.about}</lastmod>
    <changefreq>yearly</changefreq>
    <priority>0.5</priority>
  </url>`,
    `  <url>
    <loc>${siteUrl}/projects</loc>
    <lastmod>${pageUpdated.projects}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.6</priority>
  </url>`,
    // The list of hubs (CRO-4) and the hubs search engines index (SEO-3); a
    // hub last changed when its newest post was published.
    `  <url>
    <loc>${siteUrl}/topics</loc>
    <lastmod>${latestDate}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.6</priority>
  </url>`,
    ...buildTopics(posts).filter((topic) => topic.indexed).map((topic) => `  <url>
    <loc>${escapeXml(`${siteUrl}${topic.path}`)}</loc>
    <lastmod>${formatPostDateIso(topic.posts[0].date)}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.6</priority>
  </url>`),
    // A post marked noindex is served but not listed (CON-2).
    ...sortedPosts.filter((post) => !post.noindex).map((post) => `  <url>
    <loc>${escapeXml(`${siteUrl}/${post.slug}`)}</loc>
    <lastmod>${formatPostDateIso(post.modified)}</lastmod>
    <changefreq>yearly</changefreq>
    <priority>0.8</priority>
  </url>`),
  ].join('\n')

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries}
</urlset>
`
}

// A post's <lastmod> is the day it last changed (SCH-4).
async function main() {
  const posts = await loadPostsWithModified()
  await mkdir(dirname(outputPath), { recursive: true })
  await writeFile(outputPath, buildSitemap(posts), 'utf8')
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) await main()
