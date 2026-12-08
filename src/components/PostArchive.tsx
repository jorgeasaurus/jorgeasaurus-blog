import { Link } from 'react-router-dom'
import type { PostMeta } from '../lib/posts'
import { parsePostDate } from '../lib/postDates.mjs'
import { groupPostsByYear } from '../lib/postSearch.mjs'

interface PostArchiveProps {
  posts: PostMeta[]
}

/* The year is the group's heading, so a row's date is the month and day. */
function shortDate(dateStr: string) {
  const date = parsePostDate(dateStr)
  if (Number.isNaN(date.getTime())) return dateStr
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

/*
  Every post after the lead, on one page, grouped by year. A row is the title,
  then one quiet line under it: the date and, from 700px wide, the excerpt,
  clamped to two lines, so forty rows still scan as a list.
*/
export default function PostArchive({ posts }: PostArchiveProps) {
  const groups = groupPostsByYear(posts)
  if (groups.length === 0) return null

  return (
    <div className="post-archive glass-panel">
      {groups.map((group) => (
        <section className="archive-year" key={group.year}>
          <h3 className="archive-year__heading">{group.year}</h3>
          {/* Safari drops list semantics from an unstyled list; the role keeps the count. */}
          <ol className="archive-list" role="list">
            {group.posts.map((post) => (
              <li className="archive-row" key={post.slug}>
                <Link className="archive-row__link" to={`/${post.slug}`}>
                  {post.title}
                </Link>
                <p className="archive-row__meta">
                  <time className="archive-row__date" dateTime={post.date}>
                    {shortDate(post.date)}
                  </time>
                  {/* A real space, so the line reads "Nov 15 Know who…" as text; the dot is drawn. */}
                  {post.description && (
                    <>
                      {' '}
                      <span className="archive-row__excerpt">{post.description}</span>
                    </>
                  )}
                </p>
              </li>
            ))}
          </ol>
        </section>
      ))}
    </div>
  )
}
