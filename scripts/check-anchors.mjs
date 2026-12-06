// A11Y-4: every in-page link in every post must name a heading in that post,
// by the same slug function that gives the headings their ids.
import { readdir, readFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { headingIds, resolveAnchor } from '../src/lib/anchors.mjs'

const contentDir = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'src/content')

function headingText(source) {
  return source
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/<[^>]+>/g, '')
    .replace(/[`*_]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

const failures = []
let links = 0
for (const file of (await readdir(contentDir)).filter((name) => name.endsWith('.mdx')).sort()) {
  const body = (await readFile(resolve(contentDir, file), 'utf8'))
    .replace(/^---[\s\S]*?\n---/, '')
    .replace(/^(```|~~~)[\s\S]*?^\1.*$/gm, '')
  const ids = headingIds([...body.matchAll(/^#{2,3}\s+(.+)$/gm)].map((match) => headingText(match[1])))
  for (const match of body.matchAll(/\]\(#([^)\s]+)\)|href=["']#([^"']+)["']/g)) {
    links += 1
    const fragment = decodeURIComponent(match[1] ?? match[2])
    if (!resolveAnchor(fragment, ids)) failures.push(`${file}: #${fragment} names no heading`)
  }
}

if (failures.length > 0) {
  console.error(failures.join('\n'))
  process.exit(1)
}
console.log(`check-anchors: ${links} in-page links, all resolve`)
