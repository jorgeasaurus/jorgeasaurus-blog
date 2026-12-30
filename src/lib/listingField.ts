import { background, drift, type BackgroundHandle } from 'asciify-engine/kit'
import { subscribeColorScheme } from './colorScheme'
import { fieldLook } from './fieldLook.mjs'

/*
  The drifting Bayer-dithered field inside the Swiss poster hero band:
  small square cells drifting in slow, broad clouds in the --sprout Forest
  Green token, reacting softly to the pointer via asciify-engine's lantern.
  Contained inside .listing-hero so reading prose and the archive stay on pure
  stark paper.
*/
export type Motion = 'playing' | 'paused' | undefined

export function mountListingField(host: HTMLElement, motion: Motion) {
  const surface = host.parentElement
  if (!host.isConnected || !surface) {
    return {
      follow: () => {},
      unmount: () => {},
    }
  }
  const look = () => ({ ...fieldLook.look, scale: cloudScale(host) })
  const field = background(host, {
    preset: drift,
    ...fieldLook,
    look: look(),
    cursor: 'lantern',
    reducedMotion: override(motion),
  })
  follow(field, motion)

  const syncSize = () => {
    field.update({ look: look() })
  }
  const resizeObserver = typeof ResizeObserver !== 'undefined'
    ? new ResizeObserver(syncSize)
    : null
  resizeObserver?.observe(host)
  window.addEventListener('resize', syncSize)

  const readSprout = () => getComputedStyle(host).getPropertyValue('--sprout').trim()
  let lastSprout = readSprout()
  const syncTheme = () => {
    const nextSprout = readSprout()
    if (!nextSprout || nextSprout === lastSprout) return
    lastSprout = nextSprout
    field.update({})
  }
  const unsubscribeScheme = subscribeColorScheme(syncTheme)
  const schemeObserver = typeof MutationObserver !== 'undefined'
    ? new MutationObserver(syncTheme)
    : null
  schemeObserver?.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-color-scheme'],
  })

  const pass = (event: PointerEvent) => {
    if (!event.isTrusted) return
    const { clientX, clientY, pointerId, pointerType } = event
    host.dispatchEvent(new PointerEvent(event.type, { clientX, clientY, pointerId, pointerType }))
  }
  surface.addEventListener('pointermove', pass, { passive: true })
  surface.addEventListener('pointerleave', pass)

  return {
    follow: (next: Motion) => follow(field, next),
    unmount: () => {
      resizeObserver?.disconnect()
      window.removeEventListener('resize', syncSize)
      unsubscribeScheme()
      schemeObserver?.disconnect()
      surface.removeEventListener('pointermove', pass)
      surface.removeEventListener('pointerleave', pass)
      field.destroy()
    },
  }
}

function cloudScale(host: HTMLElement) {
  const height = Math.max(host.clientHeight, 180)
  return Math.max(1.2, (fieldLook.look.scale * height) / 340)
}

function override(motion: Motion) {
  return motion === undefined ? undefined : motion === 'paused'
}

function follow(field: BackgroundHandle, motion: Motion) {
  if (motion === 'paused') {
    if (field.field) field.pause()
    else field.update({ reducedMotion: true })
    return
  }
  field.update({ reducedMotion: override(motion) })
  field.play()
}
