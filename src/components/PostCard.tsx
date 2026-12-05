import { Link } from 'react-router-dom'
import { formatDate, type PostMeta } from '../lib/posts'
import { categoryLabel, listingPath } from '../lib/postSearch.mjs'
import PostTags from './PostTags'

interface PostCardProps {
  post: PostMeta
  minutes?: number
}

/* The lead: the newest note in the listing, set large above the archive. */
export default function PostCard({ post, minutes = 0 }: PostCardProps) {
  return (
    <article className="post-card post-card--featured glass-panel liquid-glass-surface">
      <div className="post-card-body">
        <h3 className="post-card-title">
          <Link to={`/${post.slug}`} className="post-card-link">
            {post.title}
          </Link>
        </h3>
        <p className="post-card-desc">{post.description}</p>
        <p className="post-card__meta">
          <time dateTime={post.date}>{formatDate(post.date)}</time>
          {minutes > 0 && <span>{minutes} min read</span>}
          <Link className="post-card__category" to={listingPath({ category: post.category })}>
            {categoryLabel(post.category)}
          </Link>
        </p>
        <PostTags tags={post.tags} className="post-card__tags" />
      </div>
    </article>
  )
}
