import { useSyncExternalStore } from 'react'

/*
  Glisse is ~52 KB gzipped whatever is imported from it: the bundle carries
  its whole stylesheet and marks itself side-effectful, so it does not tree
  shake. None of it is needed to paint or read the page. The chrome that
  uses it (top bar, compact menu, reading status) first paints with the
  hand-written CSS glass in App.css, and the library is fetched once the page
  has loaded and the main thread is idle. When it arrives, each surface lays
  a Glisse `Glass` under its own content, so nothing that holds focus is
  re-mounted.
*/

export type GlassComponent = typeof import('glisse')['Glass']

let glass: GlassComponent | null = null
let requested = false
const listeners = new Set<() => void>()

function load() {
  import('glisse').then(
    (module) => {
      glass = module.Glass
      for (const listener of listeners) listener()
    },
    () => {
      // Offline or blocked: the hand-written glass stays.
    },
  )
}

function request() {
  if (requested || typeof window === 'undefined') return
  requested = true
  const whenIdle = () => {
    if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(load, { timeout: 2000 })
    else window.setTimeout(load, 200)
  }
  if (document.readyState === 'complete') whenIdle()
  else window.addEventListener('load', whenIdle, { once: true })
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  request()
  return () => {
    listeners.delete(listener)
  }
}

/** Glisse's `Glass`, once the library has loaded after first paint; `null` before. */
export function useGlass(): GlassComponent | null {
  return useSyncExternalStore(subscribe, () => glass, () => null)
}

/** Whether Glisse's glass is in place, for the surface that hosts a `GlassPlate`. */
export function useGlisseReady(): boolean {
  return useGlass() !== null
}

function subscribeScroll(listener: () => void) {
  window.addEventListener('scroll', listener, { passive: true })
  return () => window.removeEventListener('scroll', listener)
}

/**
 * Where Glisse glass may bend what is behind it. Measured in Chromium, a bend
 * costs a frame while the page scrolls: under the marked photograph Glisse
 * re-filters the whole fixed layer each frame the bar's frost samples it, and
 * over unmarked content it re-runs an SVG backdrop filter. So the bar bends
 * the photograph only while the page rests at its top, where the bar is over
 * the sky; once the page scrolls the glass keeps its frost, tint and lit rim,
 * flat (`data-glisse-refraction="off"`, which Glisse picks up at any time).
 */
export function useRefractionAtRest(): 'on' | 'off' {
  const atTop = useSyncExternalStore(subscribeScroll, () => window.scrollY < 8, () => true)
  return atTop ? 'on' : 'off'
}
