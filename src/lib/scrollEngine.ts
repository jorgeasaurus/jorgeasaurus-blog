import type Lenis from 'lenis'
import { pinProgress } from './scrollMath'

/*
  The home page's one animation loop. Smooth scrolling advances first, then
  each pinned stage reads its own place and writes to its own elements;
  nothing the scroll moves goes through React. Smoothing is the only change
  to how the page scrolls, and there is none under reduced motion. The loop
  runs while the landing is on the page (startScroll) and no longer.
*/
type Frame = (time: number) => void

const reducedQuery = '(prefers-reduced-motion: reduce)'
const subscribers = new Set<Frame>()
let lenis: Lenis | null = null

/** Starts the loop. Returns what stops it and gives the scroll back to the browser. */
export function startScroll() {
  const reduced = window.matchMedia(reducedQuery)
  let stopped = false
  let request = 0

  // Smoothing is its own chunk; until it is in, the page scrolls as the
  // browser scrolls it.
  const follow = () => {
    lenis?.destroy()
    lenis = null
    if (reduced.matches) return
    void import('lenis').then(({ default: Smooth }) => {
      if (stopped || reduced.matches || lenis) return
      lenis = new Smooth({
        lerp: 0.09,
        smoothWheel: true,
        wheelMultiplier: 0.9,
        // The open menu scrolls by itself on a short window.
        prevent: (node) => node.id === 'primary-menu',
      })
      // It marks <html> with a class each time scrolling starts and stops, and
      // the field behind the page redraws on any class change there, even
      // while paused. Nothing here reads the marks, so they stay as they were.
      Object.assign(lenis, { updateClassName: () => {} })
    }, () => {})
  }
  follow()
  reduced.addEventListener('change', follow)

  const loop = (time: number) => {
    lenis?.raf(time)
    for (const frame of subscribers) frame(time)
    request = requestAnimationFrame(loop)
  }
  request = requestAnimationFrame(loop)

  return () => {
    stopped = true
    cancelAnimationFrame(request)
    reduced.removeEventListener('change', follow)
    lenis?.destroy()
    lenis = null
  }
}

export function onFrame(frame: Frame) {
  subscribers.add(frame)
  return () => {
    subscribers.delete(frame)
  }
}

/** Runs `render` for one pinned section, only while it is on screen and only when its progress moved. */
export function drive(section: HTMLElement, render: (p: number) => void) {
  let last = -1
  return onFrame(() => {
    const { p, rect, height } = pinProgress(section)
    if (rect.bottom < 0 || rect.top > height) return
    if (Math.abs(p - last) < 0.00005) return
    last = p
    render(p)
  })
}

/** Glides to an element on this page, or goes straight there under reduced motion. */
export function scrollToTarget(selector: string) {
  const target = document.querySelector<HTMLElement>(selector)
  if (!target) return
  if (lenis) lenis.scrollTo(target, { duration: 1.6 })
  else target.scrollIntoView()
}

/** Puts the page at `top` at once, ending a glide in progress. */
export function jumpTo(top: number) {
  lenis?.scrollTo(top, { immediate: true, force: true })
  window.scrollTo(0, top)
}
