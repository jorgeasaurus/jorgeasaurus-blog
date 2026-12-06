import assert from 'node:assert/strict'
import test from 'node:test'
import { danglingAnchors, sourceHeadings, sourceInPageLinks } from './lib/mdx-anchors.mjs'

const post = (body) => `---\ntitle: T\n---\n\n## Setup\n\n### Run \`Get-Thing\` 5.1\n\n${body}\n`

test('links inside inline code and fences are not links', () => {
  const source = post('Write `[Missing](#missing)` or ``[Also](#also-missing)``.\n\n```md\n[Fenced](#fenced)\n## Not a heading\n```\n\n~~~\n<a href="#tilde">x</a>\n~~~')
  assert.deepEqual(sourceInPageLinks(source), [])
  assert.deepEqual(danglingAnchors(source), [])
  assert.deepEqual(sourceHeadings(source), ['Setup', 'Run Get-Thing 5.1'])
})

test('titled, angle-bracket, reference-style and raw links are all checked', () => {
  const source = post('[A](#missing-a "Title") [B](<#missing-b>) [C][ref] <a href="#missing-d">D</a> [E](#missing-e \'t\')\n\n[ref]: #missing-c "Title"')
  assert.deepEqual(danglingAnchors(source).sort(), ['missing-a', 'missing-b', 'missing-c', 'missing-d', 'missing-e'])
})

test('links that name a heading pass, in either slug style', () => {
  const source = post('[A](#setup "Title") [B][ref] [C](#run-get-thing-51) <a href="#run-get-thing-5-1">D</a>\n\n[ref]: #setup')
  assert.equal(sourceInPageLinks(source).length, 4)
  assert.deepEqual(danglingAnchors(source), [])
})

test('an empty fragment and an external link with a fragment', () => {
  assert.deepEqual(danglingAnchors(post('[top](#)')), [''])
  assert.deepEqual(sourceInPageLinks(post('[x](https://example.com/#frag) [y](/other#frag)')), [])
})
