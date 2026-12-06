import { headingIds, resolveAnchor } from './anchors.mjs'

export interface ArticleHeading {
  id: string
  text: string
  level: 2 | 3
}

export function scrollHeadingIntoView(target: HTMLElement, behavior: ScrollBehavior = 'auto') {
  const margin = Number.parseFloat(getComputedStyle(target).scrollMarginTop) || 0
  const top = target.getBoundingClientRect().top + window.scrollY - margin
  window.scrollTo({ top: Math.max(0, top), behavior })
}

export function collectHeadings(root: ParentNode): ArticleHeading[] {
  const headings = [...root.querySelectorAll<HTMLHeadingElement>('h2, h3')]
  const texts = headings.map((heading) => heading.textContent?.replace(/\s+/g, ' ').trim() || 'Section')
  const ids = headingIds(headings.map((heading, index) => ({ text: texts[index], id: heading.id || undefined })))
  return headings.map((heading, index) => {
    const text = texts[index]
    const id = ids[index]
    heading.id = id
    heading.tabIndex = -1
    return {
      id,
      text,
      level: heading.tagName === 'H3' ? 3 : 2,
    }
  })
}

/*
  Points each in-page link at the heading it names. A link written in another
  slug style (`#powershell-51` for `powershell-5-1`) gets the heading's real id.
*/
export function resolveInPageLinks(root: ParentNode, ids: string[]) {
  for (const link of root.querySelectorAll<HTMLAnchorElement>('a[href^="#"]')) {
    let fragment: string
    try {
      fragment = decodeURIComponent(link.getAttribute('href')!.slice(1))
    } catch {
      continue
    }
    const id = resolveAnchor(fragment, ids)
    if (id && id !== fragment) link.setAttribute('href', `#${id}`)
  }
}
