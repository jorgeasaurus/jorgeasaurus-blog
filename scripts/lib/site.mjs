import { readFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'
import ts from 'typescript'

const __dirname = dirname(fileURLToPath(import.meta.url))
const rootDir = resolve(__dirname, '..', '..')
const postsPath = resolve(rootDir, 'src/content/posts.ts')

export { siteUrl, siteName, siteDescription, authorName } from '../../src/lib/pageMetadata.mjs'
import { resolvePostModified } from '../../src/lib/postDates.mjs'

const postEditsPath = resolve(rootDir, 'src/content/postEdits.json')

export function escapeXml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;')
}

export function parsePostsSource(source, filename = postsPath) {
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  })
  const context = {
    exports: {},
    module: { exports: {} },
  }
  vm.runInNewContext(outputText, context, { filename })
  return context.exports.default
}

export async function loadPosts() {
  const source = await readFile(postsPath, 'utf8')
  return parsePostsSource(source)
}

// Each post's last recorded edit (kept by scripts/update-post-dates.mjs).
export async function loadPostEdits() {
  return JSON.parse(await readFile(postEditsPath, 'utf8'))
}

// The posts, each with the day it last changed as `modified`.
export async function loadPostsWithModified() {
  const [posts, edits] = await Promise.all([loadPosts(), loadPostEdits()])
  return posts.map((post) => ({ ...post, modified: resolvePostModified(post, edits).date }))
}
