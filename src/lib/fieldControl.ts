import { createContext, use, useSyncExternalStore } from 'react'

/*
  The drifting field behind every page (components/ListingField.tsx), as the
  page in front of it reaches it. Null until the field is up.
*/
export interface FieldControl {
  playing: boolean
  toggle: () => void
  // The page has covered the field, so it need not draw.
  cover: (covered: boolean) => void
}

export const FieldContext = createContext<FieldControl | null>(null)

const reducedQuery = '(prefers-reduced-motion: reduce)'

export function subscribeReduced(onChange: () => void) {
  const media = window.matchMedia(reducedQuery)
  media.addEventListener('change', onChange)
  return () => media.removeEventListener('change', onChange)
}

export const reducedNow = () => window.matchMedia(reducedQuery).matches

/* Whether what moves by itself on a page should: the reader's choice on the
   pause button or, until the button is up, what the system asks. */
export function useFieldPlaying() {
  const field = use(FieldContext)
  const reduced = useSyncExternalStore(subscribeReduced, reducedNow, () => false)
  return field ? field.playing : !reduced
}
