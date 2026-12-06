import edits from '../content/postEdits.json'
import { resolvePostModified } from './postDates.mjs'
import type { PostMeta } from './posts'

/* The day a post last changed: its `updated` date, else its last recorded
   edit, else the day it was published (SCH-4, CON-3). */
export function postModified(post: PostMeta): string {
  return resolvePostModified(post, edits).date
}
