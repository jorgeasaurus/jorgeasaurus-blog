// A11Y-4: every in-page link in every post must name a heading in that post,
// by the same slug function that gives the headings their ids.
import { readdir, readFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { headingIds, resolveAnchor } from '../src/lib/anchors.mjs'
import { readAnchors } from './lib/mdx-anchors.mjs'

const contentDir = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'src/content')

const failures = []
let count = 0
for (const file of (await readdir(contentDir)).filter((name) => name.endsWith('.mdx')).sort()) {
  const { headings, links } = await readAnchors(await readFile(resolve(contentDir, file), 'utf8'))
  const ids = headingIds(headings)
  count += links.length
  for (const fragment of links) {
    if (!fragment || !resolveAnchor(fragment, ids)) failures.push(`${file}: #${fragment} names no heading`)
  }
}

if (failures.length > 0) {
  console.error(failures.join('\n'))
  process.exit(1)
}
console.log(`check-anchors: ${count} in-page links, all resolve`)
