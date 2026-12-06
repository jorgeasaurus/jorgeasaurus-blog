import usePageMetadata from '../hooks/usePageMetadata'
import { useSearchParams } from 'react-router-dom'
import { useEffect } from 'react'
import Topbar from '../components/Topbar'
import PostCard from '../components/PostCard'
import PostArchive from '../components/PostArchive'
import PostFilters from '../components/PostFilters'
import NewsletterSignup from '../components/NewsletterSignup'
import WallpaperStage from '../components/WallpaperStage'
import BackdropCredit from '../components/BackdropCredit'
import { sortPostsByDate } from '../lib/posts'
import { filterPosts } from '../lib/postSearch.mjs'
import { readingMinutes } from '../lib/readingTime'
import posts from '../content/posts'
import { siteTagline } from '../lib/pageMetadata.mjs'

/*
  The filters open the sheet; the newest note leads under them; every other
  note follows on one page, grouped by year. A filter narrows both: the lead
  is the newest matching note, so pressing a pill changes what is below the
  pills and never moves them. A legacy `?page=N` shows the same page.
*/
export default function Home() {
  const [searchParams] = useSearchParams()

  const category = searchParams.get('category') ?? ''
  const activeTag = searchParams.get('tag') ?? ''
  const filtered = filterPosts(sortPostsByDate(posts), { category, tag: activeTag })
  const [lead, ...rest] = filtered
  const filtersActive = Boolean(category || activeTag)

  usePageMetadata('home', { filtered: filtersActive || searchParams.has('page') })

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [])

  return (
    <main className="blog-shell">
      <WallpaperStage />
      <Topbar />
      <section className="content-area">
        <p className="site-tagline">{siteTagline}</p>
        <h2 className="visually-hidden">Posts</h2>
        <div className="post-sheet">
          <div className="listing-tools glass-panel liquid-glass-surface">
            <PostFilters posts={posts} matchCount={filtered.length} />
          </div>
          {lead && <PostCard post={lead} minutes={readingMinutes(lead.slug)} />}
          <PostArchive posts={rest} />
        </div>
        <NewsletterSignup />
      </section>
      <BackdropCredit />
    </main>
  )
}
