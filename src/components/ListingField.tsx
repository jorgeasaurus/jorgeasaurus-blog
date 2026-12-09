import { createContext, use, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import { ControlButton } from './Controls'
import { IconPause, IconPlay } from './Icons'
import { showsField } from '../lib/fieldPages'
import type { Motion } from '../lib/listingField'

/*
  The drifting field (src/lib/listingField.ts) behind the pages that have it
  (src/lib/fieldPages.ts), and the button that pauses and plays it (WCAG
  2.2.2). The field is held above the routes, so from one of those pages to
  another it stays up and keeps drifting; the button is each page's own
  (FieldButton, in PageShell), where it follows the navigation in the tab
  order. The built page carries the field's element empty; the field's code
  is its own chunk, fetched once the page is up, and the field is taken down
  on a page without it, even one reached before the chunk arrives. The
  button comes with the field.

  The reader's choice is kept only where it differs from what the system
  asks (still under reduced motion, moving otherwise), and it ends when the
  system's setting changes, so a reader who later turns reduced motion on is
  not held to an old "play".
*/
const motionKey = 'listing-field-motion'
const reducedQuery = '(prefers-reduced-motion: reduce)'

interface FieldControl {
  playing: boolean
  toggle: () => void
}

// The button's state while the field is up; null on a page without it, and
// until the field is up.
const FieldContext = createContext<FieldControl | null>(null)

function subscribeReduced(onChange: () => void) {
  const media = window.matchMedia(reducedQuery)
  media.addEventListener('change', onChange)
  return () => media.removeEventListener('change', onChange)
}

const reducedNow = () => window.matchMedia(reducedQuery).matches
// The button is drawn only once the field is up and the page hydrated.
const reducedInBuiltHtml = () => false

// Storage the browser blocks throws; the choice then lasts as long as the page.
function storedMotion(): Motion {
  try {
    const value = localStorage.getItem(motionKey)
    return value === 'playing' || value === 'paused' ? value : undefined
  } catch {
    return undefined
  }
}

function storeMotion(motion: Motion) {
  try {
    if (motion) localStorage.setItem(motionKey, motion)
    else localStorage.removeItem(motionKey)
  } catch {
    // Kept for this page only.
  }
}

export default function ListingField({ children }: { children: ReactNode }) {
  const shown = showsField(useLocation().pathname)
  const host = useRef<HTMLDivElement>(null)
  const [field, setField] = useState<{ follow: (motion: Motion) => void }>()
  const [motion, setMotion] = useState<Motion>()
  const reduced = useSyncExternalStore(subscribeReduced, reducedNow, reducedInBuiltHtml)
  const follow = useRef<(motion: Motion) => void>(undefined)

  // A change in the system's setting is newer than the reader's choice.
  useEffect(() => subscribeReduced(() => {
    storeMotion(undefined)
    setMotion(undefined)
    follow.current?.(undefined)
  }), [])

  useEffect(() => {
    if (!shown) return
    let unmount: (() => void) | undefined
    let left = false
    void import('../lib/listingField').then(({ mountListingField }) => {
      if (left || !host.current) return
      // A kept choice the system now asks for anyway is no longer a choice.
      let stored = storedMotion()
      if (stored && (stored === 'paused') === reducedNow()) {
        stored = undefined
        storeMotion(undefined)
      }
      const mounted = mountListingField(host.current, stored)
      unmount = mounted.unmount
      follow.current = mounted.follow
      setMotion(stored)
      setField(mounted)
    })
    return () => {
      left = true
      follow.current = undefined
      unmount?.()
      setField(undefined)
    }
  }, [shown])

  const systemPlays = !reduced
  const playing = motion ? motion === 'playing' : systemPlays
  const toggle = () => {
    const next = playing ? 'paused' : 'playing'
    const chosen = (next === 'playing') === systemPlays ? undefined : next
    storeMotion(chosen)
    field?.follow(chosen)
    setMotion(chosen)
  }

  return (
    <>
      {shown && <div ref={host} className="listing-field" aria-hidden="true" />}
      {/* The field lingers a render after its page has gone; the button doesn't. */}
      <FieldContext value={field && shown ? { playing, toggle } : null}>{children}</FieldContext>
    </>
  )
}

const subscribeNever = () => () => {}

/*
  The field's button, on a page the field is up behind. The field can come
  up while the page's own HTML is still being hydrated, and that HTML has no
  button, so the button waits for the page to be hydrated.
*/
export function FieldButton() {
  const field = use(FieldContext)
  const hydrated = useSyncExternalStore(subscribeNever, () => true, () => false)
  if (!field || !hydrated) return null
  return (
    <ControlButton
      className="listing-field__toggle"
      icon={field.playing ? <IconPause /> : <IconPlay />}
      aria-label={field.playing ? 'Pause background animation' : 'Play background animation'}
      onClick={field.toggle}
    />
  )
}
