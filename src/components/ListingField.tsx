import { createContext, use, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { ControlButton } from './Controls'
import { IconPause, IconPlay } from './Icons'
import type { Motion } from '../lib/listingField'

/*
  The drifting field (src/lib/listingField.ts) behind every page of the site,
  and the button that pauses and plays it (WCAG 2.2.2). The field is held
  above the routes (App.tsx), so from one page to the next it stays up and
  keeps drifting; the button is each page's own (FieldButton, in PageShell),
  where it follows the navigation in the tab order. The built page carries
  the field's element empty; the field's code is its own chunk, fetched once
  the page has loaded and the browser is idle. The button comes with the
  field. A phone-sized window skips the chunk.

  The reader's choice is kept only where it differs from what the system
  asks (still under reduced motion, moving otherwise), and it ends when the
  system's setting changes, so a reader who later turns reduced motion on is
  not held to an old "play".
*/
const motionKey = 'listing-field-motion'
const reducedQuery = '(prefers-reduced-motion: reduce)'
const compactQuery = '(max-width: 767px)'

interface FieldControl {
  playing: boolean
  toggle: () => void
}

// The button's state once the field is up; null until then.
const FieldContext = createContext<FieldControl | null>(null)

function subscribeMedia(query: string, onChange: () => void) {
  const media = window.matchMedia(query)
  media.addEventListener('change', onChange)
  return () => media.removeEventListener('change', onChange)
}

function subscribeReduced(onChange: () => void) {
  return subscribeMedia(reducedQuery, onChange)
}

function subscribeFieldGate(onChange: () => void) {
  return subscribeMedia(compactQuery, onChange)
}

const reducedNow = () => window.matchMedia(reducedQuery).matches
const compactNow = () => window.matchMedia(compactQuery).matches
// Skip the canvas on a phone-sized window. Reduced motion still draws a
// still frame on a wide window, and the reader can play it.
const fieldWantedNow = () => !compactNow()
// The button is drawn only once the field is up and the page hydrated.
const reducedInBuiltHtml = () => false
const fieldWantedInBuiltHtml = () => false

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
  const host = useRef<HTMLDivElement>(null)
  const [field, setField] = useState<{ follow: (motion: Motion) => void }>()
  const [motion, setMotion] = useState<Motion>()
  const reduced = useSyncExternalStore(subscribeReduced, reducedNow, reducedInBuiltHtml)
  const wanted = useSyncExternalStore(subscribeFieldGate, fieldWantedNow, fieldWantedInBuiltHtml)
  const follow = useRef<(motion: Motion) => void>(undefined)

  // A change in the system's setting is newer than the reader's choice.
  useEffect(() => subscribeReduced(() => {
    storeMotion(undefined)
    setMotion(undefined)
    follow.current?.(undefined)
  }), [])

  useEffect(() => {
    if (!wanted) return
    let unmount: (() => void) | undefined
    let left = false
    let idle = 0
    let timer = 0
    const mount = () => {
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
    }
    const whenIdle = () => {
      if (typeof requestIdleCallback === 'function') idle = requestIdleCallback(mount, { timeout: 2000 })
      else timer = setTimeout(mount, 200)
    }
    if (document.readyState === 'complete') whenIdle()
    else window.addEventListener('load', whenIdle, { once: true })
    return () => {
      left = true
      follow.current = undefined
      window.removeEventListener('load', whenIdle)
      if (idle) cancelIdleCallback(idle)
      if (timer) window.clearTimeout(timer)
      unmount?.()
      setField(undefined)
    }
  }, [wanted])

  const active = wanted ? field : undefined
  const systemPlays = !reduced
  const playing = motion ? motion === 'playing' : systemPlays
  const toggle = () => {
    const next = playing ? 'paused' : 'playing'
    const chosen = (next === 'playing') === systemPlays ? undefined : next
    storeMotion(chosen)
    active?.follow(chosen)
    setMotion(chosen)
  }

  return (
    <>
      <div ref={host} className="listing-field" aria-hidden="true" />
      <FieldContext value={active ? { playing, toggle } : null}>{children}</FieldContext>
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
