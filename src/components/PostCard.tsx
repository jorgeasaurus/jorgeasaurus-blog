import type { CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { formatDate, type PostMeta } from '../lib/posts'
import { categoryLabel, listingCategory, listingPath } from '../lib/postSearch.mjs'
import PostTags from './PostTags'
import { leadImages } from '../generated/leadImages'

interface PostCardProps {
  post: PostMeta
  minutes?: number
}

/* The lead: the newest note in the listing, set large above the archive. On
   a wide page its post's image, when one qualifies (scripts/lib/lead-images.mjs),
   sits in a well beside the text; a lead without one sets its title across
   the card instead. The image repeats what the title links to, so it is
   decorative here, and a phone, which does not show it, does not fetch it. */
export default function PostCard({ post, minutes = 0 }: PostCardProps) {
  const image = leadImages[post.slug]
  const shelf = listingCategory(post.category)
  const redundantTags = new Set([
    post.category.trim().toLowerCase(),
    shelf,
    ...(shelf === 'powershell' ? ['microsoft-graph'] : []),
    ...(shelf === 'career' ? ['ai'] : []),
  ])
  const visibleTags = post.tags?.filter((tag) => !redundantTags.has(tag.trim().toLowerCase()))
  return (
    <article
      className={`post-card post-card--featured glass-panel ${image ? 'post-card--with-image' : 'post-card--text'}`}
    >
      <div className="post-card__rail" aria-hidden="true">
        <span className="brand-pill brand-pill--solid">Latest</span>
      </div>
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
        <PostTags tags={visibleTags} className="post-card__tags" />
      </div>
      {image && (
        <div
          className={image.cutout ? 'post-card__image post-card__image--cutout' : 'post-card__image'}
          style={{ '--aspect': image.width / image.height } as CSSProperties}
        >
          <img src={image.src} width={image.width} height={image.height} alt="" loading="lazy" decoding="async" />
        </div>
      )}
    </article>
  )
}
