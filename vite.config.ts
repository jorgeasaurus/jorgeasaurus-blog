import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import mdx from '@mdx-js/rollup'
import remarkGfm from 'remark-gfm'
import remarkFrontmatter from 'remark-frontmatter'
import rehypeHighlight from 'rehype-highlight'
import powershell from 'highlight.js/lib/languages/powershell'
import { optimizedSrc } from './src/lib/optimizedImage.mjs'
import { headingIds, resolveAnchor } from './src/lib/anchors.mjs'
import { previewBuiltPages } from './scripts/lib/preview-built-pages.mjs'
import { analyticsInitAsset } from './scripts/lib/analytics-init-asset.mjs'
import { themeInitAsset } from './scripts/lib/theme-init-asset.mjs'

interface MdxNode {
  type: string
  name?: string | null
  tagName?: string
  value?: string
  properties?: Record<string, unknown>
  attributes?: { type: string; name?: string; value?: unknown }[]
  children?: MdxNode[]
  data?: Record<string, unknown>
}

/* <img src> and <video poster> written as JSX in a post do not pass through
   the image component, so their paths are pointed at the optimized copy here
   (scripts/optimize-images.mjs writes it). */
function remarkOptimizedImages() {
  const rewrite = (node: MdxNode) => {
    const attribute = node.name === 'img' ? 'src' : node.name === 'video' ? 'poster' : undefined
    if (attribute && node.type.startsWith('mdxJsx')) {
      for (const entry of node.attributes ?? []) {
        if (entry.type === 'mdxJsxAttribute' && entry.name === attribute && typeof entry.value === 'string') {
          entry.value = optimizedSrc(entry.value)
        }
      }
    }
    node.children?.forEach(rewrite)
  }
  return rewrite
}

function textOf(node: MdxNode): string {
  return node.type === 'text' ? node.value ?? '' : (node.children ?? []).map(textOf).join('')
}

/* Each body cell of a table carries its column's heading in `data-label`:
   on a phone the table stacks into cards and shows the label over each
   value. Every part also gets its table role, so a screen reader still
   reads a table whatever `display` the phone's styles give it. */
function rehypeTableLabels() {
  const roles = new Map([['table', 'table'], ['thead', 'rowgroup'], ['tbody', 'rowgroup'], ['tr', 'row'], ['th', 'columnheader'], ['td', 'cell']])
  const elements = (node: MdxNode) => (node.children ?? []).filter((child) => child.type === 'element')
  const label = (table: MdxNode) => {
    const [head, ...body] = elements(table).flatMap(elements)
    const headings = elements(head).map((cell) => textOf(cell).replace(/\s+/g, ' ').trim())
    for (const row of body) {
      elements(row).forEach((cell, index) => {
        if (headings[index]) cell.properties = { ...cell.properties, dataLabel: headings[index] }
      })
    }
  }
  const walk = (node: MdxNode) => {
    const role = node.type === 'element' ? roles.get(node.tagName ?? '') : undefined
    if (role) node.properties = { ...node.properties, role }
    if (role === 'table') label(node)
    node.children?.forEach(walk)
  }
  return walk
}

/* A value as the JavaScript expression that builds it, for the ESM below. */
function expression(value: unknown): unknown {
  if (Array.isArray(value)) return { type: 'ArrayExpression', elements: value.map(expression) }
  if (value && typeof value === 'object') {
    return {
      type: 'ObjectExpression',
      properties: Object.entries(value).map(([key, item]) => ({
        type: 'Property', kind: 'init', method: false, shorthand: false, computed: false,
        key: { type: 'Identifier', name: key }, value: expression(item),
      })),
    }
  }
  return { type: 'Literal', value }
}

/* A post's h2 and h3 headings get the ids the reader's outline links to, its
   in-page links name those ids, and the post exports the outline
   (`{ id, text, level }[]`). So the outline and working in-page links are
   in the built page and in the first render, rather than set once the page
   is drawn (SEO-1). Ids come from src/lib/anchors.mjs, as the in-page link
   check reads them (scripts/lib/mdx-anchors.mjs). */
function rehypeOutline() {
  return (tree: MdxNode) => {
    const headings: { node: MdxNode; text: string; id?: string; level: 2 | 3 }[] = []
    const walk = (node: MdxNode) => {
      const name = node.type === 'element' ? node.tagName : node.type.startsWith('mdxJsx') ? node.name : null
      if (name === 'h2' || name === 'h3') {
        const own = node.type === 'element'
          ? node.properties?.id
          : node.attributes?.find((entry) => entry.type === 'mdxJsxAttribute' && entry.name === 'id')?.value
        headings.push({
          node,
          text: textOf(node).replace(/\s+/g, ' ').trim() || 'Section',
          id: typeof own === 'string' && own ? own : undefined,
          level: name === 'h3' ? 3 : 2,
        })
      }
      node.children?.forEach(walk)
    }
    walk(tree)
    const ids: string[] = headingIds(headings)
    headings.forEach(({ node }, index) => {
      if (node.type === 'element') {
        node.properties = { ...node.properties, id: ids[index] }
        return
      }
      const attributes = (node.attributes ?? []).filter((entry) => !(entry.type === 'mdxJsxAttribute' && entry.name === 'id'))
      node.attributes = [...attributes, { type: 'mdxJsxAttribute', name: 'id', value: ids[index] }]
    })
    const linkTo = (node: MdxNode) => {
      const name = node.type === 'element' ? node.tagName : node.type.startsWith('mdxJsx') ? node.name : null
      if (name === 'a') {
        const attribute = node.type === 'element'
          ? undefined
          : node.attributes?.find((entry) => entry.type === 'mdxJsxAttribute' && entry.name === 'href')
        const href = node.type === 'element' ? node.properties?.href : attribute?.value
        if (typeof href === 'string' && href.startsWith('#')) {
          let fragment = href.slice(1)
          try {
            fragment = decodeURIComponent(fragment)
          } catch {
            // Left as written.
          }
          const id = resolveAnchor(fragment, ids)
          if (id && id !== fragment) {
            if (attribute) attribute.value = `#${id}`
            else node.properties = { ...node.properties, href: `#${id}` }
          }
        }
      }
      node.children?.forEach(linkTo)
    }
    linkTo(tree)
    const outline = headings.map(({ text, level }, index) => ({ id: ids[index], text, level }))
    tree.children = [
      {
        type: 'mdxjsEsm',
        value: '',
        data: {
          estree: {
            type: 'Program',
            sourceType: 'module',
            body: [{
              type: 'ExportNamedDeclaration',
              specifiers: [],
              source: null,
              attributes: [],
              declaration: {
                type: 'VariableDeclaration',
                kind: 'const',
                declarations: [{ type: 'VariableDeclarator', id: { type: 'Identifier', name: 'outline' }, init: expression(outline) }],
              },
            }],
          },
        },
      },
      ...(tree.children ?? []),
    ]
  }
}

export default defineConfig({
  plugins: [
    {
      enforce: 'pre',
      ...mdx({
        remarkPlugins: [remarkFrontmatter, remarkGfm, remarkOptimizedImages],
        rehypePlugins: [[rehypeHighlight, { languages: { powershell, ps1: powershell } }], rehypeOutline, rehypeTableLabels],
      }),
    },
    react(),
    themeInitAsset(),
    analyticsInitAsset(),
    previewBuiltPages(),
  ],
  // scripts/generate-post-html.mjs reads the manifest to module-preload each
  // page's chunk, then removes it from dist.
  build: { manifest: true },
  preview: { port: 3000 },
  server: { port: 4000, strictPort: true },
})
