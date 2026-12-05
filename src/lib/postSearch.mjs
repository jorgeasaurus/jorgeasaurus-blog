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

// The listing is one page: a legacy `page` is not carried into new links.
export function listingPath({ category, tag } = {}) {
  const params = new URLSearchParams()
  const shelf = listingCategory(category)
  if (shelf) params.set('category', shelf)
  if (tag) params.set('tag', tag)
  const search = params.toString()
  return search ? `/?${search}` : '/'
}
