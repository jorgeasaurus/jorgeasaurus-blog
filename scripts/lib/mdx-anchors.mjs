// Reads a post's MDX source for the headings it has and the in-page links it
// makes, without counting anything inside code.
import { headingIds, resolveAnchor } from '../../src/lib/anchors.mjs'

function withoutCode(source) {
  return source
    .replace(/^---[\s\S]*?\n---/, '')
    .replace(/^ {0,3}(```+|~~~+)[\s\S]*?^ {0,3}\1[^\n]*$/gm, '')
    .replace(/(`+)(?!`)[\s\S]*?[^`]\1(?!`)/g, '')
}

function headingText(source) {
  return source
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/<[^>]+>/g, '')
    .replace(/[`*_]/g, '')
    .replace(/\s+#+\s*$/, '')
    .replace(/\s+/g, ' ')
    .trim()
}

export function sourceHeadings(source) {
  // Inline code stays in a heading's text, so only fences are dropped here.
  const body = source
    .replace(/^---[\s\S]*?\n---/, '')
    .replace(/^ {0,3}(```+|~~~+)[\s\S]*?^ {0,3}\1[^\n]*$/gm, '')
  return [...body.matchAll(/^#{2,3}\s+(.+)$/gm)].map((match) => headingText(match[1]))
}

/* Every `#fragment` a post links to: inline links (with or without a title),
   reference definitions and raw `href` attributes. */
export function sourceInPageLinks(source) {
  const body = withoutCode(source)
  const patterns = [
    /\]\(\s*<?#([^)\s>]*)>?(?:\s+(?:"[^"]*"|'[^']*'|\([^)]*\)))?\s*\)/g,
    /^ {0,3}\[[^\]]+\]:\s*<?#([^\s>]*)>?/gm,
    /href=\{?["']#([^"']*)["']\}?/g,
  ]
  const fragments = []
  for (const pattern of patterns) {
    for (const match of body.matchAll(pattern)) {
      try {
        fragments.push(decodeURIComponent(match[1]))
      } catch {
        fragments.push(match[1])
      }
    }
  }
  return fragments
}

export function danglingAnchors(source) {
  const ids = headingIds(sourceHeadings(source))
  return sourceInPageLinks(source).filter((fragment) => !fragment || !resolveAnchor(fragment, ids))
}
