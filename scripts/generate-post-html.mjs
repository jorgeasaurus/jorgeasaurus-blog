import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { escapeXml, loadPostsWithModified } from './lib/site.mjs'
import { getPageMetadata, lengthWarnings, serializeJsonLd } from '../src/lib/pageMetadata.mjs'
import { buildTopics } from '../src/lib/topics.mjs'

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), '..')
// The client build to write the pages into: dist, or the one named on the
// command line (the development build the hydration check loads).
const distDir = resolve(rootDir, process.argv[2] ?? 'dist')
const indexPath = resolve(distDir, 'index.html')
// The server build of the app (`vite build --ssr src/entry-server.tsx`).
const { render } = await import(pathToFileURL(resolve(rootDir, 'dist-ssr/entry-server.js')).href)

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

// The page's HTML in #root (SEO-1). `data-prerendered` names the route it was
// built for; main.tsx hydrates it only at that route. The not-found page is
// served for any unknown URL, so it names none and is always rendered afresh.
const emptyRoot = '<div id="root"></div>'
async function applyBody(template, route, renderPath = route) {
  if (template.split(emptyRoot).length !== 2) throw new Error(`The template needs exactly one ${emptyRoot}`)
  const body = await render(renderPath)
  const attribute = route ? ` data-prerendered="${escapeXml(route)}"` : ''
  return template.replace(emptyRoot, () => `<div id="root"${attribute}>${body}</div>`)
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
  topics: ['src/pages/Topics.tsx'],
}

const [template, posts] = await Promise.all([readFile(indexPath, 'utf8'), loadPostsWithModified()])
const pages = [
  { path: 'index.html', route: '/', metadata: { ...getPageMetadata('home'), modulePreloads: modulePreloads('src/pages/Home.tsx') } },
  ...['about', 'projects', 'topics', 'social-card'].map((kind) => ({
    path: `${kind}/index.html`,
    route: `/${kind}`,
    metadata: { ...getPageMetadata(kind), modulePreloads: modulePreloads(...(routeSources[kind] ?? [])) },
  })),
  ...posts.map((post) => ({
    path: `${post.slug}/index.html`,
    route: `/${post.slug}`,
    metadata: {
      ...getPageMetadata('post', { post, modified: post.modified }),
      modulePreloads: modulePreloads('src/pages/Post.tsx', 'src/pages/postContent.ts', `src/content/${post.slug}.mdx`),
    },
  })),
  // Every topic hub, indexed or not, so each tag link has a page (SEO-3).
  ...buildTopics(posts).map((topic) => ({
    path: `${topic.path.slice(1)}/index.html`,
    route: topic.path,
    metadata: { ...getPageMetadata('topic', { topic }), modulePreloads: modulePreloads('src/pages/Home.tsx') },
  })),
  // Rendered from a path only the catch-all route matches.
  { path: '404.html', route: null, renderPath: '/404/not-found', metadata: getPageMetadata('not-found') },
]
const warnings = []
for (const { path, route, renderPath, metadata } of pages) {
  const outputPath = resolve(distDir, path)
  await mkdir(dirname(outputPath), { recursive: true })
  await writeFile(outputPath, await applyBody(applyHead(template, metadata), route, renderPath), 'utf8')
  warnings.push(...lengthWarnings(route ?? `/${path}`, metadata))
}
await rm(manifestDir, { recursive: true })

// Titles and descriptions longer than a search result shows (SEO-4). They are
// the author's to shorten, so the build reports them and does not fail.
if (warnings.length > 0) {
  console.warn(`SEO-4: ${warnings.length} titles or descriptions are longer than search results show:`)
  for (const warning of warnings) console.warn(`  warning ${warning}`)
}
