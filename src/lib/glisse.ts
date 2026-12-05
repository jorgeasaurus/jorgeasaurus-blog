import { useEffect, useRef, useState, useSyncExternalStore, type RefObject } from 'react'
import { flushSync } from 'react-dom'

/*
  Glisse is ~49 KB gzipped for the four components the site draws
  (./glisseKit.ts names them; the bundle carries its whole stylesheet whatever
  is imported). None of it is needed to paint or read the page. Everything that uses
  it first paints without it: the chrome (top bar, compact menu, reading
  status) with the hand-written CSS glass in App.css, and the controls as
  native elements drawn to Glisse's own geometry (see Controls.tsx). The
  library is fetched once the page has loaded and the main thread is idle.
  When it arrives, each chrome surface lays a Glisse `Glass` under its own
  content, and each group of controls trades its native elements for Glisse's
  at the reader's next input that does not touch the group (see
  useGlisseControls), so nothing a reader is using is re-mounted under them.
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

/**
 * Glisse's controls for one group of controls (a form, a row of buttons, a
 * dialog), or `null` while the group should keep its native elements.
 *
 * A Glisse control is a different element from the native one it replaces,
 * so trading one for the other re-mounts it. A group that mounts after the
 * library has loaded starts with Glisse's controls. A group already on the
 * page trades its controls only inside the reader's own input, and only when
 * nothing in the group has focus or is being pressed: the first pointer move,
 * press, wheel turn or key press after the library arrives, or focus leaving
 * the group. Nothing is traded on a timer, so a control never changes under a
 * reader between two of their own steps (nor under a script driving the page),
 * and a focused control, a half-typed value or a press is never re-mounted.
 * Until then the native controls are drawn to Glisse's geometry and glass.
 */
export function useGlisseControls(ref: RefObject<HTMLElement | null>): GlisseModule | null {
  const module = useGlisse()
  const [adopted, setAdopted] = useState(() => module !== null)
  // Whether a press that began in the group is still down: tracked from the
  // group's mount, so a press already under way when the library arrives counts.
  const pressing = useRef(false)

  useEffect(() => {
    if (adopted) return
    const root = ref.current
    if (!root) return
    const press = (event: Event) => {
      if (event.target instanceof Node && root.contains(event.target)) pressing.current = true
    }
    const release = () => {
      pressing.current = false
    }
    window.addEventListener('pointerdown', press, { capture: true, passive: true })
    window.addEventListener('pointerup', release, true)
    window.addEventListener('pointercancel', release, true)
    return () => {
      window.removeEventListener('pointerdown', press, { capture: true })
      window.removeEventListener('pointerup', release, true)
      window.removeEventListener('pointercancel', release, true)
    }
  }, [adopted, ref])

  useEffect(() => {
    if (!module || adopted) return
    const root = ref.current
    if (!root) return
    let done = false
    const busy = () => pressing.current || root.contains(document.activeElement)
    const adopt = () => {
      if (done || busy()) return
      done = true
      flushSync(() => setAdopted(true))
    }
    const onInput = (event: Event) => {
      // A press in the group keeps it native until the press and focus have left.
      if (event.type === 'pointerdown' && event.target instanceof Node && root.contains(event.target)) return
      adopt()
    }
    const onFocusOut = (event: FocusEvent) => {
      if (event.relatedTarget instanceof Node && root.contains(event.relatedTarget)) return
      // Not when the window itself lost focus: the control gets it back.
      if (!document.hasFocus()) return
      // Once this focus change has finished.
      queueMicrotask(adopt)
    }
    const inputs = ['pointermove', 'pointerdown', 'wheel', 'keydown'] as const
    for (const type of inputs) window.addEventListener(type, onInput, { capture: true, passive: true })
    root.addEventListener('focusout', onFocusOut)
    return () => {
      done = true
      for (const type of inputs) window.removeEventListener(type, onInput, { capture: true })
      root.removeEventListener('focusout', onFocusOut)
    }
  }, [module, adopted, ref])

  return adopted ? module : null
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
