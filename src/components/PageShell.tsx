import type { MouseEvent, ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import Topbar from './Topbar'
import { FieldButton } from './ListingField'
import SiteFooter from './SiteFooter'
import { showsField } from '../lib/fieldPages'

interface PageShellProps {
  className?: string
  // On a post, its slug: the footer's YouTube link is tagged with it (CRO-2).
  campaign?: string
  children: ReactNode
}

/*
  Every page's frame (A11Y-3): a link past the navigation to the page's
  content, the site header holding the navigation, the button that pauses
  the drifting field on a page it lies behind, the page's own content in
  <main id="main">, and the footer. The header and the footer sit beside
  <main>, not inside it, so each is a landmark of its own. The field's button
  follows the navigation in the tab order; the skip link goes past it to the
  content. On a page with the field, the content leaves the button a row of
  its own above it.
*/
export default function PageShell({ className, campaign, children }: PageShellProps) {
  const field = showsField(useLocation().pathname)
  const classes = ['blog-shell', field && 'blog-shell--field', className].filter(Boolean).join(' ')
  return (
    <div className={classes}>
      <a className="skip-link" href="#main" onClick={skipToMain}>Skip to content</a>
      <header className="site-header">
        <Topbar />
      </header>
      <FieldButton />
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
