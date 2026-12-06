const dateOnlyPattern = /^(\d{4})-(\d{2})-(\d{2})$/

function getDateOnlyParts(dateStr) {
  const match = dateOnlyPattern.exec(dateStr)

  if (!match) {
    return null
  }

  const [, year, month, day] = match

  return {
    year: Number(year),
    month: Number(month),
    day: Number(day),
  }
}

export function parsePostDate(dateStr) {
  const dateOnly = getDateOnlyParts(dateStr)

  if (dateOnly) {
    return new Date(dateOnly.year, dateOnly.month - 1, dateOnly.day)
  }

  return new Date(dateStr)
}

export function formatPostDate(dateStr) {
  const date = parsePostDate(dateStr)

  if (Number.isNaN(date.getTime())) {
    return dateStr
  }

  return date.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  })
}

export function comparePostDatesDesc(a, b) {
  return parsePostDate(b.date).getTime() - parsePostDate(a.date).getTime()
}

export function formatPostDateIso(dateStr) {
  if (getDateOnlyParts(dateStr)) {
    return dateStr
  }

  const date = new Date(dateStr)

  if (Number.isNaN(date.getTime())) {
    return dateStr
  }

  return date.toISOString().slice(0, 10)
}

export function formatPostRssDate(dateStr) {
  const dateOnly = getDateOnlyParts(dateStr)
  const date = dateOnly
    ? new Date(Date.UTC(dateOnly.year, dateOnly.month - 1, dateOnly.day, 12))
    : new Date(dateStr)

  if (Number.isNaN(date.getTime())) {
    return dateStr
  }

  return date.toUTCString()
}

/*
  The day a post last changed, and where that date comes from (SCH-4, CON-3).
  An `updated` date on the post wins. Otherwise it is the post's last edit in
  `edits` (src/content/postEdits.json, kept by scripts/update-post-dates.mjs),
  when that is a later day than publication. Otherwise the post has not
  changed and the date is its publication date.
*/
export function resolvePostModified(post, edits = {}) {
  const published = formatPostDateIso(post.date)
  if (post.updated) {
    return { date: post.updated, source: 'frontmatter' }
  }

  const edited = edits[post.slug]?.date
  if (edited && edited > published) {
    return { date: edited, source: 'git' }
  }

  return { date: post.date, source: 'none' }
}

/* Whether a post shows an "Updated" date: only when it is a different day. */
export function isUpdatedLater(published, modified) {
  return formatPostDateIso(modified) > formatPostDateIso(published)
}
