/*
  One slug function for heading ids, the contents list and in-page links.
  Authors write in-page links by hand, often in GitHub's style
  (`#powershell-51`), while a heading's id spells the dot (`powershell-5-1`).
  Both name the same heading, so a link is resolved by its key: the slug with
  every separator dropped.
*/
export function slugifyHeading(value) {
  const slug = String(value)
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return slug || 'section'
}

export function anchorKey(fragment) {
  return slugifyHeading(fragment).replace(/-/g, '')
}

/*
  The ids a list of headings gets, in order. A heading is its text, or
  `{ text, id }` when it carries an id of its own: that id is kept unless an
  earlier heading took it. Repeats are numbered from 2.
*/
export function headingIds(headings) {
  const used = new Set()
  return headings.map((heading) => {
    const { text, id: own } = typeof heading === 'string' ? { text: heading } : heading
    const base = slugifyHeading(text)
    let id = own && !used.has(own) ? own : base
    let suffix = 2
    while (used.has(id)) {
      id = `${base}-${suffix}`
      suffix += 1
    }
    used.add(id)
    return id
  })
}

/* The id a `#fragment` names among `ids`: itself, or the one with its key. */
export function resolveAnchor(fragment, ids) {
  if (ids.includes(fragment)) return fragment
  const key = anchorKey(fragment)
  const matches = ids.filter((id) => anchorKey(id) === key)
  return matches.length === 1 ? matches[0] : null
}
