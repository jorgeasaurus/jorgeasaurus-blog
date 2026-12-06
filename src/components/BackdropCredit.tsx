import { useLocation } from 'react-router-dom'
import SocialIcon from './SocialIcon'

const elsewhere = [
  { name: 'GitHub', icon: 'github', href: 'https://github.com/jorgeasaurus' },
  { name: 'LinkedIn', icon: 'linkedin', href: 'https://www.linkedin.com/in/jorgeasaurus/' },
  { name: 'YouTube', icon: 'youtube', href: 'https://www.youtube.com/@jorgeasaurus' },
] as const

/*
  The site footer: where to find the author elsewhere, the feed, and the
  photograph's credit, in one quiet strip under every page.
*/
export default function BackdropCredit() {
  const { pathname } = useLocation()
  if (pathname === '/social-card') return null

  return (
    <footer className="site-footer" role="contentinfo">
      <ul className="site-footer__links" aria-label="Elsewhere">
        {elsewhere.map((link) => (
          <li key={link.name}>
            <a
              href={link.href}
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
    </footer>
  )
}
