import { useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import { listingPath } from '../lib/postSearch.mjs'

interface PostTagsProps {
  tags?: string[]
  className?: string
}

/* A note's tags: quiet links, each to its topic hub (`/topics/<tag>`). */
export default function PostTags({ tags, className }: PostTagsProps) {
  const listRef = useRef<HTMLUListElement>(null)
  const tagsKey = tags?.join('\0') ?? ''

  useEffect(() => {
    const list = listRef.current
    if (!list) return
    let active = true
    const sync = () => {
      if (!active) return
      const overflows = list.scrollWidth > list.clientWidth + 1
      list.toggleAttribute('data-overflow-left', overflows && list.scrollLeft > 1)
      list.toggleAttribute('data-overflow-right', overflows && list.scrollLeft + list.clientWidth < list.scrollWidth - 1)
    }
    sync()
    list.addEventListener('scroll', sync, { passive: true })
    const fonts = document.fonts
    fonts?.addEventListener?.('loadingdone', sync)
    void fonts?.ready.then(sync)
    const observer = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(sync)
    observer?.observe(list)
    return () => {
      active = false
      list.removeEventListener('scroll', sync)
      fonts?.removeEventListener?.('loadingdone', sync)
      observer?.disconnect()
    }
  }, [tagsKey])

  if (!tags?.length) return null
  return (
    // react-doctor-disable-next-line react-doctor/no-redundant-roles -- Safari drops list semantics from an unstyled list; the role keeps the count.
    <ul ref={listRef} className={`post-tags${className ? ` ${className}` : ''}`} role="list" aria-label="Tags">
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
