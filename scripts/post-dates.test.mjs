// The day each post last changed (SCH-4, CON-3): the rules in
// resolvePostModified (src/lib/postDates.mjs) and in
// scripts/update-post-dates.mjs, which keeps src/content/postEdits.json.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { isUpdatedLater, resolvePostModified } from '../src/lib/postDates.mjs'
import { loadPosts } from './lib/site.mjs'
import { comparableBody, lastEdits, updatePostDates } from './update-post-dates.mjs'

const dateOnly = /^\d{4}-\d{2}-\d{2}$/u
const posts = await loadPosts()
const edits = JSON.parse(readFileSync(new URL('../src/content/postEdits.json', import.meta.url), 'utf8'))

test('SCH-4: a post changes on its `updated` date, else its last recorded edit, else never', () => {
  const post = { slug: 'a', date: '2026-01-10' }
  assert.deepEqual(resolvePostModified(post, {}), { date: '2026-01-10', source: 'none' })
  assert.deepEqual(resolvePostModified(post, { a: { date: '2026-02-01' } }), { date: '2026-02-01', source: 'git' })
  // An edit on or before the day of publication is not an update.
  assert.deepEqual(resolvePostModified(post, { a: { date: '2026-01-10' } }), { date: '2026-01-10', source: 'none' })
  assert.deepEqual(resolvePostModified(post, { a: { date: '2026-01-09' } }), { date: '2026-01-10', source: 'none' })
  assert.deepEqual(resolvePostModified(post, { b: { date: '2026-02-01' } }), { date: '2026-01-10', source: 'none' })
  assert.deepEqual(
    resolvePostModified({ ...post, updated: '2026-03-01' }, { a: { date: '2026-04-01' } }),
    { date: '2026-03-01', source: 'frontmatter' },
  )
  assert.equal(isUpdatedLater('2026-01-10', '2026-01-10'), false)
  assert.equal(isUpdatedLater('2026-01-10', '2026-01-11'), true)
  assert.equal(isUpdatedLater('2026-01-10T08:00:00Z', '2026-01-10T20:00:00Z'), false)
})

test('SCH-4: metadata, link fixes and comments are not edits to a post', () => {
  const before = '---\ntitle: "A"\ntags: ["One"]\n---\n\n{/* note */}\n\nRead [the docs](https://old.example/a) and <a href="/x">this</a>.\n'
  const after = '---\ntitle: "A"\ntags: ["one"]\nvideo: "https://example.com"\n---\n\nRead [the docs](https://new.example/b "Docs") and <a href="/y">this</a>.\n'
  assert.equal(comparableBody(before), comparableBody(after))
  assert.notEqual(comparableBody(before), comparableBody(after.replace('Read', 'Now read')))
  assert.notEqual(comparableBody(before), comparableBody(after.replace('the docs', 'the manual')))
})

test('SCH-4: recorded edits and `updated` dates are well formed', () => {
  const slugs = new Set(posts.map((post) => post.slug))
  for (const [slug, edit] of Object.entries(edits)) {
    assert.ok(slugs.has(slug), `postEdits.json names an unknown post: ${slug}`)
    assert.match(edit.date, dateOnly, slug)
  }
  for (const post of posts) {
    if (post.updated === undefined) continue
    assert.match(post.updated, dateOnly, post.slug)
    assert.ok(post.updated >= post.date, `${post.slug}: updated is before its date`)
  }
})

test('SCH-4: an `updated` date in a post file matches the one on its registry entry', () => {
  const contentDir = new URL('../src/content/', import.meta.url)
  for (const file of readdirSync(contentDir).filter((name) => name.endsWith('.mdx'))) {
    const frontmatter = readFileSync(new URL(file, contentDir), 'utf8').match(/^---\r?\n([\s\S]*?)\r?\n---/u)?.[1] ?? ''
    const updated = frontmatter.match(/^updated:\s*["']?([^"'\r\n]+)["']?\s*$/mu)?.[1]
    const post = posts.find((entry) => `${entry.slug}.mdx` === file)
    assert.equal(updated, post?.updated, `${file}: frontmatter and src/content/posts.ts disagree on updated`)
  }
})


test('SCH-4: in this history, batches, link fixes and the audit\'s own commits are no post\'s edit', () => {
  const skipped = {
    a0745a1: 'audit phase 1: link, table-header and alt-text fixes in three posts',
    '8f03a0d': 'cross-linking pass over five posts',
    '4b9f2b5': 'image attributes in three posts',
    fcb74bb: 'two new posts, with a walkthrough link added to two older ones',
    bc2b50e: 'link targets only',
    '63e2774': 'MDX comments only',
    d06e78b: 'frontmatter tags only',
  }
  const recorded = [...Object.values(lastEdits()), ...Object.values(edits)].map((edit) => edit.commit)
  for (const [commit, what] of Object.entries(skipped)) {
    assert.ok(!recorded.includes(commit), `${commit} (${what}) is recorded as an edit`)
  }
})

