import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { useLocation, useNavigate, useNavigationType } from 'react-router-dom'
import trackPageView from '../lib/pageView'

// The address keeps the search in `?q=`.
const param = 'q'
// How long typing rests before the address follows it. Each change of
// address is a page view to the site's analytics, so it is not one a key.
const settleMs = 600
// A search written to the address is marked, so the listing does not read
// it back over what has been typed since.
const typed = { listingSearch: true }

const subscribeNever = () => () => {}

function queryIn(search: string) {
  return new URLSearchParams(search).get(param) ?? ''
}

// The history entry the browser is on, by the key the router keeps in it.
function currentEntry() {
  return (window.history.state as { key?: string } | null)?.key
}

export interface ListingSearch {
  query: string
  change: (value: string) => void
  commit: () => void
  clear: () => void
}

/*
  The listing's search, as typed, kept in the address so that a search can
  be shared, reloaded and returned to. The box leads while the listing is
  open: the address follows it once typing rests, or at once when the box
  loses focus or is submitted, and replaces its history entry rather than
  adding one a key. The address leads whenever the listing is reached some
  other way: opened, a link, back or forward. The built page has no search,
  so hydration starts from none and the address's search follows.
*/
export function useListingSearch(): ListingSearch {
  const location = useLocation()
  const navigationType = useNavigationType()
  const navigate = useNavigate()
  const hydrated = useSyncExternalStore(subscribeNever, () => true, () => false)
  const entry = hydrated ? location.key : null
  const [seen, setSeen] = useState(entry)
  const [query, setQuery] = useState(() => (hydrated ? queryIn(location.search) : ''))
  const timer = useRef(0)
  // The search on screen, for a pending write to check that it still is.
  const shown = useRef(query)

  if (entry !== seen) {
    setSeen(entry)
    const ours = navigationType === 'REPLACE' && (location.state as typeof typed | null)?.listingSearch === true
    const addressed = queryIn(location.search)
    // Just hydrated, an address with no search keeps what was typed into
    // the built page's box before the script ran.
    const typedEarly = seen === null && !addressed
    if (!ours && !typedEarly) setQuery(addressed)
  }

  useEffect(() => {
    shown.current = query
  }, [query])

  useEffect(() => {
    const pending = timer
    return () => window.clearTimeout(pending.current)
  }, [])

  function write(value: string) {
    window.clearTimeout(timer.current)
    const { pathname, search, hash } = window.location
    const term = value.trim()
    if (queryIn(search) === term) return
    const params = new URLSearchParams(search)
    if (term) params.set(param, term)
    else params.delete(param)
    const next = params.toString()
    navigate(`${pathname}${next ? `?${next}` : ''}${hash}`, { replace: true, state: typed })
    trackPageView()
  }

  return {
    query,
    change(value) {
      setQuery(value)
      window.clearTimeout(timer.current)
      // Typing is written only if it is still the search on screen, on the
      // entry it was typed on: back, forward or a pill pressed meanwhile put
      // their own search on screen, and theirs stands.
      const typedOn = currentEntry()
      timer.current = window.setTimeout(() => {
        if (currentEntry() === typedOn && shown.current === value) write(value)
      }, settleMs)
    },
    commit: () => write(query),
    clear() {
      setQuery('')
      write('')
    },
  }
}
