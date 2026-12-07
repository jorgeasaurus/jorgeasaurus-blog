// The listing shows three shelves. Posts keep the category written in their
// metadata; small ones are folded into the nearest larger shelf here, so old
// `?category=` links still land on the shelf that now holds those posts.
export const categories = [
  { slug: 'intune', label: 'Intune' },
  { slug: 'powershell', label: 'PowerShell & Graph' },
  { slug: 'career', label: 'Career & AI' },
]

export const foldedCategories = {
  'endpoint-management': 'intune',
  'microsoft-graph': 'powershell',
  ai: 'career',
}

// The shelf a post category, or a category from a URL, belongs to.
export function listingCategory(slug) {
  const value = String(slug ?? '').trim().toLowerCase()
  return Object.hasOwn(foldedCategories, value) ? foldedCategories[value] : value
}

export function categoryLabel(slug) {
  const shelf = listingCategory(slug)
  return categories.find((category) => category.slug === shelf)?.label ?? slug ?? ''
}

export function filterPosts(posts, { category = '', tag = '' } = {}) {
  const shelf = listingCategory(category)
  return posts.filter((post) => {
    if (shelf && listingCategory(post.category) !== shelf) return false
    if (tag && !(post.tags ?? []).includes(tag)) return false
    return true
  })
}

// A text's words: its runs of letters and digits, lowercased.
function wordsOf(text) {
  return String(text ?? '').toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []
}

/*
  The posts a search finds, in the order given. Every word of the search
  must begin a word of the post's title, description, category or tags, so
  `graph` finds Microsoft Graph and `power` finds PowerShell, and `ai` does
  not find every post that says "maintain". A post's category counts as
  written and as the shelf it is listed on, so `intune` finds the endpoint
  management notes on the Intune shelf. A search with no words finds every
  post.
*/
export function searchPosts(posts, query) {
  const terms = wordsOf(query)
  if (terms.length === 0) return posts
  return posts.filter((post) => {
    const category = [post.category, listingCategory(post.category)]
    const words = wordsOf([post.title, post.description, ...category, ...(post.tags ?? [])].join(' '))
    return terms.every((term) => words.some((word) => word.startsWith(term)))
  })
}

// Newest first in, year groups out, newest year first.
export function groupPostsByYear(posts) {
  const groups = []
  for (const post of posts) {
    const year = String(post.date ?? '').slice(0, 4)
    const last = groups.at(-1)
    if (last && last.year === year) last.posts.push(post)
    else groups.push({ year, posts: [post] })
  }
  return groups
}

export const topicsPath = '/topics'

export function topicPath(slug) {
  return `${topicsPath}/${encodeURIComponent(slug)}`
}

// Where a category or a tag is listed: its topic hub (SEO-3), a category's
// being its shelf's. A tag is the narrower of the two, so it wins when both
// are given. With neither, the listing of every post.
export function listingPath({ category, tag } = {}) {
  if (tag) return topicPath(tag)
  const shelf = listingCategory(category)
  return shelf ? topicPath(shelf) : '/'
}

const legacyParams = ['category', 'tag', 'page']

/*
  A listing URL from before the hubs, as the URL that replaces it, or null
  for any other URL (SEO-3). `/?category=` and `/?tag=` are the hub of that
  category or tag; `/?page=N` is the listing itself, which is one page. The
  parameters are dropped wherever they appear, since a server redirect keeps
  the query string; other parameters stay.
*/
export function legacyListingRedirect(pathname, search) {
  const params = new URLSearchParams(search)
  if (!legacyParams.some((key) => params.has(key))) return null
  const path = pathname === '/'
    ? listingPath({ category: params.get('category'), tag: params.get('tag') })
    : pathname
  for (const key of legacyParams) params.delete(key)
  const rest = params.toString()
  return rest ? `${path}?${rest}` : path
}