test('SCH-4: only a real edit to one or two posts moves a date; a shallow clone changes nothing', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'post-dates-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const repo = join(dir, 'repo')
  const output = join(dir, 'postEdits.json')
  const slugs = ['a', 'b', 'c', 'd']
  const git = (cwd, args, date = '2026-01-01') => execFileSync('git', args, {
    cwd,
    stdio: 'pipe',
    env: {
      ...process.env,
      GIT_AUTHOR_NAME: 'Test', GIT_AUTHOR_EMAIL: 'test@example.com',
      GIT_COMMITTER_NAME: 'Test', GIT_COMMITTER_EMAIL: 'test@example.com',
      GIT_AUTHOR_DATE: `${date}T12:00:00Z`, GIT_COMMITTER_DATE: `${date}T12:00:00Z`,
    },
  })
  const write = (slug, body, tags = 'one') =>
    writeFileSync(join(repo, 'src/content', `${slug}.mdx`), `---\ntitle: "${slug}"\ntags: ["${tags}"]\n---\n\n${body}\n`)
  const commit = (subject, date) => {
    git(repo, ['add', '-A'])
    git(repo, ['-c', 'commit.gpgsign=false', 'commit', '-q', '-m', subject], date)
  }

  mkdirSync(join(repo, 'src/content'), { recursive: true })
  git(dir, ['init', '-q', 'repo'])
  for (const slug of slugs) write(slug, `Body of ${slug} with [a link](https://example.com/old).`)
  commit('Add four posts', '2026-01-01')
  write('a', 'Body of a, revised, with [a link](https://example.com/old).')
  commit('Revise a', '2026-02-01')
  for (const slug of ['a', 'b', 'c']) write(slug, `Body of ${slug}, cross-linked, with [a link](https://example.com/old).`)
  commit('Cross-link three posts', '2026-03-01')
  write('b', 'Body of b, cross-linked, with [a link](https://example.com/new).')
  commit('Fix a link in b', '2026-04-01')
  write('c', 'Body of c, cross-linked, with [a link](https://example.com/old).', 'two')
  commit('Retag c', '2026-05-01')
  write('d', 'Body of d, with a fixed table header and [a link](https://example.com/old).')
  commit('A11Y-9: fix a table header in d', '2026-06-01')
  write('d', 'Body of d, with a fixed table header, a new section and [a link](https://example.com/old).')
  write('c', 'Body of c, cross-linked, with a correction and [a link](https://example.com/old).', 'two')
  commit('Correct c and extend d', '2026-07-01')
  write('e', 'A new post.')
  commit('Add e', '2026-08-01')
  // Two new posts, and a walkthrough link added to an older one: a batch.
  write('f', 'Another new post.')
  write('g', 'And another.')
  write('b', 'Body of b, cross-linked, with [a link](https://example.com/new). Watch the walkthrough: [b](https://example.com/v).')
  commit('Add f and g, with a walkthrough link in b', '2026-09-01')

  const full = updatePostDates({ repoDir: repo, outputFile: output, slugs })
  assert.equal(full.status, 'changed')
  assert.deepEqual(
    Object.fromEntries(Object.entries(full.edits).map(([slug, edit]) => [slug, edit.date])),
    { a: '2026-02-01', c: '2026-07-01', d: '2026-07-01' },
  )
  assert.equal(updatePostDates({ repoDir: repo, outputFile: output, slugs }).status, 'current')

  // The host's clone: history is cut off, so the committed file stands.
  const shallowRepo = join(dir, 'shallow')
  git(dir, ['clone', '-q', '--depth', '4', `file://${repo}`, 'shallow'])
  const committed = readFileSync(output, 'utf8')
  for (const start of [committed, '{}\n']) {
    writeFileSync(output, start)
    const shallow = updatePostDates({ repoDir: shallowRepo, outputFile: output, slugs })
    assert.equal(shallow.status, 'shallow')
    assert.equal(readFileSync(output, 'utf8'), start)
  }

  // Asked to use what history is there, it only adds or moves dates forward.
  writeFileSync(output, `${JSON.stringify({ a: { date: '2026-02-01' }, d: { date: '2026-09-09' } })}\n`)
  const partial = updatePostDates({ repoDir: shallowRepo, outputFile: output, slugs, partial: true })
  assert.deepEqual(
    Object.fromEntries(Object.entries(partial.edits).map(([slug, edit]) => [slug, edit.date])),
    { a: '2026-02-01', c: '2026-07-01', d: '2026-09-09' },
  )

  // No repository at all (an unpacked archive): also left alone.
  writeFileSync(output, committed)
  assert.equal(updatePostDates({ repoDir: tmpdir(), outputFile: output, slugs }).status, 'no-git')
  assert.equal(readFileSync(output, 'utf8'), committed)
})
