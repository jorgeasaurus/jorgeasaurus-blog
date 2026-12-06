import assert from 'node:assert/strict'
import test from 'node:test'
import { danglingAnchors, readAnchors } from './lib/mdx-anchors.mjs'

const post = (body) => `---\ntitle: T\n---\n\n## Setup\n\n### Run \`Get-Thing\` 5.1\n\n${body}\n`

test('links inside inline code and fences are not links', async () => {
  const source = post('Write `[Missing](#missing)` or ``[Also](#also-missing)``.\n\n```md\n[Fenced](#fenced)\n## Not a heading\n```\n\n~~~\n<a href="#tilde">x</a>\n~~~')
  const { headings, links } = await readAnchors(source)
  assert.deepEqual(links, [])
  assert.deepEqual(headings.map((heading) => heading.text), ['Setup', 'Run Get-Thing 5.1'])
})

test('titled, angle-bracket, reference-style and raw links are all checked', async () => {
  const source = post('[A](#missing-a "Title") [B](<#missing-b>) [C][ref] <a href="#missing-d">D</a> [E](#missing-e \'t\')\n\n[ref]: #missing-c "Title"')
  assert.deepEqual((await danglingAnchors(source)).sort(), ['missing-a', 'missing-b', 'missing-c', 'missing-d', 'missing-e'])
})

test('links that name a heading pass, in either slug style', async () => {
  const source = post('[A](#setup "Title") [B][ref] [C](#run-get-thing-51) <a href="#run-get-thing-5-1">D</a>\n\n[ref]: #setup')
  assert.equal((await readAnchors(source)).links.length, 4)
  assert.deepEqual(await danglingAnchors(source), [])
})

test('a link between escaped backticks is still a link', async () => {
  assert.deepEqual(await danglingAnchors(post('\\`[Missing](#missing)\\`')), ['missing'])
})

test('code in a heading keeps its text, angle brackets included', async () => {
  const source = '## Use `List<T>`\n\n[ok](#use-list-t) [bad](#use-list)\n'
  assert.deepEqual((await readAnchors(source)).headings.map((heading) => heading.text), ['Use List<T>'])
  assert.deepEqual(await danglingAnchors(source), ['use-list'])
})

test('indented, setext and JSX headings are headings', async () => {
  const source = '  ## Setup\n\nRun it\n------\n\n<h3>Tear down</h3>\n\n[a](#setup) [b](#run-it) [c](#tear-down)\n'
  assert.deepEqual((await readAnchors(source)).headings.map((heading) => heading.text), ['Setup', 'Run it', 'Tear down'])
  assert.deepEqual(await danglingAnchors(source), [])
})

test('an empty fragment dangles; links to other pages are not in-page links', async () => {
  assert.deepEqual(await danglingAnchors(post('[top](#)')), [''])
  assert.deepEqual((await readAnchors(post('[x](https://example.com/#frag) [y](/other#frag)'))).links, [])
})

test('a heading with its own id is linked by that id, not by its text', async () => {
  const source = '<h2 id="install">Setup</h2>\n\n[ok](#install) [bad](#setup)\n'
  assert.deepEqual((await readAnchors(source)).headings, [{ text: 'Setup', id: 'install' }])
  assert.deepEqual(await danglingAnchors(source), ['setup'])
})
