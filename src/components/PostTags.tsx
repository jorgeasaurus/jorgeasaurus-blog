import { Link } from 'react-router-dom'
import { listingPath } from '../lib/postSearch.mjs'

interface PostTagsProps {
  tags?: string[]
  className?: string
}

/* A note's tags: quiet links, each to the listing filtered by it (`/?tag=`). */
export default function PostTags({ tags, className }: PostTagsProps) {
  if (!tags?.length) return null
  return (
    <ul className={`post-tags${className ? ` ${className}` : ''}`} role="list" aria-label="Tags">
      {tags.map((tag) => (
        <li key={tag}>
          <Link className="post-tags__link" to={listingPath({ tag })}>
            {tag}
          </Link>
        </li>
      ))}
    </ul>
  )
}
