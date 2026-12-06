// A11Y-4: every in-page link in every post must name a heading in that post,
// by the same slug function that gives the headings their ids.
import { readdir, readFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { danglingAnchors, sourceInPageLinks } from './lib/mdx-anchors.mjs'

const contentDir = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'src/content')

const failures = []
let links = 0
for (const file of (await readdir(contentDir)).filter((name) => name.endsWith('.mdx')).sort()) {
  const source = await readFile(resolve(contentDir, file), 'utf8')
  links += sourceInPageLinks(source).length
  for (const fragment of danglingAnchors(source)) failures.push(`${file}: #${fragment} names no heading`)
}

if (failures.length > 0) {
  console.error(failures.join('\n'))
  process.exit(1)
}
console.log(`check-anchors: ${links} in-page links, all resolve`)
