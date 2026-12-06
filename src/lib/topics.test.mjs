import assert from 'node:assert/strict'
import test from 'node:test'
import { loadPosts } from '../../scripts/lib/site.mjs'
import { categories, listingCategory } from './postSearch.mjs'
import { buildTopics, minIndexedPosts } from './topics.mjs'

const posts = await loadPosts()
const topics = buildTopics(posts)
const bySlug = new Map(topics.map((topic) => [topic.slug, topic]))
const tags = new Set(posts.flatMap((post) => post.tags ?? []))

test('one hub per category, then one per tag, a tag spelled like a category sharing its hub', () => {
  assert.equal(bySlug.size, topics.length, 'slugs are unique')
  for (const { slug } of categories) {
    const hub = bySlug.get(slug)
    assert.equal(hub?.kind, 'category', slug)
    assert.deepEqual(new Set(hub.posts), new Set(posts.filter((post) => listingCategory(post.category) === slug)), slug)
  }
  for (const tag of tags) {
    const hub = bySlug.get(tag)
    assert.ok(hub, `${tag} has a hub`)
    if (hub.kind === 'tag') assert.deepEqual(new Set(hub.posts), new Set(posts.filter((post) => post.tags?.includes(tag))), tag)
    else assert.ok(categories.some(({ slug }) => slug === tag), `${tag} shares a category's hub`)
  }
  assert.equal(topics.length, new Set([...categories.map(({ slug }) => slug), ...tags]).size)
})

test('every hub has its own path, title and description, and lists its posts newest first', () => {
  for (const key of ['path', 'title', 'description', 'intro']) {
    assert.equal(new Set(topics.map((topic) => topic[key])).size, topics.length, `unique ${key}`)
  }
  for (const topic of topics) {
    assert.equal(topic.path, `/topics/${topic.slug}`)
    assert.ok(topic.posts.length > 0, `${topic.slug} lists posts`)
    const dates = topic.posts.map((post) => post.date)
    assert.deepEqual(dates, dates.toSorted().reverse(), `${topic.slug} is newest first`)
    assert.ok(topic.intro.split(/(?<=\.)\s+/u).length >= 2, `${topic.slug} has a two-sentence intro`)
  }
})

test('category hubs and tag hubs of at least three posts are indexed; smaller tag hubs are not', () => {
  for (const topic of topics) {
    assert.equal(topic.indexed, topic.kind === 'category' || topic.posts.length >= minIndexedPosts, topic.slug)
  }
  assert.equal(minIndexedPosts, 3)
  assert.ok(topics.some((topic) => !topic.indexed))
})
