import { background, drift, type BackgroundHandle } from 'asciify-engine/kit'
import { fieldLook } from './fieldLook.mjs'

/*
  The field behind the page: small square cells drifting in slow, broad
  clouds, an ordered dither of one green (the --sprout token, read again when
  the scheme changes) over the page's tone. It fills the window and runs on
  behind the listing's hero, whose lines carry a halo and a scrim of the
  page's tone (App.css). The engine draws it with WebGL2, or on a 2D canvas
  where the browser has no hardware graphics.

  The reader can pause it and play it again (`Motion`). With no choice made,
  it follows the system: still under reduced motion, drifting otherwise.

  The field lies under the page's content, so the pointer reaches it only
  through the page round it: its moves are passed on, for the lantern that
  lights the cells under it. Returns how to follow a new choice, and what
  takes the field down again.
*/
export type Motion = 'playing' | 'paused' | undefined

export function mountListingField(host: HTMLElement, motion: Motion) {
  const look = () => ({ ...fieldLook.look, scale: cloudScale(host) })
  const field = background(host, {
    preset: drift,
    ...fieldLook,
    look: look(),
    cursor: 'lantern',
    reducedMotion: override(motion),
  })
  follow(field, motion)
  const resize = () => field.update({ look: look() })
  window.addEventListener('resize', resize)

  const page = host.parentElement!
  const pass = (event: PointerEvent) => {
    if (!event.isTrusted) return
    const { clientX, clientY, pointerId, pointerType } = event
    host.dispatchEvent(new PointerEvent(event.type, { clientX, clientY, pointerId, pointerType }))
  }
  page.addEventListener('pointermove', pass, { passive: true })
  page.addEventListener('pointerleave', pass)

  return {
    follow: (next: Motion) => follow(field, next),
    unmount: () => {
      window.removeEventListener('resize', resize)
      page.removeEventListener('pointermove', pass)
      page.removeEventListener('pointerleave', pass)
      field.destroy()
    },
  }
}

/*
  The engine sizes the clouds to the field's height: its scale counts them
  across it. fieldLook's scale is the one they had on the listing's band,
  clamp(360px, 56.25vw, 520px) tall. Filling a taller window, the field
  counts more of them, so each keeps that size and the window holds more
  of them rather than larger ones.
*/
function cloudScale(host: HTMLElement) {
  const bandHeight = Math.min(Math.max(360, 0.5625 * window.innerWidth), 520)
  return (fieldLook.look.scale * host.clientHeight) / bandHeight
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
