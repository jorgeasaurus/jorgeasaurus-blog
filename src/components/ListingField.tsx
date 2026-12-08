import { useEffect, useRef } from 'react'

/*
  The listing's band (src/lib/listingField.ts). The built page carries the
  band empty; the field's code is its own chunk, fetched once the page is up,
  and the field is taken down when the listing leaves, even if it leaves
  before the chunk arrives.
*/
export default function ListingField() {
  const band = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let unmount: (() => void) | undefined
    let left = false
    void import('../lib/listingField').then(({ mountListingField }) => {
      const hero = band.current?.parentElement?.querySelector<HTMLElement>('.listing-hero')
      if (left || !band.current || !hero) return
      unmount = mountListingField(band.current, hero)
    })
    return () => {
      left = true
      unmount?.()
    }
  }, [])

  return <div ref={band} className="listing-field" aria-hidden="true" />
}
