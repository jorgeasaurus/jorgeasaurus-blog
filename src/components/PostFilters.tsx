import { Link, useSearchParams } from 'react-router-dom'
import {
  categories,
  categoryLabel,
  filterPosts,
  listingCategory,
} from '../lib/postSearch.mjs'
import type { PostMeta } from '../lib/posts'
import { ControlButton } from './Controls'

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

  function selectCategory(value: string) {
    setSearchParams((current) => {
      const next = new URLSearchParams(current)
      next.delete('q')
      next.delete('page')
      if (value) next.set('category', value)
      else next.delete('category')
      return next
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
      <div className="category-pills" role="group" aria-label="Category quick filters">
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
          <Link className="tag-filter-clear" to="/">
            Clear filter ×
          </Link>
        </div>
      )}
      <p
        className={`post-filter-status${matchCount === 0 ? ' post-filter-status--empty' : ' visually-hidden'}`}
        role="status"
      >
        {matchCount === 0 ? 'No posts match these filters.' : ''}
      </p>
    </form>
  )
}
