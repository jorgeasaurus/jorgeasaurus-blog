import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import mdx from '@mdx-js/rollup'
import remarkGfm from 'remark-gfm'
import remarkFrontmatter from 'remark-frontmatter'
import rehypeHighlight from 'rehype-highlight'
import powershell from 'highlight.js/lib/languages/powershell'
import { optimizedSrc } from './src/lib/optimizedImage.mjs'

interface MdxNode {
  type: string
  name?: string | null
  attributes?: { type: string; name?: string; value?: unknown }[]
  children?: MdxNode[]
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

export default defineConfig({
  plugins: [
    {
      enforce: 'pre',
      ...mdx({
        remarkPlugins: [remarkFrontmatter, remarkGfm, remarkOptimizedImages],
        rehypePlugins: [[rehypeHighlight, { languages: { powershell, ps1: powershell } }]],
      }),
    },
    react(),
  ],
  // scripts/generate-post-html.mjs reads the manifest to module-preload each
  // page's chunk, then removes it from dist.
  build: { manifest: true },
  preview: { port: 3000 },
  server: { port: 4000, strictPort: true },
})
