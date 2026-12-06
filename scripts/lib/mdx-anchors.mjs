// Reads a post's headings and in-page links from the same tree MDX renders,
// so code, escapes, reference links and every heading form are handled by the
// parser rather than by patterns.
import { compile } from '@mdx-js/mdx'
import remarkFrontmatter from 'remark-frontmatter'
import remarkGfm from 'remark-gfm'
import { headingIds, resolveAnchor } from '../../src/lib/anchors.mjs'

function textOf(node) {
  if (node.type === 'text') return node.value
  return (node.children ?? []).map(textOf).join('')
}

function nameOf(node) {
  if (node.type === 'element') return node.tagName
  if (node.type === 'mdxJsxFlowElement' || node.type === 'mdxJsxTextElement') return node.name
  return null
}

function hrefOf(node) {
  if (node.type === 'element') return node.properties?.href
  const attribute = node.attributes?.find((item) => item.type === 'mdxJsxAttribute' && item.name === 'href')
  return typeof attribute?.value === 'string' ? attribute.value : undefined
}

function walk(node, visit) {
  visit(node)
  for (const child of node.children ?? []) walk(child, visit)
}

/* The h2 and h3 texts and the `#fragment` links of a post, in document order. */
export async function readAnchors(source) {
  const headings = []
  const links = []
  const collect = () => (tree) => {
    walk(tree, (node) => {
      const name = nameOf(node)
      if (name === 'h2' || name === 'h3') headings.push(textOf(node).replace(/\s+/g, ' ').trim() || 'Section')
      if (name !== 'a') return
      const href = hrefOf(node)
      if (typeof href !== 'string' || !href.startsWith('#')) return
      try {
        links.push(decodeURIComponent(href.slice(1)))
      } catch {
        links.push(href.slice(1))
      }
    })
  }
  await compile(source, { remarkPlugins: [remarkFrontmatter, remarkGfm], rehypePlugins: [collect] })
  return { headings, links }
}

export async function danglingAnchors(source) {
  const { headings, links } = await readAnchors(source)
  const ids = headingIds(headings)
  return links.filter((fragment) => !fragment || !resolveAnchor(fragment, ids))
}
