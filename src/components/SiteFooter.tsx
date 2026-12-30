import { useLocation } from 'react-router-dom'
import BrandMark from './BrandMark'
import SocialIcon from './SocialIcon'
import VisitCounter from './VisitCounter'
import { person } from '../lib/person.mjs'
import { siteYear } from '../lib/siteYear'
import { youtubeLinkFrom } from '../lib/youtube.mjs'

const elsewhere = [
  { name: 'GitHub', icon: 'github', href: person.profiles.github },
  { name: 'LinkedIn', icon: 'linkedin', href: person.profiles.linkedin },
  { name: 'YouTube', icon: 'youtube', href: person.profiles.youtube },
] as const

/*
  The site footer: Swiss colophon mark on the left, social destinations,
  feed, and visit counter on the right. Follows <main> in PageShell as the
  page's single contentinfo landmark. On a post, the YouTube link is tagged
  with the post's slug (CRO-2).
*/
export default function SiteFooter({ campaign }: { campaign?: string }) {
  const { pathname } = useLocation()
  if (pathname === '/social-card') return null

  return (
    <footer className="site-footer">
      <div className="site-footer__brand" aria-hidden="true">
        <BrandMark className="brand-mark--footer" />
        <span className="site-footer__colophon">&copy; {siteYear} / Jorgeasaurus</span>
      </div>
      <div className="site-footer__right">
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
      </div>
    </footer>
  )
}
