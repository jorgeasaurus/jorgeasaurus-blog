import { useLocation } from 'react-router-dom'
import SocialIcon from './SocialIcon'
import { person } from '../lib/person.mjs'
import { youtubeLinkFrom } from '../lib/youtube.mjs'

const elsewhere = [
  { name: 'GitHub', icon: 'github', href: person.profiles.github },
  { name: 'LinkedIn', icon: 'linkedin', href: person.profiles.linkedin },
  { name: 'YouTube', icon: 'youtube', href: person.profiles.youtube },
] as const

/*
  The site footer: where to find the author elsewhere and the feed, in one
  quiet strip under every page, and on the home page, where the photograph
  shows, its credit. It follows the page's <main> (PageShell), so it is the
  page's contentinfo landmark. On a post, the YouTube link is tagged with the
  post's slug (CRO-2).
*/
export default function SiteFooter({ campaign, credit }: { campaign?: string, credit: boolean }) {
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
      {credit && (
        <p className="backdrop-credit">
          Backdrop:{' '}
          <a
            href="https://commons.wikimedia.org/wiki/File:Colchuck_Lake_(11_October_2024)_10.jpg"
            target="_blank"
            rel="noopener noreferrer"
          >
            Colchuck Lake
          </a>
          {' '}by{' '}
          <a
            href="https://commons.wikimedia.org/wiki/User:Buidhe"
            target="_blank"
            rel="noopener noreferrer"
          >
            Buidhe
          </a>
          {', '}
          <a
            href="https://creativecommons.org/licenses/by-sa/4.0/"
            target="_blank"
            rel="noopener noreferrer"
          >
            CC BY-SA 4.0
          </a>
          {' '}(cropped to 16:9, WebP)
        </p>
      )}
    </footer>
  )
}
