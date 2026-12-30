import { createContext, use, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { ControlButton } from './Controls'
import { IconPause, IconPlay } from './Icons'
import type { Motion } from '../lib/listingField'

/*
  Hero-contained drifting Bayer-dithered ASCII field and its WCAG 2.2.2
  pause/play toggle in the top bar. ListingField provides the controller
  context around a page that includes <HeroFieldBackdrop /> inside its poster
  hero; on pages without a hero field, FieldButton renders nothing.
*/
const motionKey = 'listing-field-motion'
const reducedQuery = '(prefers-reduced-motion: reduce)'
const compactQuery = '(max-width: 767px)'

interface FieldPlayback {
  playing: boolean
  toggle: () => void
}

const FieldStateContext = createContext<FieldPlayback | null>(null)
const FieldHostContext = createContext<((node: HTMLDivElement | null) => void) | null>(null)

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
const fieldWantedNow = () => !compactNow()
const reducedInBuiltHtml = () => false
const fieldWantedInBuiltHtml = () => false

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
  const [hostNode, setHostNode] = useState<HTMLDivElement | null>(null)
  const [field, setField] = useState<{ follow: (motion: Motion) => void }>()
  const [motion, setMotion] = useState<Motion>()
  const reduced = useSyncExternalStore(subscribeReduced, reducedNow, reducedInBuiltHtml)
  const wanted = useSyncExternalStore(subscribeFieldGate, fieldWantedNow, fieldWantedInBuiltHtml)
  const follow = useRef<(motion: Motion) => void>(undefined)

  const registerHost = useCallback((node: HTMLDivElement | null) => {
    setHostNode(node)
  }, [])

  useEffect(() => subscribeReduced(() => {
    storeMotion(undefined)
    setMotion(undefined)
    follow.current?.(undefined)
  }), [])

  useEffect(() => {
    if (!wanted || !hostNode) return
    let unmount: (() => void) | undefined
    let left = false
    let idle = 0
    let timer = 0
    const mount = () => {
      void import('../lib/listingField').then(({ mountListingField }) => {
        if (left || !hostNode || !hostNode.isConnected) return
        let stored = storedMotion()
        if (stored && (stored === 'paused') === reducedNow()) {
          stored = undefined
          storeMotion(undefined)
        }
        const mounted = mountListingField(hostNode, stored)
        unmount = mounted.unmount
        follow.current = mounted.follow
        setMotion(stored)
        setField(mounted)
      })
    }
    const whenIdle = () => {
      if (typeof requestIdleCallback === 'function') idle = requestIdleCallback(mount, { timeout: 1200 })
      else timer = setTimeout(mount, 150)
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
  }, [wanted, hostNode])

  const activeField = wanted && hostNode ? field : undefined
  const systemPlays = !reduced
  const playing = motion ? motion === 'playing' : systemPlays

  const playback = useMemo<FieldPlayback | null>(() => {
    if (!activeField) return null
    return {
      playing,
      toggle: () => {
        const next = playing ? 'paused' : 'playing'
        const chosen = (next === 'playing') === systemPlays ? undefined : next
        storeMotion(chosen)
        activeField.follow(chosen)
        setMotion(chosen)
      },
    }
  }, [activeField, playing, systemPlays])

  return (
    <FieldHostContext value={registerHost}>
      <FieldStateContext value={playback}>
        {children}
      </FieldStateContext>
    </FieldHostContext>
  )
}

export function HeroFieldBackdrop() {
  const registerHost = use(FieldHostContext)
  const hostRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!registerHost) return
    registerHost(hostRef.current)
    return () => registerHost(null)
  }, [registerHost])

  if (!registerHost) return null
  return <div ref={hostRef} className="listing-field" aria-hidden="true" />
}

const subscribeNever = () => () => {}

export function FieldButton() {
  const playback = use(FieldStateContext)
  const hydrated = useSyncExternalStore(subscribeNever, () => true, () => false)
  if (!playback || !hydrated) return null
  return (
    <ControlButton
      className="listing-field__toggle"
      icon={playback.playing ? <IconPause /> : <IconPlay />}
      aria-label={playback.playing ? 'Pause background animation' : 'Play background animation'}
      onClick={playback.toggle}
    />
  )
}
