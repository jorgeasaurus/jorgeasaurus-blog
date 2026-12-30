import posts from '../content/posts'

/*
  Derived deterministically from the latest published post so SSR and client
  hydration always agree and the colophon advances automatically with new posts.
*/
export const siteYear = posts.reduce((latest, post) => {
  const year = Number.parseInt(post.date.slice(0, 4), 10)
  return Number.isFinite(year) && year > latest ? year : latest
}, 2026)
