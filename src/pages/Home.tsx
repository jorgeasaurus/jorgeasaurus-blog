import { useEffect, useLayoutEffect, useRef } from 'react'
import usePageMetadata from '../hooks/usePageMetadata'
import { useScrollToTopOnArrival } from '../hooks/useArrivalScroll'
import { Link, Navigate, useLocation, useNavigationType, useParams } from 'react-router-dom'
import PostCard from '../components/PostCard'
import PostArchive from '../components/PostArchive'
import PostFilters, { searchFieldId } from '../components/PostFilters'
import { ControlButton } from '../components/Controls'
import { useListingSearch } from '../hooks/useListingSearch'
import NewsletterSignup from '../components/NewsletterSignup'
import Landing from '../components/landing/Landing'
import NotFound from './NotFound'
import { sortPostsByDate } from '../lib/posts'
import { legacyListingRedirect, searchPosts } from '../lib/postSearch.mjs'
import { readingMinutes } from '../lib/readingTime'
import { topicBySlug } from '../lib/siteTopics'
import type { Topic } from '../lib/topics.mjs'
import posts from '../content/posts'
import { siteName, siteTagline } from '../lib/pageMetadata.mjs'
import PageShell from '../components/PageShell'
import { landing as landingCopy } from '../content/landing'

const allPosts = sortPostsByDate(posts)

/*
  The listing: every note at /, or one topic's at /topics/<slug> (SEO-3). An
  address from before the hubs (`/?category=`, `/?tag=`, `/?page=`) moves to
  the one that replaced it; main.tsx does the same on a first load.
*/
export default function Home() {
  const { topic: slug } = useParams()
  const { pathname, search, hash } = useLocation()
  const legacy = legacyListingRedirect(pathname, search)
  if (legacy) return <Navigate to={`${legacy}${hash}`} replace />
  if (slug === undefined) return <Listing />
  const topic = topicBySlug.get(slug)
  return topic ? <Listing topic={topic} /> : <NotFound />
}

/*
  Home opens with the landing, and the listing follows it under a heading of
  its own. A hub and a search are the listing alone, at the top of the page,
  under the site's name. All three are one page that is never remounted: the
  landing comes and goes above the sheet, and the search box the reader is
  typing in stays the same box, in the same place on screen
  (useSheetHeldInPlace).

  The filters open the sheet; the newest note leads under them; every other
  note follows, grouped by year. A pill leads to a topic's hub, so pressing
  one changes what is below the pills and never moves them. A hub names its
  topic under them. A search narrows the listing as it is typed; when it
  finds nothing, the sheet says so and offers the way back. The drifting
  field lies behind the listing, the home page and every hub alike. The
  page's heading is the landing's on the home page, the topic's own on a
  hub, and the site's name on a search of every post.
*/
function Listing({ topic }: { topic?: Topic }) {
  const listed = topic?.posts ?? allPosts
  const search = useListingSearch()
  const shown = searchPosts(listed, search.query)
  const [lead, ...rest] = shown
  const term = search.query.trim()
  const landing = !topic && !term
  const sheet = useSheetHeldInPlace(landing)

  usePageMetadata(topic ? 'topic' : 'home', { topic })

  useScrollToTopOnArrival()

  // A link to a search kept the built page's landing from being drawn
  // (public/theme-init.js); it is gone now.
  useEffect(() => {
    if (!landing) delete document.documentElement.dataset.search
  }, [landing])

  function clearSearch() {
    search.clear()
    document.getElementById(searchFieldId)?.focus()
  }

  return (
    <PageShell className={landing ? 'blog-shell--landing' : undefined}>
      {landing && <Landing notes={allPosts.length} />}
      <section className="content-area" id="field-notes">
        <div className="listing-hero">
          {landing
            ? <h2 className="listing-hero__name" id="field-notes-heading" tabIndex={-1}>{landingCopy.notes.heading}</h2>
            : topic
              ? <p className="listing-hero__name">{siteName}</p>
              : <h1 className="listing-hero__name">{siteName}</h1>}
          <p className="site-tagline">{siteTagline}</p>
        </div>
        {!topic && !landing && <h2 className="visually-hidden">Posts</h2>}
        <div className="post-sheet" ref={sheet}>
          <div className="listing-tools glass-panel">
            <PostFilters topic={topic} search={search} shown={shown.length} />
          </div>
          {topic && (
            <header className="topic-intro glass-panel">
              <h1>{topic.label}</h1>
              <p>{topic.intro}</p>
              <h2 className="visually-hidden">Posts</h2>
            </header>
          )}
          {lead && <PostCard post={lead} minutes={readingMinutes(lead.slug)} />}
          <PostArchive posts={rest} />
          {!lead && (
            <div className="search-empty glass-panel">
              <p>Try fewer words, or another spelling.</p>
              <div className="search-empty__actions">
                <ControlButton onClick={clearSearch}>Clear search</ControlButton>
                {topic && (
                  <Link className="control" data-size="lg" to={`/?${new URLSearchParams({ q: term })}`}>
                    Search every post
                  </Link>
                )}
              </div>
            </div>
          )}
        </div>
        <NewsletterSignup />
      </section>
    </PageShell>
  )
}

/*
  The landing is many windows tall, so as it comes or goes the sheet below it
  would be thrown off screen. When the reader did it from the sheet (typed,
  cleared a search, pressed a pill), the page is scrolled to leave the sheet
  where it was. When another link did it, the page starts at its top; going
  back or forward is left to the browser.
*/
function useSheetHeldInPlace(landing: boolean) {
  const sheet = useRef<HTMLDivElement>(null)
  const held = useRef<number | null>(null)
  const shown = useRef(landing)
  const followed = useNavigationType() !== 'POP'

  // Where the sheet is as each press or key lands, or null for one outside it.
  useEffect(() => {
    const note = ({ target }: Event) => {
      const within = target instanceof Node && sheet.current?.contains(target)
      held.current = within ? sheet.current!.getBoundingClientRect().top : null
    }
    const events = ['click', 'input', 'popstate']
    for (const name of events) window.addEventListener(name, note, true)
    return () => {
      for (const name of events) window.removeEventListener(name, note, true)
    }
  }, [])

  useLayoutEffect(() => {
    if (shown.current === landing) return
    shown.current = landing
    const top = held.current
    if (top !== null) window.scrollTo(0, window.scrollY + sheet.current!.getBoundingClientRect().top - top)
    else if (followed) window.scrollTo(0, 0)
  }, [landing, followed])

  return sheet
}
