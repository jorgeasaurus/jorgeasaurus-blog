import { use, useEffect, useLayoutEffect, useRef } from 'react'
import { featuredProjects, repositoryProjects } from '../../content/projects'
import { FieldContext } from '../../lib/fieldControl'
import { fitText } from '../../lib/fitText'
import { siteName } from '../../lib/pageMetadata.mjs'
import { watchReveals } from '../../lib/reveals'
import { startScroll } from '../../lib/scrollEngine'
import ControlPlane from './ControlPlane'
import ConvergenceStage from './ConvergenceStage'
import Instruments from './Instruments'
import Manifesto from './Manifesto'

const tools = featuredProjects.length + repositoryProjects.length

/*
  What the home page opens with, above its listing: the field the scroll
  reconciles, a word from the author, the circuit the scroll draws, the
  tools, and the site's name, whose ground clears to the drifting field the
  listing lies on. All of it is on the page's own opaque tone.
*/
export default function Landing({ notes }: { notes: number }) {
  const root = useRef<HTMLDivElement>(null)
  const name = useRef<HTMLSpanElement>(null)
  const apron = useRef<HTMLDivElement>(null)
  const cover = use(FieldContext)?.cover

  // Before paint, and undone before whatever replaces the landing is laid
  // out: no glide in progress outlives it.
  useLayoutEffect(() => startScroll(), [])
  useEffect(() => watchReveals(root.current!), [])
  useEffect(() => fitText(name.current!), [])

  // The drifting field is held still while the landing covers it.
  useEffect(() => {
    if (!cover || !('IntersectionObserver' in window)) return
    const observer = new IntersectionObserver(([{ isIntersecting, boundingClientRect }]) => {
      cover(!isIntersecting && boundingClientRect.top > 0)
    })
    observer.observe(apron.current!)
    return () => {
      observer.disconnect()
      cover(false)
    }
  }, [cover])

  return (
    <div className="landing" ref={root}>
      <ConvergenceStage notes={notes} tools={tools} />
      <Manifesto />
      <ControlPlane tools={tools} />
      <Instruments tools={tools} />
      <div className="wordmark" aria-hidden="true">
        <span ref={name}>{siteName}</span>
      </div>
      <div className="apron" ref={apron} aria-hidden="true" />
    </div>
  )
}
