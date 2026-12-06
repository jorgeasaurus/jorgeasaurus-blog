import { useEffect, useLayoutEffect } from 'react'
import { useLocation, useNavigationType } from 'react-router-dom'

/*
  The history entry the browser opened the app on. The router keeps each
  entry's key in the browser's history state, so a reload of an entry made
  inside the app opens on that entry's key, not on `default`.
*/
const openedKey: string = typeof window === 'undefined'
  ? 'default'
  : (window.history.state as { key?: string } | null)?.key ?? 'default'

/*
  A listing reached inside the app starts at the top. The page the browser
  opened keeps the scroll the browser gave it (the top, or where a reload
  left it): its HTML is drawn before the script runs (SEO-1), so the reader
  may already have scrolled by the time it hydrates.
*/
export function useScrollToTopOnArrival() {
  const { key } = useLocation()
  useEffect(() => {
    if (key !== openedKey) window.scrollTo(0, 0)
    // Only on arrival: a later change of entry on the same page is not one.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
}

/*
  An article followed to from a link starts at the top, each time: one
  article replaces another without the page being remounted, and one that
  has already loaded replaces the page at once, leaving the scroll where the
  last page had it. Going back or forward, a reload and the first page are
  left to the browser, and a link to a heading to the article.
*/
export function useScrollToTopOnLink() {
  const { key, hash } = useLocation()
  const followed = useNavigationType() !== 'POP'
  // Before the browser draws it: the article would otherwise show for a
  // frame at the last page's scroll.
  useLayoutEffect(() => {
    if (followed && !hash) window.scrollTo(0, 0)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
}
