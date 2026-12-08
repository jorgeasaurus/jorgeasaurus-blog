import usePageMetadata from '../hooks/usePageMetadata'
import { useScrollToTopOnArrival } from '../hooks/useArrivalScroll'
import { Link, Navigate, useLocation, useParams } from 'react-router-dom'
import PostCard from '../components/PostCard'
import PostArchive from '../components/PostArchive'
import PostFilters, { searchFieldId } from '../components/PostFilters'
import { ControlButton } from '../components/Controls'
import { useListingSearch } from '../hooks/useListingSearch'
import NewsletterSignup from '../components/NewsletterSignup'
import NotFound from './NotFound'
import { sortPostsByDate } from '../lib/posts'
import { legacyListingRedirect, searchPosts } from '../lib/postSearch.mjs'
import { readingMinutes } from '../lib/readingTime'
import { topicBySlug } from '../lib/siteTopics'
import type { Topic } from '../lib/topics.mjs'
import posts from '../content/posts'
import { siteName, siteTagline } from '../lib/pageMetadata.mjs'
import PageShell from '../components/PageShell'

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
  The filters open the sheet; the newest note leads under them; every other
  note follows, grouped by year. A pill leads to a topic's hub, which is this
  same sheet (the page is not remounted), so pressing one changes what is
  below the pills and never moves them. A hub names its topic under them.
  A search narrows the listing as it is typed; when it finds nothing, the
  sheet says so and offers the way back. The photograph shows across the top
  of the listing, the home page and every hub alike. On the home page the
  site's name is set on it as the page's heading, with the tagline under it.
  On a hub the topic's own heading leads, so the hero is the tagline alone.
  The name's line stays, unpainted and hidden from assistive technology, so
  the tagline and the pills sit where they do on the home page.
*/
function Listing({ topic }: { topic?: Topic }) {
  const listed = topic?.posts ?? allPosts
  const search = useListingSearch()
  const shown = searchPosts(listed, search.query)
  const [lead, ...rest] = shown
  const term = search.query.trim()

  usePageMetadata(topic ? 'topic' : 'home', { topic })

  useScrollToTopOnArrival()

  function clearSearch() {
    search.clear()
    document.getElementById(searchFieldId)?.focus()
  }

  return (
    <PageShell band>
      <section className="content-area">
        <div className="listing-hero">
          {topic
            ? <p className="listing-hero__name" aria-hidden="true">{siteName}</p>
            : <h1 className="listing-hero__name">{siteName}</h1>}
          <p className="site-tagline">{siteTagline}</p>
        </div>
        {!topic && <h2 className="visually-hidden">Posts</h2>}
        <div className="post-sheet">
          <div className="listing-tools glass-panel liquid-glass-surface">
            <PostFilters topic={topic} search={search} shown={shown.length} />
          </div>
          {topic && (
            <header className="topic-intro glass-panel liquid-glass-surface">
              <h1>{topic.label}</h1>
              <p>{topic.intro}</p>
              <h2 className="visually-hidden">Posts</h2>
            </header>
          )}
          {lead && <PostCard post={lead} minutes={readingMinutes(lead.slug)} />}
          <PostArchive posts={rest} />
          {!lead && (
            <div className="search-empty glass-panel liquid-glass-surface">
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
