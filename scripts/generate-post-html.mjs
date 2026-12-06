import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { escapeXml, loadPostsWithModified } from './lib/site.mjs'
import { getPageMetadata, serializeJsonLd } from '../src/lib/pageMetadata.mjs'
import { buildTopics } from '../src/lib/topics.mjs'

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const distDir = resolve(rootDir, 'dist')
const indexPath = resolve(distDir, 'index.html')

function applyHead(template, metadata) {
  const html = template
    .replace(/<title>.*?<\/title>/u, () => `<title>${escapeXml(metadata.title)}</title>`)
    .replace(/\s*<meta\b[^>]*>/gu, (tag) =>
      /\b(?:name|property)="(?:description|robots|og:[^"]+|twitter:[^"]+|article:[^"]+)"/u.test(tag) ? '' : tag
    )
    .replace(/\s*<link rel="canonical" href="[^"]*"\s*\/?>/gu, '')
    .replace(/\s*<script type="application\/ld\+json" id="ld-graph">[\s\S]*?<\/script>/gu, '')

  const tags = metadata.meta.map((attributes) =>
    `<meta ${Object.entries(attributes).map(([key, value]) => `${key}="${escapeXml(value)}"`).join(' ')} />`
  )
  if (metadata.canonical) tags.push(`<link rel="canonical" href="${escapeXml(metadata.canonical)}" />`)
  if (metadata.jsonLd) {
    const json = serializeJsonLd(metadata.jsonLd)
    tags.push(`<script type="application/ld+json" id="ld-graph">${json}</script>`)
  }
  for (const href of metadata.modulePreloads ?? []) {
    tags.push(`<link rel="modulepreload" crossorigin href="${escapeXml(href)}" />`)
  }
  return html.replace('</head>', () => `    ${tags.join('\n    ')}\n  </head>`)
}

// The chunks a page needs beyond the main script (its route, and for a post
// its content), from Vite's manifest, so the browser fetches them alongside
// the main script instead of after it has run (SPD-4).
const manifestDir = resolve(distDir, '.vite')
const manifest = JSON.parse(await readFile(resolve(manifestDir, 'manifest.json'), 'utf8'))
function chunkFiles(source, seen) {
  const chunk = manifest[source]
  if (!chunk) throw new Error(`No chunk for ${source} in the Vite manifest`)
  if (seen.has(chunk.file)) return seen
  seen.add(chunk.file)
  for (const imported of chunk.imports ?? []) chunkFiles(imported, seen)
  return seen
}

// The main script and what it imports are already in the template.
const entrySource = Object.keys(manifest).find((source) => manifest[source].isEntry)
const inTemplate = chunkFiles(entrySource, new Set())

const modulePreloads = (...sources) => {
  const files = new Set()
  for (const source of sources) chunkFiles(source, files)
  return [...files].filter((file) => !inTemplate.has(file)).map((file) => `/${file}`)
}

// Pages with a chunk of their own (src/routes.ts).
const routeSources = {
  about: ['src/pages/About.tsx'],
  projects: ['src/pages/Projects.tsx'],
}

const [template, posts] = await Promise.all([readFile(indexPath, 'utf8'), loadPostsWithModified()])
const pages = [
  { path: 'index.html', metadata: getPageMetadata('home') },
  ...['about', 'projects', 'social-card'].map((kind) => ({
    path: `${kind}/index.html`,
    metadata: { ...getPageMetadata(kind), modulePreloads: modulePreloads(...(routeSources[kind] ?? [])) },
  })),
  ...posts.map((post) => ({
    path: `${post.slug}/index.html`,
    metadata: {
      ...getPageMetadata('post', { post, modified: post.modified }),
      modulePreloads: modulePreloads('src/pages/Post.tsx', `src/content/${post.slug}.mdx`),
    },
  })),
  // Every topic hub, indexed or not, so each tag link has a page (SEO-3).
  ...buildTopics(posts).map((topic) => ({
    path: `${topic.path.slice(1)}/index.html`,
    metadata: getPageMetadata('topic', { topic }),
  })),
  { path: '404.html', metadata: getPageMetadata('not-found') },
]
await Promise.all(pages.map(async ({ path, metadata }) => {
  const outputPath = resolve(distDir, path)
  await mkdir(dirname(outputPath), { recursive: true })
  await writeFile(outputPath, applyHead(template, metadata), 'utf8')
}))
await rm(manifestDir, { recursive: true })
