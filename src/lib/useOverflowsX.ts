import { useLayoutEffect, useState, type RefObject } from 'react'

/*
  True while the element's content is wider than its box. Measured on mount,
  when the box resizes, and when a late font swap changes the glyph widths
  without resizing it.
*/
export function useOverflowsX(ref: RefObject<HTMLElement | null>) {
  const [overflows, setOverflows] = useState(false)

  useLayoutEffect(() => {
    const element = ref.current
    if (!element) return
    const measure = () => setOverflows(element.scrollWidth > element.clientWidth + 1)
    measure()
    const fonts = document.fonts
    fonts?.addEventListener?.('loadingdone', measure)
    const observer = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(measure)
    observer?.observe(element)
    return () => {
      fonts?.removeEventListener?.('loadingdone', measure)
      observer?.disconnect()
    }
  }, [ref])

  return overflows
}
