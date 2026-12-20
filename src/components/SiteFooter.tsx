import { useLocation } from 'react-router-dom'
import SocialIcon from './SocialIcon'
import VisitCounter from './VisitCounter'
import { person } from '../lib/person.mjs'
import { youtubeLinkFrom } from '../lib/youtube.mjs'

const elsewhere = [
  { name: 'GitHub', icon: 'github', href: person.profiles.github },
  { name: 'LinkedIn', icon: 'linkedin', href: person.profiles.linkedin },
  { name: 'YouTube', icon: 'youtube', href: person.profiles.youtube },
] as const

/*
  The site footer: where to find the author elsewhere and the feed, in one
  quiet strip under every page. It follows the page's <main> (PageShell), so
  it is the page's contentinfo landmark. On a post, the YouTube link is
  tagged with the post's slug (CRO-2).
*/
export default function SiteFooter({ campaign }: { campaign?: string }) {
  const { pathname } = useLocation()
  if (pathname === '/social-card') return null

  return (
    <footer className="site-footer">
      <ul className="site-footer__links" aria-label="Elsewhere">
        {elsewhere.map((link) => (
          <li key={link.name}>
            <a
              href={campaign ? youtubeLinkFrom(campaign, link.href) : link.href}
              className="site-footer__link"
              target="_blank"
              rel="noopener noreferrer"
              aria-label={link.name}
            >
              <SocialIcon name={link.icon} />
            </a>
          </li>
        ))}
        <li>
          <a
            href="/rss.xml"
            className="site-footer__link site-footer__link--feed"
            type="application/rss+xml"
          >
            <SocialIcon name="rss" />
            <span>RSS</span>
          </a>
        </li>
      </ul>
      <VisitCounter />
    </footer>
  )
}
