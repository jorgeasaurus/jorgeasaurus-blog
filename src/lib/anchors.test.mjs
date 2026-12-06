import assert from 'node:assert/strict'
import test from 'node:test'
import { anchorKey, headingIds, resolveAnchor, slugifyHeading } from './anchors.mjs'

test('heading ids keep their published form', () => {
  assert.equal(slugifyHeading('Windows PowerShell 5.1 differences (documentation only)'), 'windows-powershell-5-1-differences-documentation-only')
  assert.equal(slugifyHeading("Do's & don'ts"), 'dos-and-donts')
  assert.equal(slugifyHeading('***'), 'section')
  assert.deepEqual(headingIds(['Setup', 'Setup', 'Run']), ['setup', 'setup-2', 'run'])
  // An id of its own is kept, unless an earlier heading already has it.
  assert.deepEqual(headingIds([{ text: 'Setup', id: 'install' }, { text: 'Other', id: 'install' }, 'Setup']), ['install', 'other', 'setup'])
})

test('a link in another slug style resolves to the heading it names', () => {
  const ids = headingIds(['Windows PowerShell 5.1 differences (documentation only)', 'References'])
  assert.equal(resolveAnchor('windows-powershell-51-differences-documentation-only', ids), ids[0])
  assert.equal(resolveAnchor(ids[0], ids), ids[0])
  assert.equal(resolveAnchor('references', ids), 'references')
  assert.equal(resolveAnchor('nowhere', ids), null)
  assert.equal(anchorKey('a-b_c.d'), 'abcd')
})

test('an ambiguous key resolves to nothing rather than to the wrong heading', () => {
  assert.equal(resolveAnchor('v11', ['v-1-1', 'v-11']), null)
})
