import usePageMetadata from '../hooks/usePageMetadata'
import BrandMark from '../components/BrandMark'
import { siteYear } from '../lib/siteYear'

/*
  The site's link-preview card as a page: pure white poster ground with bold
  Forest Green Swiss typography, kinetic concentric ring emblem, and stadium
  pill badge. Matches the PNG cards scripts/generate-og-cards.mjs draws.
*/
export default function SocialCard() {
  usePageMetadata('social-card')

  return (
    <main className="social-card-page" aria-label="Jorgeasaurus social preview">
      <section className="social-card-panel" aria-label="Jorgeasaurus">
        <div className="social-card-brand">
          <h1>Jorgeasaurus</h1>
          <BrandMark className="social-card-mark" />
        </div>
        <div className="social-card-row">
          <span className="social-card-pill">Field Notes</span>
          <span className="social-card-dash" aria-hidden="true">&mdash;</span>
          <p className="social-card-tagline">Learn. Build. Automate.</p>
        </div>
        <div className="social-card-foot" aria-hidden="true">
          <span>Endpoint Systems Dept.</span>
          <span>&copy; {siteYear} / jorgeasaur.us</span>
        </div>
      </section>
    </main>
  )
}
