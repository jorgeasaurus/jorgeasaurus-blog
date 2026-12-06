/** The category written in a post's metadata. */
export type PostCategory =
  | 'intune'
  | 'powershell'
  | 'microsoft-graph'
  | 'endpoint-management'
  | 'ai'
  | 'career'

/** The shelves the listing filters by; small categories fold into these. */
export type ListingCategory = 'intune' | 'powershell' | 'career'

export const categories: ReadonlyArray<{ slug: ListingCategory; label: string }>

export const foldedCategories: Readonly<Record<string, ListingCategory>>

export function listingCategory(slug: string | null | undefined): string

export function categoryLabel(slug: string | null | undefined): string

export interface FilterablePost {
  category?: string
  tags?: string[]
}

export interface PostListFilters {
  category?: string
  tag?: string
}

export function filterPosts<T extends FilterablePost>(
  posts: readonly T[],
  filters?: PostListFilters,
): T[]

export function groupPostsByYear<T extends { date: string }>(
  posts: readonly T[],
): Array<{ year: string; posts: T[] }>

export interface ListingPathInput {
  category?: string | null
  tag?: string | null
}

export const topicsPath: string

export function topicPath(slug: string): string

export function listingPath(filters?: ListingPathInput): string

export function legacyListingRedirect(pathname: string, search: string): string | null
