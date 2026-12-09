import { matchPath } from 'react-router-dom'
import { topicsPath } from './postSearch.mjs'
import { topicBySlug } from './siteTopics'

// The top bar's way in for a first-time reader: a post.
export const startHerePath = '/learn-intune-powershell-automation'

/*
  The pages the drifting field lies behind (src/components/ListingField.tsx):
  the listing, at / and on each topic's hub, and the other pages the top bar
  leads to. A post does not have it, as reading text sits there, except
  Start here, which the bar leads to. The not-found page does not have it,
  whatever address it answers, including a hub's address for a topic the
  site does not have. The paths are matched as App.tsx routes them: its
  routes ignore case, but a post is found by its exact slug, so Start here
  in other letters is the not-found page and is matched exactly.
*/
const fieldPaths = [
  { path: '/' },
  { path: startHerePath, caseSensitive: true },
  { path: topicsPath },
  { path: '/projects' },
  { path: '/about' },
]

export function showsField(pathname: string): boolean {
  const hub = matchPath(`${topicsPath}/:topic`, pathname)
  if (hub) return topicBySlug.has(hub.params.topic!)
  return fieldPaths.some((pattern) => matchPath(pattern, pathname))
}
