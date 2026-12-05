import { useSyncExternalStore } from 'react'

/*
  Glisse draws the floating chrome only (top bar, compact menu, reading
  status): a `Glass` laid under each surface's own content. It is ~48 KB
  gzipped and not needed to paint or read the page, so it is fetched once the
  page has loaded and the main thread is idle; until then, and if the fetch
  fails, the hand-written CSS glass in App.css paints. The controls are
  native elements and never use it.
*/

export type GlisseModule = typeof import('./glisseKit')
export type GlassComponent = GlisseModule['Glass']

let glisse: GlisseModule | null = null
let requested = false
const listeners = new Set<() => void>()

function load() {
  import('./glisseKit').then(
    (module) => {
      glisse = module
      for (const listener of listeners) listener()
    },
    () => {
      // Offline or blocked: the hand-written glass and native controls stay.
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

/** The Glisse module, once it has loaded after first paint; `null` before. */
export function useGlisse(): GlisseModule | null {
  return useSyncExternalStore(subscribe, () => glisse, () => null)
}

/** Glisse's `Glass`, once the library has loaded after first paint; `null` before. */
export function useGlass(): GlassComponent | null {
  return useGlisse()?.Glass ?? null
}

/** Whether Glisse's glass is in place, for the surface that hosts a `GlassPlate`. */
export function useGlisseReady(): boolean {
  return useGlisse() !== null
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

const lightQuery = '(prefers-color-scheme: light)'

function subscribeScheme(listener: () => void) {
  const media = window.matchMedia(lightQuery)
  media.addEventListener('change', listener)
  return () => media.removeEventListener('change', listener)
}

/**
 * The scheme Glisse's glass is drawn in, for the chrome's `data-theme`: light
 * only when the reader's system asks for light, as App.css's tokens are;
 * no preference stays dark. Read during the first render (the app renders on
 * the client only), so the glass never paints in the other scheme first, and
 * it follows a change of the system's setting while the page is open.
 */
export function useChromeTheme(): 'light' | 'dark' {
  return useSyncExternalStore(
    subscribeScheme,
    () => (window.matchMedia(lightQuery).matches ? 'light' : 'dark'),
    () => 'dark',
  )
}
