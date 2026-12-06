import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'

/*
  A page reached inside the app starts at the top. The page the browser
  opened keeps the scroll the browser gave it (the top, or where a reload
  left it): its HTML is drawn before the script runs (SEO-1), so the reader
  may already have scrolled by the time it hydrates. The router gives the
  entry the browser opened the key `default`, and every later one its own.
*/
export function useScrollToTopOnArrival() {
  const { key } = useLocation()
  useEffect(() => {
    if (key !== 'default') window.scrollTo(0, 0)
    // Only on arrival: a later change of entry on the same page is not one.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
}
