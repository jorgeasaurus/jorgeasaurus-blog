import posts from '../content/posts'
import { buildTopics } from './topics.mjs'

/* The site's topic hubs (SEO-3), and each by its slug. */
export const topics = buildTopics(posts)
export const topicBySlug = new Map(topics.map((topic) => [topic.slug, topic]))
