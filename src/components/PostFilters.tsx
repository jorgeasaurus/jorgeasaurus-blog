import { useEffect, useRef, type FocusEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  categories,
  categoryLabel,
  filterPosts,
  listingCategory,
} from '../lib/postSearch.mjs'
import type { PostMeta } from '../lib/posts'
import { ControlButton } from './Controls'

/* Scrolls a row that scrolls sideways so the pill is wholly inside it. */
function revealInRow(row: HTMLElement, pill: HTMLElement) {
  if (row.scrollWidth <= row.clientWidth) return
  const inset = Number.parseFloat(getComputedStyle(row).paddingLeft) || 0
  const start = pill.offsetLeft - inset
  const end = pill.offsetLeft + pill.offsetWidth + inset
  if (start < row.scrollLeft) row.scrollLeft = start
  else if (end > row.scrollLeft + row.clientWidth) row.scrollLeft = end - row.clientWidth
}

interface PostFiltersProps {
  posts: PostMeta[]
  matchCount: number
}

/*
  One filter system: the category pills. A keyword (`?tag=`) has no control of
  its own; a link that carries one still filters, and the filter names it
  beside `Clear filter`.
*/
export default function PostFilters({ posts, matchCount }: PostFiltersProps) {
  const [searchParams, setSearchParams] = useSearchParams()
  const category = listingCategory(searchParams.get('category'))
  const tag = searchParams.get('tag') ?? ''
  const categoryChoices: ReadonlyArray<{ slug: string; label: string }> =
    category && !categories.some((item) => item.slug === category)
      ? [...categories, { slug: category, label: categoryLabel(category) }]
      : categories

  const pillsRef = useRef<HTMLDivElement>(null)
  const pressedRef = useRef(false)

  // On a narrow screen the pills are one row that scrolls sideways. The
  // pressed pill is brought into that row's view when the filter arrives from
  // a link or history; a pill pressed here is already in view and stays put.
  useEffect(() => {
    if (pressedRef.current) {
      pressedRef.current = false
      return
    }
    const row = pillsRef.current
    const pill = row?.querySelector<HTMLElement>('[aria-pressed="true"]')
    if (row && pill) revealInRow(row, pill)
  }, [category])

  // A narrower window can turn the wrapped pills into the scrolling row, so
  // the pressed pill is brought back into view when the row's width changes.
  useEffect(() => {
    const row = pillsRef.current
    if (!row || typeof ResizeObserver === 'undefined') return
    let width = row.clientWidth
    const observer = new ResizeObserver(() => {
      if (row.clientWidth === width) return
      width = row.clientWidth
      const pill = row.querySelector<HTMLElement>('[aria-pressed="true"]')
      if (pill) revealInRow(row, pill)
    })
    observer.observe(row)
    return () => observer.disconnect()
  }, [])

  // A pill reached from the keyboard is shown whole; one under the pointer
  // is not moved.
  function revealFocused(event: FocusEvent<HTMLDivElement>) {
    const pill = event.target
    if (pill instanceof HTMLElement && pill.matches(':focus-visible')) revealInRow(event.currentTarget, pill)
  }

  function selectCategory(value: string) {
    pressedRef.current = value !== category
    setSearchParams((current) => {
      const next = new URLSearchParams(current)
      next.delete('q')
      next.delete('page')
      if (value) next.set('category', value)
      else next.delete('category')
      return next
    })
  }

  // `Clear filter` leaves the page with the filter; focus moves to the `All`
  // pill instead of falling back to the document.
  function focusAllPill() {
    requestAnimationFrame(() => {
      pillsRef.current?.querySelector<HTMLElement>('button')?.focus({ preventScroll: true })
    })
  }

  const pills = [{ slug: '', label: 'All' }, ...categoryChoices]

  return (
    <form
      className="post-filters"
      role="search"
      aria-label="Filter posts"
      onSubmit={(event) => event.preventDefault()}
    >
      <div
        className="category-pills"
        role="group"
        aria-label="Category quick filters"
        ref={pillsRef}
        onFocus={revealFocused}
      >
        {pills.map((item) => {
          const active = category === item.slug
          return (
            <ControlButton
              key={item.slug || 'all'}
              className={`category-pill${active ? ' category-pill--active' : ''}`}
              tint={active ? 'var(--sprout-bright)' : undefined}
              aria-pressed={active}
              onClick={() => selectCategory(item.slug)}
            >
              <span>{item.label}</span>
              <span className="category-pill__count">{filterPosts(posts, { category: item.slug, tag }).length}</span>
            </ControlButton>
          )
        })}
      </div>
      {(category || tag) && (
        <div className="post-filters__active">
          {tag && (
            <p className="post-filters__keyword">
              Keyword <span>{tag}</span>
            </p>
          )}
          <Link className="tag-filter-clear" to="/" onClick={focusAllPill}>
            Clear filter ×
          </Link>
        </div>
      )}
      <p
        className={`post-filter-status${matchCount === 0 ? ' post-filter-status--empty' : ' visually-hidden'}`}
        role="status"
      >
        {matchCount === 0
          ? 'No posts match these filters.'
          : category || tag
            ? `${matchCount} ${matchCount === 1 ? 'post' : 'posts'} shown.`
            : ''}
      </p>
    </form>
  )
}
