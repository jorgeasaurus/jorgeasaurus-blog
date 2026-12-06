import { placeholderIntro, topicCopy } from '../content/topics.mjs'

export { topicsIntro } from '../content/topics.mjs'
import { comparePostDatesDesc } from './postDates.mjs'
import { categories, filterPosts, topicPath } from './postSearch.mjs'

// A tag hub is indexed once it lists this many posts; a category hub always is.
export const minIndexedPosts = 3

function describe(kind, label, count) {
  const posts = count === 1 ? 'one post' : `${count} posts`
  return kind === 'category'
    ? `Every Jorgeasaurus field note on ${label}, newest first: ${posts} so far.`
    : `Every Jorgeasaurus field note tagged ${label}, newest first: ${posts} so far.`
}

/*
  The topic hubs (SEO-3): one per listing category, then one per tag, each at
  /topics/<slug> with its posts newest first. A category lists the posts
  filed under it (small categories folded in, as the listing does); a tag
  lists the posts carrying it. A tag spelled like a category shares the
  category's hub, so every tag link has one destination.
*/
export function buildTopics(posts) {
  const sorted = posts.toSorted(comparePostDatesDesc)
  const shelves = categories.map(({ slug, label }) => ({
    slug, kind: 'category', label, posts: filterPosts(sorted, { category: slug }),
  }))
  const taken = new Set(shelves.map(({ slug }) => slug))
  const tags = [...new Set(sorted.flatMap((post) => post.tags ?? []))]
    .filter((tag) => !taken.has(tag))
    .sort()
    .map((tag) => ({
      slug: tag, kind: 'tag', label: topicCopy[tag]?.label ?? tag, posts: filterPosts(sorted, { tag }),
    }))
  return [...shelves, ...tags].map((topic) => ({
    ...topic,
    path: topicPath(topic.slug),
    title: `${topic.label} field notes`,
    description: describe(topic.kind, topic.label, topic.posts.length),
    intro: topicCopy[topic.slug]?.intro ?? placeholderIntro(topic),
    indexed: topic.kind === 'category' || topic.posts.length >= minIndexedPosts,
  }))
}
