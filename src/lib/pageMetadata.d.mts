import type { PostMeta } from './posts'
import type { Topic } from './topics.mjs'

export const siteUrl: string
export const siteName: string
export const authorName: string
export const siteDescription: string
export const siteTagline: string
export const homeTitle: string
export const personId: string
export interface CardImage {
  src: string
  width: number
  height: number
  type: string
}
export const siteCardImage: CardImage
export function postCardImage(slug: string): CardImage
export const titleLimit: number
export const descriptionLimit: number
export type PageKind = 'home' | 'about' | 'projects' | 'topics' | 'social-card' | 'not-found' | 'post' | 'topic'
export interface PageMetadataOptions {
  post?: PostMeta
  topic?: Pick<Topic<unknown>, 'label' | 'title' | 'description' | 'path' | 'indexed'>
  modified?: string
}
export interface PageMetadata {
  title: string
  canonical: string | null
  meta: Array<{ name: string; property?: never; content: string } | { property: string; name?: never; content: string }>
  jsonLd: Record<string, unknown> | null
}
export function getPageMetadata(kind: PageKind, options?: PageMetadataOptions): PageMetadata
export function lengthWarnings(path: string, metadata: Pick<PageMetadata, 'title' | 'meta'>): string[]
export function serializeJsonLd(value: Record<string, unknown>): string
