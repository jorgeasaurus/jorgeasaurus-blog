import { useEffect } from 'react'

let opened = false

/*
  A page reached inside the app starts at the top. The page the browser
  opened keeps the scroll the browser gave it (the top, or where a reload
  left it): its HTML is drawn before the script runs (SEO-1), so the reader
  may already have scrolled by the time it hydrates.
*/
export function useScrollToTopOnArrival() {
  useEffect(() => {
    if (opened) window.scrollTo(0, 0)
  }, [])
}

/* Called once by the app: its effect runs after the first page's own. */
export function useAppOpened() {
  useEffect(() => {
    opened = true
  }, [])
}
