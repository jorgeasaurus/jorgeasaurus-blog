import usePageMetadata from '../hooks/usePageMetadata'
import { useScrollToTopOnArrival } from '../hooks/useArrivalScroll'
import { Navigate, useLocation, useParams } from 'react-router-dom'
import Topbar from '../components/Topbar'
import PostCard from '../components/PostCard'
import PostArchive from '../components/PostArchive'
import PostFilters from '../components/PostFilters'
import NewsletterSignup from '../components/NewsletterSignup'
import WallpaperStage from '../components/WallpaperStage'
import BackdropCredit from '../components/BackdropCredit'
import NotFound from './NotFound'
import { sortPostsByDate } from '../lib/posts'
import { legacyListingRedirect } from '../lib/postSearch.mjs'
import { readingMinutes } from '../lib/readingTime'
import { topicBySlug } from '../lib/siteTopics'
import type { Topic } from '../lib/topics.mjs'
import posts from '../content/posts'
import { siteTagline } from '../lib/pageMetadata.mjs'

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
*/
function Listing({ topic }: { topic?: Topic }) {
  const listed = topic?.posts ?? allPosts
  const [lead, ...rest] = listed

  usePageMetadata(topic ? 'topic' : 'home', { topic })

  useScrollToTopOnArrival()

  return (
    <main className="blog-shell">
      <WallpaperStage />
      <Topbar />
      <section className="content-area">
        <p className="site-tagline">{siteTagline}</p>
        {!topic && <h2 className="visually-hidden">Posts</h2>}
        <div className="post-sheet">
          <div className="listing-tools glass-panel liquid-glass-surface">
            <PostFilters topic={topic} />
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
        </div>
        <NewsletterSignup />
      </section>
      <BackdropCredit />
    </main>
  )
}
