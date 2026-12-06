// Records the day each post's text last changed (SCH-4, CON-3).
//
//   src/content/<slug>.mdx history -> src/content/postEdits.json
//                                     { "<slug>": { "date": "YYYY-MM-DD", "commit": "<short hash>" } }
//
// The site reads the committed file, never git: the host builds from a
// shallow clone, where history is missing. So this script only rewrites the
// file when the whole history is present, and otherwise leaves it exactly as
// committed. It runs at the start of `npm run build`; when it changes the
// file on a full clone, review the change and commit it.
//
// A post is listed only when a commit changed its text after it was added.
// These do not count:
//   - the commit that added the file;
//   - a change that leaves the text the same once the frontmatter, MDX
//     comments and link targets are set aside (metadata, notes to self and
//     link fixes);
//   - a commit that adds, changes or removes BULK_THRESHOLD or more post
//     files at once (batches: cross-linking, image attributes, markup fixes,
//     a new post linked from older ones);
//   - merge commits, and commits whose subject IGNORED_SUBJECTS matches.
// An `updated` date on the post's entry in src/content/posts.ts always wins
// over this file (see resolvePostModified in src/lib/postDates.mjs); use it
// when a real revision lands in a commit this script would skip.
//
//   node scripts/update-post-dates.mjs            rewrite from full history; no-op on a shallow clone
//   node scripts/update-post-dates.mjs --partial  on a shallow clone, use the history that is there:
//                                                 only add or move dates forward, never remove one
//   node scripts/update-post-dates.mjs --print    also print the resulting table

import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { resolvePostModified } from '../src/lib/postDates.mjs'
import { loadPosts } from './lib/site.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const outputPath = join(root, 'src/content/postEdits.json')
const partial = process.argv.includes('--partial')
const print = process.argv.includes('--print')

export const BULK_THRESHOLD = 3

// The site audit's own fixes (links, markup, alt text), under any hash: their
// subjects carry the phase or the finding IDs.
export const IGNORED_SUBJECTS = [
  /\baudit phase \d/iu,
  /\b(?:A11Y|CON|CRO|SCH|SEO|SPD)-\d+\b/u,
]

/** The text a reader sees, for comparing two versions of a post. */
export function comparableBody(source) {
  return source
    .replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/u, '')
    .replace(/\{\/\*[\s\S]*?\*\/\}/gu, '')
    .replace(/\]\([^)\s]*(\s+"[^"]*")?\)/gu, ']()')
    .replace(/\bhref=(?:"[^"]*"|'[^']*'|\{[^}]*\})/gu, 'href')
    .replace(/\s+/gu, ' ')
    .trim()
}

function tryGit(repoDir, args) {
  try {
    return execFileSync('git', args, {
      cwd: repoDir, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'],
    })
  } catch {
    return null
  }
}

const postFile = /^src\/content\/([^/]+)\.mdx$/u

/**
 * Non-merge commits that touched a post file, newest first, with each post
 * file's change: A (added), M (modified) or D (removed; a rename is both).
 */
function commitsTouchingPosts(repoDir) {
  const log = tryGit(repoDir, [
    'log', '--no-merges', '--no-renames', '--name-status',
    '--format=%x00%H%x09%as%x09%s', '--', 'src/content/*.mdx',
  ]) ?? ''
  return log.split('\0').filter(Boolean).map((block) => {
    const [header, ...lines] = block.split('\n')
    const [hash, date, ...subject] = header.split('\t')
    const changes = lines
      .map((line) => line.split('\t'))
      .filter(([, file]) => postFile.test(file ?? ''))
      .map(([status, file]) => ({ status, file, slug: file.match(postFile)[1] }))
    return { hash, date, subject: subject.join('\t'), changes }
  })
}

/** Each post's newest commit that counts as an edit, from the history in `repoDir`. */
export function lastEdits(repoDir = root) {
  const edits = {}
  for (const commit of commitsTouchingPosts(repoDir)) {
    if (IGNORED_SUBJECTS.some((pattern) => pattern.test(commit.subject))) continue
    if (commit.changes.length >= BULK_THRESHOLD) continue
    for (const { status, file, slug } of commit.changes) {
      if (status !== 'M' || edits[slug]) continue
      const after = tryGit(repoDir, ['show', `${commit.hash}:${file}`])
      // No parent to compare with at the edge of a shallow clone.
      const before = tryGit(repoDir, ['show', `${commit.hash}^:${file}`])
      if (after === null || before === null) continue
      if (comparableBody(after) === comparableBody(before)) continue
      edits[slug] = { date: commit.date, commit: commit.hash.slice(0, 7) }
    }
  }
  return edits
}

/**
 * Brings `outputFile` up to date from the history in `repoDir`, for the posts
 * in `slugs`. Returns what it did: 'no-git' and 'shallow' leave the file alone.
 */
export function updatePostDates({ repoDir = root, outputFile = outputPath, slugs, partial = false }) {
  const committed = existsSync(outputFile) ? JSON.parse(readFileSync(outputFile, 'utf8')) : {}
  const shallow = tryGit(repoDir, ['rev-parse', '--is-shallow-repository'])?.trim()
  if (shallow !== 'true' && shallow !== 'false') return { status: 'no-git', edits: committed }
  if (shallow === 'true' && !partial) return { status: 'shallow', edits: committed }

  const published = new Set(slugs)
  const found = Object.fromEntries(Object.entries(lastEdits(repoDir)).filter(([slug]) => published.has(slug)))
  let next = found
  if (shallow === 'true') {
    next = { ...committed }
    for (const [slug, edit] of Object.entries(found)) {
      if (!next[slug] || edit.date > next[slug].date) next[slug] = edit
    }
  }
  next = Object.fromEntries(Object.entries(next).sort(([a], [b]) => a.localeCompare(b, 'en')))
  const output = `${JSON.stringify(next, null, 2)}\n`
  if (existsSync(outputFile) && readFileSync(outputFile, 'utf8') === output) return { status: 'current', edits: next }
  writeFileSync(outputFile, output)
  return { status: 'changed', edits: next }
}

const messages = {
  'no-git': 'no git history here; keeping src/content/postEdits.json as committed',
  shallow: 'shallow clone; keeping src/content/postEdits.json as committed',
  current: 'src/content/postEdits.json is current',
  changed: 'src/content/postEdits.json changed; review and commit it',
}

async function main() {
  const posts = await loadPosts()
  const { status, edits } = updatePostDates({ slugs: posts.map((post) => post.slug), partial })
  console.log(`post dates: ${messages[status]}`)

  if (print) {
    console.log(['slug', 'published', 'modified', 'source'].join('\t'))
    for (const post of posts) {
      const { date, source } = resolvePostModified(post, edits)
      console.log([post.slug, post.date, date, source].join('\t'))
    }
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) await main()
