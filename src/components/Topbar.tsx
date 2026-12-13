import { useEffect, useRef, useState, useSyncExternalStore, type MouseEvent } from 'react'
import { Link, useLocation } from 'react-router-dom'
import SocialIcon from './SocialIcon'
import { FieldButton } from './ListingField'
import ThemeToggle from './ThemeToggle'
import { topicsPath } from '../lib/postSearch.mjs'

const menuId = 'primary-menu'
// A first-time reader's way in, and the list of topics, sit beside the
// pages every visit uses (CRO-4).
const primaryLinks = [
  { to: '/', label: 'Home' },
  { to: '/learn-intune-powershell-automation', label: 'Start here' },
  { to: topicsPath, label: 'Topics' },
  { to: '/projects', label: 'Projects' },
  { to: '/about', label: 'About' },
] as const
// The compact layout's query in App.css, in em to follow the font size.
const compactQuery = '(max-width: 52.5em)'
let focusMenuAfterNavigation = false

function subscribeCompact(onChange: () => void) {
  const media = window.matchMedia(compactQuery)
  media.addEventListener('change', onChange)
  return () => media.removeEventListener('change', onChange)
}

const compactNow = () => window.matchMedia(compactQuery).matches
// The built HTML is drawn compact, the menu closed: a wider window shows the
// links whatever `hidden` says (App.css), and a phone does not show the open
// menu before the script runs. Hydration starts from the same answer.
const compactInBuiltHtml = () => true

export default function Topbar() {
  const { pathname, key: locationKey } = useLocation()
  const [openFor, setOpenFor] = useState<string | null>(null)
  const open = openFor === locationKey
  const compact = useSyncExternalStore(subscribeCompact, compactNow, compactInBuiltHtml)
  const navRef = useRef<HTMLElement | null>(null)
  const seenKeyRef = useRef(locationKey)
  const wasOpenRef = useRef(false)

  useEffect(() => {
    if (!focusMenuAfterNavigation) return
    focusMenuAfterNavigation = false
    if (!window.matchMedia(compactQuery).matches) return
    const nav = navRef.current
    requestAnimationFrame(() => {
      nav?.querySelector<HTMLButtonElement>('.nav-toggle')?.focus()
    })
  }, [])

  useEffect(() => {
    const keyChanged = seenKeyRef.current !== locationKey
    const wasOpen = wasOpenRef.current
    seenKeyRef.current = locationKey
    wasOpenRef.current = open
    if (!keyChanged || !wasOpen) return
    focusMenuAfterNavigation = false
    queueMicrotask(() => {
      setOpenFor((current) => (current === locationKey ? current : null))
    })
    const nav = navRef.current
    if (!nav || !window.matchMedia(compactQuery).matches) return
    const active = document.activeElement
    if (active instanceof HTMLElement && active !== document.body && !nav.contains(active)) return
    requestAnimationFrame(() => {
      nav.querySelector<HTMLButtonElement>('.nav-toggle')?.focus()
    })
  }, [locationKey, open])

  useEffect(() => {
    const media = window.matchMedia(compactQuery)
    const nav = navRef.current
    const lastNavFocus = { current: null as HTMLElement | null }
    const remember = (event: FocusEvent) => {
      if (event.target instanceof HTMLElement) lastNavFocus.current = event.target
    }
    nav?.addEventListener('focusin', remember)
    const apply = () => {
      const next = media.matches
      const bar = navRef.current
      const active = document.activeElement
      const displaced = active == null || active === document.body || active === document.documentElement
      const candidate = active instanceof HTMLElement && bar?.contains(active)
        ? active
        : displaced ? lastNavFocus.current : null
      if (!next) setOpenFor(null)
      if (!bar || !(candidate instanceof HTMLElement) || !bar.contains(candidate)) return
      const moveToMenu = next && Boolean(candidate.closest(`#${menuId}`))
      const moveToLink = !next && candidate.classList.contains('nav-toggle')
      if (!moveToMenu && !moveToLink) return
      requestAnimationFrame(() => {
        const target = moveToMenu
          ? bar.querySelector<HTMLElement>('.nav-toggle')
          : bar.querySelector<HTMLElement>(`#${menuId} a`)
        target?.focus()
      })
    }
    media.addEventListener('change', apply)
    return () => {
      media.removeEventListener('change', apply)
      nav?.removeEventListener('focusin', remember)
    }
  }, [])

  useEffect(() => {
    if (!open) return
    function onKey(event: KeyboardEvent) {
      if (event.key !== 'Escape') return
      setOpenFor(null)
      navRef.current?.querySelector<HTMLButtonElement>('.nav-toggle')?.focus()
    }
    function onPointer(event: PointerEvent) {
      const nav = navRef.current
      if (!nav || !(event.target instanceof Node) || nav.contains(event.target)) return
      const target = event.target instanceof Element ? event.target : null
      const takesFocus = Boolean(target?.closest('a, button, input, select, textarea, summary, [tabindex]:not([tabindex="-1"])'))
      setOpenFor(null)
      if (!takesFocus) nav.querySelector<HTMLButtonElement>('.nav-toggle')?.focus()
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onPointer)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onPointer)
    }
  }, [open])

  // Home and a topic hub are one listing that is not remounted between them,
  // so the listing's own scroll to the top on arrival does not run.
  function scrollListingToTop(event: MouseEvent<HTMLAnchorElement>) {
    if (
      (pathname !== '/' && !pathname.startsWith(`${topicsPath}/`)) ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    ) return
    window.scrollTo(0, 0)
  }

  function closeFromLink(event: MouseEvent<HTMLDivElement>) {
    const anchor = (event.target as Element).closest('a')
    if (!anchor) return
    const modified = event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey
    setOpenFor(null)
    if (!compact) return
    const url = new URL(anchor.href, window.location.href)
    const clientRoute = !modified
      && anchor.target !== '_blank'
      && url.origin === window.location.origin
      && url.pathname !== window.location.pathname
    if (clientRoute) {
      focusMenuAfterNavigation = true
      return
    }
    const nav = navRef.current
    requestAnimationFrame(() => {
      nav?.querySelector<HTMLButtonElement>('.nav-toggle')?.focus()
    })
  }

  return (
    <nav
      className="topbar glass-panel"
      aria-label="Primary navigation"
      ref={navRef}
    >
      <Link to="/" className="brand-link" onClick={scrollListingToTop}>
        <span className="brand-prompt" aria-hidden="true">&gt;</span>
        <span className="brand-name">Jorgeasaurus</span>
      </Link>
      <button
        className="nav-toggle"
        type="button"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpenFor((value) => (value === locationKey ? null : locationKey))}
      >
        Menu
      </button>
      <div className="topbar-menu">
        <div
          id={menuId}
          className="topbar-links"
          hidden={compact && !open}
          onClickCapture={closeFromLink}
        >
          {primaryLinks.map((link) => {
            const current = pathname === link.to
            return (
              <Link
                key={link.to}
                to={link.to}
                className={`nav-link${link.to === '/' ? ' nav-link--home' : ''}${current ? ' nav-link--active' : ''}`}
                aria-current={current ? 'page' : undefined}
                onClick={link.to === '/' ? scrollListingToTop : undefined}
              >
                {link.label}
              </Link>
            )
          })}
          <a href="/rss.xml" className="nav-link nav-link--feed" type="application/rss+xml">
            <SocialIcon name="rss" />
            <span>RSS</span>
          </a>
        </div>
      </div>
      <div className="topbar-controls">
        <ThemeToggle />
        <FieldButton />
      </div>
    </nav>
  )
}
