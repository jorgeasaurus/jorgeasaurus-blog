import { background, drift, type BackgroundHandle } from 'asciify-engine/kit'

/*
  The listing's band: a field of small square cells drifting in slow, broad
  clouds, an ordered dither of one green (the --sprout token, read again when
  the scheme changes) over the page's tone. It quiets around the hero, so the
  site's name and tagline sit on the page's tone itself. The engine draws it
  with WebGL2, or on a 2D canvas where the browser has no hardware graphics,
  and stops drawing while the band is off screen.

  The reader can pause it and play it again (`Motion`). With no choice made,
  it follows the system: still under reduced motion, drifting otherwise.

  The band lies under the page's content, so the pointer reaches it only
  through the shell: its moves are passed on, for the lantern that lights the
  cells under it. Returns how to follow a new choice, and what takes the
  field down again.
*/
export type Motion = 'playing' | 'paused' | undefined

export function mountListingField(band: HTMLElement, hero: HTMLElement, motion: Motion) {
  const field = background(band, {
    preset: drift,
    palette: '--sprout',
    cellSize: 5,
    cursor: 'lantern',
    clear: hero,
    look: { mark: 'bayer', scale: 2, cellAspect: 1 },
    reducedMotion: override(motion),
  })
  follow(field, motion)

  const shell = band.parentElement!
  const pass = (event: PointerEvent) => {
    if (!event.isTrusted) return
    const { clientX, clientY, pointerId, pointerType } = event
    band.dispatchEvent(new PointerEvent(event.type, { clientX, clientY, pointerId, pointerType }))
  }
  shell.addEventListener('pointermove', pass, { passive: true })
  shell.addEventListener('pointerleave', pass)

  return {
    follow: (next: Motion) => follow(field, next),
    unmount: () => {
      shell.removeEventListener('pointermove', pass)
      shell.removeEventListener('pointerleave', pass)
      field.destroy()
    },
  }
}

// Reduced motion as the engine takes it: held still, moving, or the system's.
function override(motion: Motion) {
  return motion === undefined ? undefined : motion === 'paused'
}

/*
  Paused, the field holds the frame it shows. On the WebGL path pause() holds
  it and stops drawing. On the 2D path a resize clears a paused canvas and
  nothing draws it again, so there the field is held as under reduced motion,
  which draws the same moment again at the new size.
*/
function follow(field: BackgroundHandle, motion: Motion) {
  if (motion === 'paused') {
    if (field.field) field.pause()
    else field.update({ reducedMotion: true })
    return
  }
  field.update({ reducedMotion: override(motion) })
  field.play()
}
