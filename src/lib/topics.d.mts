import type { PostMeta } from './posts'

export interface Topic<P = PostMeta> {
  slug: string
  kind: 'category' | 'tag'
  label: string
  /** Newest first. */
  posts: P[]
  path: string
  title: string
  description: string
  intro: string
  /** Search engines index it (and the sitemap lists it). */
  indexed: boolean
}

export const minIndexedPosts: number
/** The intro of /topics, the page listing every hub. */
export const topicsIntro: string
export function buildTopics<P extends Pick<PostMeta, 'date' | 'category' | 'tags'>>(posts: readonly P[]): Topic<P>[]
