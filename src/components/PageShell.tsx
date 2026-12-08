import type { MouseEvent, ReactNode } from 'react'
import Topbar from './Topbar'
import ListingField from './ListingField'
import SiteFooter from './SiteFooter'

interface PageShellProps {
  className?: string
  // On the listing: the drifting field as a band across the top of the page,
  // and the button that pauses it.
  band?: boolean
  // On a post, its slug: the footer's YouTube link is tagged with it (CRO-2).
  campaign?: string
  children: ReactNode
}

/*
  Every page's frame (A11Y-3): a link past the navigation to the page's
  content, the site header holding the navigation, the listing's band, the
  page's own content in <main id="main">, and the footer. The header and the
  footer sit beside <main>, not inside it, so each is a landmark of its own.
  The band's button follows the navigation in the tab order; the skip link
  goes past it to the content.
*/
export default function PageShell({ className, band = false, campaign, children }: PageShellProps) {
  return (
    <div className={className ? `blog-shell ${className}` : 'blog-shell'}>
      <a className="skip-link" href="#main" onClick={skipToMain}>Skip to content</a>
      <header className="site-header">
        <Topbar />
      </header>
      {band && <ListingField />}
      <main id="main" className="page-main" tabIndex={-1}>
        {children}
      </main>
      <SiteFooter campaign={campaign} />
    </div>
  )
}

// Focus the content without adding #main to the address: the router would
// take the new address for a navigation.
function skipToMain(event: MouseEvent<HTMLAnchorElement>) {
  const main = document.getElementById('main')
  if (!main) return
  event.preventDefault()
  main.focus()
}
