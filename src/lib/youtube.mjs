import { person } from './person.mjs'

// The channel every post invites its reader to (CRO-2).
export const youtubeChannel = person.profiles.youtube
export const youtubeHandle = `@${new URL(youtubeChannel).pathname.split('@')[1]}`

const youtubeHosts = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be'])

export function isYouTubeLink(href) {
  if (typeof href !== 'string' || !/^https?:\/\//u.test(href)) return false
  try {
    return youtubeHosts.has(new URL(href).host)
  } catch {
    return false
  }
}

// A YouTube link followed from a post, tagged with where it was followed from
// (CRO-2): utm_source=jorgeasaur.us, utm_medium=blog and the post's slug as
// utm_campaign. Any other link comes back as it is.
export function youtubeLinkFrom(slug, href) {
  if (!isYouTubeLink(href)) return href
  const url = new URL(href)
  url.searchParams.set('utm_source', 'jorgeasaur.us')
  url.searchParams.set('utm_medium', 'blog')
  url.searchParams.set('utm_campaign', slug)
  return url.href
}
