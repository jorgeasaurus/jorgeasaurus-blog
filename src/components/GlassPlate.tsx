import { createElement } from 'react'
import { useGlass } from '../lib/glisse'

/**
 * A Glisse `Glass` laid under the content of the surface that holds it, once
 * the library has loaded. It takes its shape from the host's border radius
 * (`border-radius: inherit` in App.css) and holds no content of its own, so
 * the host's links, buttons and text are never re-mounted when it arrives.
 */
export default function GlassPlate() {
  const Glass = useGlass()
  if (!Glass) return null
  return createElement(Glass, { className: 'glass-plate', 'aria-hidden': true })
}
