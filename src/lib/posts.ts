// Post metadata and loading utilities
// MDX posts are imported directly where needed
import type { PostCategory } from './postSearch.mjs'
import { comparePostDatesDesc, formatPostDate } from './postDates.mjs'

export interface PostMeta {
  slug: string
  title: string
  date: string
  // Optional. The day the post was last revised (YYYY-MM-DD). When absent, the
  // post's last recorded edit in postEdits.json is used (resolvePostModified
  // in postDates.mjs).
  updated?: string
  description: string
  category: PostCategory
  tags?: string[]
  // Optional Q&A pairs, emitted as FAQPage structured data. Keep them identical to the visible FAQ in the MDX.
  faq?: Array<{ question: string; answer: string }>
  // Optional. The post is still served and listed, but asks search engines
  // not to index it and stays out of the sitemap and the RSS feed (CON-2).
  noindex?: boolean
  // Optional. The post's own walkthrough on YouTube, exactly as the post links
  // it. The post then offers it at its top and at its end (CRO-2).
  video?: string
  socialImage?: {
    src: string
    width: number
    height: number
    type?: string
  }
}

export interface PostImage {
  src: string
  alt: string
  caption?: string
}

export type PostImageSet = PostImage[]

export function formatDate(dateStr: string): string {
  return formatPostDate(dateStr)
}

export function sortPostsByDate(posts: PostMeta[]): PostMeta[] {
  return posts.toSorted(comparePostDatesDesc)
}
