import { useEffect, useRef } from 'react'
import usePageMetadata from '../hooks/usePageMetadata'
import { fieldLook } from '../lib/fieldLook.mjs'

/*
  The site's link-preview card as a page: the listing's field, held still,
  quieted round the name and tagline. At 1200x630 it is the picture
  scripts/generate-og-cards.mjs draws for the card. The built page carries
  the band empty; the engine is fetched once the page is up.
*/
export default function SocialCard() {
  usePageMetadata('social-card')
  const band = useRef<HTMLDivElement>(null)
  const panel = useRef<HTMLElement>(null)

  useEffect(() => {
    let destroy: (() => void) | undefined
    let left = false
    void import('asciify-engine/kit').then(({ background, drift }) => {
      if (left || !band.current || !panel.current) return
      const field = background(band.current, {
        preset: drift,
        ...fieldLook,
        cursor: false,
        tap: false,
        clear: panel.current,
        reducedMotion: true,
      })
      destroy = () => field.destroy()
    })
    return () => {
      left = true
      destroy?.()
    }
  }, [])

  return (
    <main className="social-card-page" aria-label="Jorgeasaurus social preview">
      <div ref={band} className="social-card-field" aria-hidden="true" />
      <section ref={panel} className="social-card-panel" aria-label="Jorgeasaurus">
        <div className="social-card-brand">
          <span aria-hidden="true">&gt;</span>
          <h1>Jorgeasaurus</h1>
        </div>
        <p>Learn. Build. Automate.</p>
      </section>
    </main>
  )
}
