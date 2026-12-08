import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { ControlButton } from './Controls'
import { IconPause, IconPlay } from './Icons'
import type { Motion } from '../lib/listingField'

/*
  The listing's band (src/lib/listingField.ts), and the button that pauses
  and plays it (WCAG 2.2.2). The built page carries the band empty; the
  field's code is its own chunk, fetched once the page is up, and the field
  is taken down when the listing leaves, even if it leaves before the chunk
  arrives. The button comes with the field.

  The reader's choice is kept only where it differs from what the system
  asks (still under reduced motion, moving otherwise), and it ends when the
  system's setting changes, so a reader who later turns reduced motion on is
  not held to an old "play".
*/
const motionKey = 'listing-field-motion'
const reducedQuery = '(prefers-reduced-motion: reduce)'

function subscribeReduced(onChange: () => void) {
  const media = window.matchMedia(reducedQuery)
  media.addEventListener('change', onChange)
  return () => media.removeEventListener('change', onChange)
}

const reducedNow = () => window.matchMedia(reducedQuery).matches
// The button is drawn only once the field is up, after hydration.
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

export default function ListingField() {
  const band = useRef<HTMLDivElement>(null)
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
    let unmount: (() => void) | undefined
    let left = false
    void import('../lib/listingField').then(({ mountListingField }) => {
      const hero = band.current?.parentElement?.querySelector<HTMLElement>('.listing-hero')
      if (left || !band.current || !hero) return
      // A kept choice the system now asks for anyway is no longer a choice.
      let stored = storedMotion()
      if (stored && (stored === 'paused') === reducedNow()) {
        stored = undefined
        storeMotion(undefined)
      }
      const mounted = mountListingField(band.current, hero, stored)
      unmount = mounted.unmount
      follow.current = mounted.follow
      setMotion(stored)
      setField(mounted)
    })
    return () => {
      left = true
      follow.current = undefined
      unmount?.()
    }
  }, [])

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
      <div ref={band} className="listing-field" aria-hidden="true" />
      {field && (
        <ControlButton
          className="listing-field__toggle"
          icon={playing ? <IconPause /> : <IconPlay />}
          aria-label={playing ? 'Pause background animation' : 'Play background animation'}
          onClick={toggle}
        />
      )}
    </>
  )
}
