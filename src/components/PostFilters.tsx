import { useRef, type MouseEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  categories,
  categoryLabel,
  keywordOptions,
  type PostCategory,
} from '../lib/postSearch.mjs'
import type { PostMeta } from '../lib/posts'
import { useGlisseControls } from '../lib/glisse'
import { ControlButton, ControlSelect } from './Controls'

interface PostFiltersProps {
  posts: PostMeta[]
  matchCount: number
}

function countFor(posts: PostMeta[], category: string, tag: string) {
  return posts.filter((post) => {
    if (category && post.category !== category) return false
    if (tag && !(post.tags ?? []).includes(tag)) return false
    return true
  }).length
}

export default function PostFilters({ posts, matchCount }: PostFiltersProps) {
  const [searchParams, setSearchParams] = useSearchParams()
  const category = searchParams.get('category') ?? ''
  const tag = searchParams.get('tag') ?? ''
  const keywords = keywordOptions(posts)
  const keywordChoices = tag && !keywords.includes(tag)
    ? [...keywords, tag].sort((a, b) => a.localeCompare(b, 'en'))
    : keywords
  const categoryChoices = category && !categories.some((item) => item.slug === category)
    ? [...categories, { slug: category as PostCategory, label: categoryLabel(category) }]
    : categories

  function update(key: 'category' | 'tag', value: string) {
    setSearchParams((current) => {
      const next = new URLSearchParams(current)
      next.delete('q')
      if (value) next.set(key, value)
      else next.delete(key)
      next.delete('page')
      return next
    })
  }

  const formRef = useRef<HTMLFormElement>(null)
  const glisse = useGlisseControls(formRef)
  const pills = [{ slug: '', label: 'All' }, ...categoryChoices]

  // The pressable area around the select is 44px tall; a press there opens
  // the list, as a press on the select does.
  function openKeywords(event: MouseEvent<HTMLDivElement>) {
    if (event.target !== event.currentTarget) return
    const select = event.currentTarget.querySelector('select')
    if (!select) return
    select.focus()
    try {
      select.showPicker()
    } catch {
      // Not every browser opens a select from script; it has focus.
    }
  }

  return (
    <form
      ref={formRef}
      className="post-filters"
      role="search"
      aria-label="Filter posts"
      data-theme="dark"
      data-glisse-refraction="off"
      onSubmit={(event) => event.preventDefault()}
    >
      <div className="category-pills" role="group" aria-label="Category quick filters">
        {pills.map((item) => {
          const active = category === item.slug
          return (
            <ControlButton
              key={item.slug || 'all'}
              glisse={glisse}
              className={`category-pill${active ? ' category-pill--active' : ''}`}
              tint={active ? 'var(--sprout-bright)' : undefined}
              aria-pressed={active}
              onClick={() => update('category', item.slug)}
            >
              <span>{item.label}</span>
              <span className="category-pill__count">{countFor(posts, item.slug, tag)}</span>
            </ControlButton>
          )
        })}
      </div>
      <div className="post-filters__field" onClick={openKeywords}>
        <label className="visually-hidden" htmlFor="field-note-tag">Keyword</label>
        <ControlSelect
          glisse={glisse}
          id="field-note-tag"
          name="tag"
          aria-label="Keyword"
          value={tag}
          onValueChange={(value) => update('tag', value)}
          items={[
            { value: '', label: 'All keywords' },
            ...keywordChoices.map((keyword) => ({ value: keyword, label: keyword })),
          ]}
        />
      </div>
      {(category || tag) && (
        <Link className="tag-filter-clear" to="/">
          Clear filter ×
        </Link>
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
