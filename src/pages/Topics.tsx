import { Link } from 'react-router-dom'
import usePageMetadata from '../hooks/usePageMetadata'
import { useScrollToTopOnArrival } from '../hooks/useArrivalScroll'
import Topbar from '../components/Topbar'
import WallpaperStage from '../components/WallpaperStage'
import BackdropCredit from '../components/BackdropCredit'
import PostTags from '../components/PostTags'
import { siteTagline } from '../lib/pageMetadata.mjs'
import { topics } from '../lib/siteTopics'
import { topicsIntro, type Topic } from '../lib/topics.mjs'

const shelves = topics.filter((topic) => topic.kind === 'category')
const keywords = topics.filter((topic) => topic.kind === 'tag' && topic.indexed)
const smaller = topics.filter((topic) => topic.kind === 'tag' && !topic.indexed)

const postCount = (count: number) => `${count} ${count === 1 ? 'post' : 'posts'}`

/*
  Every topic hub (CRO-4): the shelves and the larger keywords as rows of the
  listing's archive, each with its post count, then every smaller keyword as
  a quiet tag link.
*/
export default function Topics() {
  usePageMetadata('topics')

  useScrollToTopOnArrival()

  return (
    <main className="blog-shell">
      <WallpaperStage />
      <Topbar />
      <section className="content-area">
        <p className="site-tagline">{siteTagline}</p>
        <div className="post-sheet">
          <header className="topic-intro glass-panel liquid-glass-surface">
            <h1>Topics</h1>
            <p>{topicsIntro}</p>
          </header>
          <div className="post-archive glass-panel liquid-glass-surface">
            <TopicRows heading="Categories" topics={shelves} />
            <TopicRows heading="Keywords" topics={keywords} />
            <section className="archive-year">
              <h2 className="archive-year__heading">More keywords</h2>
              <PostTags tags={smaller.map((topic) => topic.slug)} />
            </section>
          </div>
        </div>
      </section>
      <BackdropCredit />
    </main>
  )
}

function TopicRows({ heading, topics: listed }: { heading: string; topics: Topic[] }) {
  return (
    <section className="archive-year">
      <h2 className="archive-year__heading">{heading}</h2>
      {/* Safari drops list semantics from an unstyled list; the role keeps the count. */}
      <ul className="archive-list" role="list">
        {listed.map((topic) => (
          <li className="archive-row" key={topic.slug}>
            <Link className="archive-row__link" to={topic.path}>
              {topic.label}
            </Link>
            <span className="archive-row__date">{postCount(topic.posts.length)}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}
