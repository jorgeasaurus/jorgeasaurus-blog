import { useEffect, useLayoutEffect, useRef, type CSSProperties, type FocusEvent, type FormEvent, type KeyboardEvent } from 'react'
import { Link } from 'react-router-dom'
import { categories, topicPath } from '../lib/postSearch.mjs'
import { topicBySlug } from '../lib/siteTopics'
import type { Topic } from '../lib/topics.mjs'
import type { ListingSearch } from '../hooks/useListingSearch'
import { ControlInput } from './Controls'
import { IconSearch } from './Icons'
import posts from '../content/posts'

/* Scrolls a row that scrolls sideways so the pill is wholly inside it. */
function revealInRow(row: HTMLElement, pill: HTMLElement) {
  if (row.scrollWidth <= row.clientWidth) return
  const inset = Number.parseFloat(getComputedStyle(row).paddingLeft) || 0
  const start = pill.offsetLeft - inset
  const end = pill.offsetLeft + pill.offsetWidth + inset
  if (start < row.scrollLeft) row.scrollLeft = start
  else if (end > row.scrollLeft + row.clientWidth) row.scrollLeft = end - row.clientWidth
}

// All, then one pill per category, each a link to its listing (SEO-3).
const pills = [
  { slug: '', label: 'All', to: '/', count: posts.length },
  ...categories.map(({ slug, label }) => ({ slug, label, to: topicPath(slug), count: topicBySlug.get(slug)?.posts.length ?? 0 })),
]

const pressedTint = { '--control-tint': 'var(--forest-on-solid)' } as CSSProperties

export const searchFieldId = 'post-search'

function resultStatus(topic: Topic | undefined, term: string, shown: number) {
  if (term) {
    if (shown === 0) return `No posts match “${term}”.`
    return `${shown} ${shown === 1 ? 'post matches' : 'posts match'} “${term}”.`
  }
  if (!topic) return ''
  return `${topic.posts.length} ${topic.posts.length === 1 ? 'post' : 'posts'} shown.`
}

interface PostFiltersProps {
  topic?: Topic
  search: ListingSearch
  // How many posts the listing shows.
  shown: number
}

/*
  The search box, then the category pills, as links to the listing of every
  note and to each category's hub; the current one is lit. On a tag's hub no
  pill is current, and the tag is named beside `Clear filter`. A search
  narrows whichever listing is open and goes with the reader to the next.
*/
export default function PostFilters({ topic, search, shown }: PostFiltersProps) {
  const current = topic?.slug ?? ''
  const pillsRef = useRef<HTMLDivElement>(null)
  const pressedRef = useRef(false)
  const term = search.query.trim()
  const carried = term ? `?${new URLSearchParams({ q: term })}` : ''

  // A search typed into the built page's box before the script ran is kept,
  // unless the address has a search of its own, which wins. The box is read
  // as it was drawn, before React gives it the listing's search.
  useLayoutEffect(() => {
    const field = document.getElementById(searchFieldId)
    const addressed = Boolean(new URLSearchParams(window.location.search).get('q'))
    if (!addressed && field instanceof HTMLInputElement && field.value && field.value !== search.query) search.change(field.value)
    // Only as the listing first draws.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // On a narrow screen the pills are one row that scrolls sideways. The
  // current pill is brought into that row's view when the page arrives from
  // a link or history; a pill pressed here is already in view and stays put.
  useEffect(() => {
    if (pressedRef.current) {
      pressedRef.current = false
      return
    }
    const row = pillsRef.current
    const pill = row?.querySelector<HTMLElement>('[aria-current="page"]')
    if (row && pill) revealInRow(row, pill)
  }, [current])

  // A narrower window can turn the wrapped pills into the scrolling row, so
  // the current pill is brought back into view when the row's width changes.
  useEffect(() => {
    const row = pillsRef.current
    if (!row || typeof ResizeObserver === 'undefined') return
    let width = row.clientWidth
    const observer = new ResizeObserver(() => {
      if (row.clientWidth === width) return
      width = row.clientWidth
      const pill = row.querySelector<HTMLElement>('[aria-current="page"]')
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

  // `Clear filter` leaves the hub; focus moves to the `All` pill instead of
  // falling back to the document.
  function focusAllPill() {
    requestAnimationFrame(() => {
      pillsRef.current?.querySelector<HTMLElement>('a')?.focus({ preventScroll: true })
    })
  }

  // The list follows every key, so submitting only settles the address and,
  // on a phone, puts the keyboard away. Before the script runs the form
  // submits as itself, to the same listing with `?q=`.
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    search.commit()
    event.currentTarget.querySelector('input')?.blur()
  }

  function clearOnEscape(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key !== 'Escape' || !search.query) return
    event.preventDefault()
    search.clear()
  }

  return (
    <div className="post-filters" role="search" aria-label="Filter posts">
      <form className="post-search" action={topic?.path ?? '/'} method="get" onSubmit={submit}>
        <label className="visually-hidden" htmlFor={searchFieldId}>Search posts</label>
        <ControlInput
          id={searchFieldId}
          className="post-search__field"
          icon={<IconSearch />}
          type="search"
          name="q"
          value={search.query}
          onValueChange={search.change}
          onBlur={search.commit}
          onKeyDown={clearOnEscape}
          placeholder="Search posts"
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="search"
        />
      </form>
      <div
        className="category-pills"
        role="group"
        aria-label="Category quick filters"
        ref={pillsRef}
        onFocus={revealFocused}
      >
        {pills.map((item) => {
          const active = current === item.slug
          return (
            <Link
              key={item.slug || 'all'}
              to={`${item.to}${carried}`}
              className={`control category-pill${active ? ' category-pill--active' : ''}`}
              data-size="lg"
              data-tint={active ? '' : undefined}
              style={active ? pressedTint : undefined}
              aria-current={active ? 'page' : undefined}
              onClick={(event) => {
                // Only a click that opens the pill here: a modified one opens it elsewhere.
                const here = event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey
                if (here) pressedRef.current = !active
              }}
            >
              <span>{item.label}</span>
              <span className="category-pill__count">{item.count}</span>
            </Link>
          )
        })}
      </div>
      {topic && (
        <div className="post-filters__active">
          {topic.kind === 'tag' && (
            <p className="post-filters__keyword">
              Keyword <span>{topic.slug}</span>
            </p>
          )}
          <Link className="tag-filter-clear" to={`/${carried}`} onClick={focusAllPill}>
            Clear filter ×
          </Link>
        </div>
      )}
      <p className={`post-filter-status${term ? '' : ' visually-hidden'}`} role="status">
        {resultStatus(topic, term, shown)}
      </p>
    </div>
  )
}
