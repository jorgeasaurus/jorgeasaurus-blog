import { background, drift } from 'asciify-engine/kit'

/*
  The listing's band: a field of small square cells drifting in slow, broad
  clouds, an ordered dither of one green (the --sprout token, read again when
  the scheme changes) over the page's tone. It quiets around the hero, so the
  site's name and tagline sit on the page's tone itself, and it is still
  under reduced motion. The engine draws it with WebGL2, or on a 2D canvas
  where the browser has no hardware graphics, and stops drawing while the
  band is off screen.

  The band lies under the page's content, so the pointer reaches it only
  through the shell: its moves are passed on, for the lantern that lights the
  cells under it. Returns what takes the field down again.
*/
export function mountListingField(band: HTMLElement, hero: HTMLElement) {
  const field = background(band, {
    preset: drift,
    palette: '--sprout',
    cellSize: 5,
    cursor: 'lantern',
    clear: hero,
    look: { mark: 'bayer', scale: 2, cellAspect: 1 },
  })

  const shell = band.parentElement!
  const pass = (event: PointerEvent) => {
    if (!event.isTrusted) return
    const { clientX, clientY, pointerId, pointerType } = event
    band.dispatchEvent(new PointerEvent(event.type, { clientX, clientY, pointerId, pointerType }))
  }
  shell.addEventListener('pointermove', pass, { passive: true })
  shell.addEventListener('pointerleave', pass)

  return () => {
    shell.removeEventListener('pointermove', pass)
    shell.removeEventListener('pointerleave', pass)
    field.destroy()
  }
}
