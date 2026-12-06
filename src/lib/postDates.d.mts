interface DatedPost {
  date: string
}

export function parsePostDate(dateStr: string): Date
export function formatPostDate(dateStr: string): string
export function comparePostDatesDesc(a: DatedPost, b: DatedPost): number
export function formatPostDateIso(dateStr: string): string
export function formatPostRssDate(dateStr: string): string

export type PostEdits = Record<string, { date: string; commit?: string }>
export interface PostModified {
  date: string
  source: 'frontmatter' | 'git' | 'none'
}
export function resolvePostModified(
  post: { slug: string; date: string; updated?: string },
  edits?: PostEdits,
): PostModified
export function isUpdatedLater(published: string, modified: string): boolean
