import assert from 'node:assert/strict'
import test from 'node:test'
import { loadPosts } from '../../scripts/lib/site.mjs'
import {
  categories,
  categoryLabel,
  filterPosts,
  groupPostsByYear,
  legacyListingRedirect,
  listingCategory,
  listingPath,
  searchPosts,
} from './postSearch.mjs'

const categorySlugs = categories.map((category) => category.slug)

test('category and keyword filters combine', () => {
  const posts = [
    {
      title: 'Back Up or Restore Jamf Pro Objects with PowerShell',
      description: 'A PowerShell tool for backing up and restoring Jamf Pro configurations.',
      category: 'endpoint-management',
      tags: ['powershell', 'jamf', 'mdm'],
    },
    {
      title: 'Intune Gotchas Every Admin Learns Eventually',
      description: 'The Microsoft Intune behaviors that surprise admins.',
      category: 'intune',
      tags: ['intune'],
    },
  ]

  assert.deepEqual(
    filterPosts(posts, { category: 'endpoint-management', tag: 'jamf' }).map((post) => post.category),
    ['endpoint-management'],
  )
  assert.deepEqual(
    filterPosts(posts, { category: 'career', tag: 'jamf' }),
    [],
  )
  assert.equal(filterPosts(posts, { category: 'intune', tag: 'jamf' }).length, 1)
  assert.equal(filterPosts(posts, { category: 'intune' }).length, 2)
})

test('listing paths name the topic hub of a category or a tag, the tag when both are given', () => {
  assert.equal(listingPath({}), '/')
  assert.equal(
    listingPath({ category: 'intune', tag: 'windows', page: 2 }),
    '/topics/windows',
  )
  assert.equal(listingPath({ category: '', tag: null }), '/')
  assert.equal(listingPath({ category: 'intune' }), '/topics/intune')
  assert.equal(listingPath({ category: 'ai' }), '/topics/career')
  assert.equal(listingPath({ category: 'microsoft-graph' }), '/topics/powershell')
  assert.equal(listingPath({ tag: 'microsoft-graph' }), '/topics/microsoft-graph')
})

test('listing addresses from before the hubs move to the hub, or drop the old parameters', () => {
  assert.equal(legacyListingRedirect('/', '?category=intune'), '/topics/intune')
  assert.equal(legacyListingRedirect('/', '?category=endpoint-management'), '/topics/intune')
  assert.equal(legacyListingRedirect('/', '?tag=jamf'), '/topics/jamf')
  assert.equal(legacyListingRedirect('/', '?category=career&tag=jamf&page=3'), '/topics/jamf')
  assert.equal(legacyListingRedirect('/', '?page=2'), '/')
  assert.equal(legacyListingRedirect('/', '?theme=admin&category=intune'), '/topics/intune?theme=admin')
  // A search goes with the reader to the hub.
  assert.equal(legacyListingRedirect('/', '?tag=jamf&q=restore'), '/topics/jamf?q=restore')
  // After a server redirect, which keeps the query string.
  assert.equal(legacyListingRedirect('/topics/intune', '?category=intune'), '/topics/intune')
  assert.equal(legacyListingRedirect('/', ''), null)
  assert.equal(legacyListingRedirect('/', '?theme=admin'), null)
  assert.equal(legacyListingRedirect('/topics/windows', ''), null)
})

test('small categories fold into three shelves', () => {
  assert.deepEqual(categories.map((category) => category.slug), ['intune', 'powershell', 'career'])
  assert.equal(listingCategory('endpoint-management'), 'intune')
  assert.equal(listingCategory('microsoft-graph'), 'powershell')
  assert.equal(listingCategory('ai'), 'career')
  assert.equal(listingCategory('intune'), 'intune')
  assert.equal(listingCategory('unknown'), 'unknown')
  assert.equal(categoryLabel('ai'), 'Career & AI')
  assert.equal(categoryLabel('microsoft-graph'), 'PowerShell & Graph')
  assert.equal(categoryLabel('endpoint-management'), 'Intune')

  const posts = [
    { category: 'endpoint-management', tags: ['jamf'] },
    { category: 'intune', tags: ['windows'] },
    { category: 'microsoft-graph', tags: ['api'] },
    { category: 'ai', tags: ['llm'] },
  ]
  assert.deepEqual(filterPosts(posts, { category: 'intune' }).map((post) => post.category), ['endpoint-management', 'intune'])
  assert.deepEqual(filterPosts(posts, { category: 'endpoint-management' }).map((post) => post.category), ['endpoint-management', 'intune'])
  assert.deepEqual(filterPosts(posts, { category: 'ai' }).map((post) => post.category), ['ai'])
  assert.deepEqual(filterPosts(posts, { category: 'powershell', tag: 'api' }).map((post) => post.category), ['microsoft-graph'])
})

test('posts group by year, newest year first, keeping their order', () => {
  const groups = groupPostsByYear([
    { slug: 'c', date: '2026-11-21' },
    { slug: 'b', date: '2026-01-02' },
    { slug: 'a', date: '2025-12-31' },
    { slug: 'z', date: '2023-05-01' },
  ])
  assert.deepEqual(groups.map((group) => [group.year, group.posts.map((post) => post.slug)]), [
    ['2026', ['c', 'b']],
    ['2025', ['a']],
    ['2023', ['z']],
  ])
  assert.deepEqual(groupPostsByYear([]), [])
})

const categoryBySlug = {
  'i-write-zero-code-now': 'career',
  'allowlist-vs-code-mcp-servers-with-intune': 'intune',
  'intune-software-compliance-local-ai-agents': 'intune',
  'powershell-7-7-what-to-test-before-you-upgrade': 'powershell',
  'export-bitlocker-keys-before-deleting-stale-entra-devices': 'intune',
  'microsoft-graph-delegated-vs-application-permissions': 'microsoft-graph',
  'powershell-command-to-module': 'powershell',
  'intune-compliance-to-conditional-access': 'intune',
  'powershell-try-catch-misses-errors': 'powershell',
  'learn-intune-powershell-automation': 'intune',
  'bitlocker-startup-pin-after-autopilot': 'intune',
  'intune-assignments-dos-and-donts': 'intune',
  'windows-custom-compliance-with-intune': 'intune',
  'intune-deployments-schedule-the-rollout': 'intune',
  'ai-will-take-the-repeatable-work': 'career',
  'build-terminal-presentations-with-powershell': 'powershell',
  'use-cpm-with-openrouter-models': 'ai',
  'manage-vs-code-extensions-with-intune-remediations': 'intune',
  'minimize-autopilot-device-preparation-provisioning-time': 'intune',
  'why-i-built-endpoint-jobs': 'endpoint-management',
  'make-yourself-obsolete': 'career',
  'intune-gotchas-every-admin-learns-eventually': 'intune',
  'intune-hydration-kit-has-a-tui-now': 'intune',
  'mmsmoa-2026-endpoint-management-is-engineering-now': 'endpoint-management',
  'reusable-intune-remediation-template': 'intune',
  'creating-dynamic-device-model-groups-in-entra-with-powershell': 'intune',
  'set-up-and-view-app-inventory-data-in-intune': 'intune',
  'ai-agents-changed-how-i-build-things': 'ai',
  'powershell-summit-2026-we-are-all-insane-and-that-is-the-opportunity': 'powershell',
  'using-net-methods-in-powershell-with-practical-examples-youll-actually-reuse': 'powershell',
  'bootstrap-your-intune-tenant-in-a-single-command': 'intune',
  'finding-wmi-usage-before-microsoft-finds-it-for-you': 'powershell',
  'winget-without-winget-building-a-cross-platform-package-manifest-fetcher': 'powershell',
  'supercharge-microsoft-graph-api-data-retrieval-with-powershell-batch-requests': 'microsoft-graph',
  'are-you-even-good-enough-to-have-imposter-syndrome': 'career',
  'back-up-or-restore-jamf-pro-objects-with-powershell': 'endpoint-management',
  'synchronizing-device-groups-with-entra-user-groups-using-powershell': 'intune',
  'syncing-abm-and-vpp-tokens-with-intune-a-powershell-script-for-the-lazy-admin': 'intune',
  'automating-device-management-with-powershell-function-invoke-appinstalleddevicesgroup': 'intune',
  'intune-device-queries-to-level-up-your-device-management': 'intune',
  'streamlining-application-detection-in-intune-and-mecm-with-powershell': 'intune',
  'top-20-graph-api-cmdlets': 'microsoft-graph',
  'using-filters-to-assign-apps-policies-and-profiles-in-microsoft-intune': 'intune',
  'proactive-remediation-to-remind-windows-users-to-reboot': 'intune',
  'find-registry-uninstall-keys-with-powershell': 'powershell',
}

test('every published post keeps its backfilled category and title keywords', async () => {
  const posts = await loadPosts()
  const actual = Object.fromEntries(posts.map((post) => [post.slug, post.category]))

  assert.deepEqual(actual, categoryBySlug)
  for (const post of posts) {
    assert.equal(categorySlugs.includes(listingCategory(post.category)), true, post.slug)
  }

  const bySlug = Object.fromEntries(posts.map((post) => [post.slug, post]))
  assert.ok(bySlug['bitlocker-startup-pin-after-autopilot'].tags.includes('bitlocker'))
  assert.ok(bySlug['bitlocker-startup-pin-after-autopilot'].tags.includes('autopilot'))
  assert.ok(bySlug['using-filters-to-assign-apps-policies-and-profiles-in-microsoft-intune'].tags.includes('filters'))
})

test('published tag lists have no case-insensitive duplicates', async () => {
  const posts = await loadPosts()
  for (const post of posts) {
    const seen = new Set()
    for (const tag of post.tags ?? []) {
      const key = String(tag).trim().toLowerCase()
      assert.equal(seen.has(key), false, `${post.slug} repeats ${tag}`)
      seen.add(key)
    }
  }
})

test('a category from a url that names an Object.prototype member stays a string', () => {
  for (const slug of ['__proto__', 'constructor', 'toString', 'hasOwnProperty']) {
    assert.equal(listingCategory(slug), slug.toLowerCase())
    assert.equal(typeof categoryLabel(slug), 'string')
    assert.deepEqual(filterPosts([{ category: 'intune' }], { category: slug }), [])
  }
})

test('a search finds the posts whose title, description, category or tags begin each of its words', () => {
  const posts = [
    { slug: 'pin', title: 'Add a BitLocker startup PIN after Autopilot', description: 'A Win32 app that asks for the PIN.', category: 'intune', tags: ['bitlocker', 'autopilot'] },
    { slug: 'jamf', title: 'Back Up or Restore Jamf Pro Objects with PowerShell', description: 'Keep the configuration.', category: 'endpoint-management', tags: ['jamf', 'mdm'] },
    { slug: 'agents', title: 'AI Agents Changed How I Build Things', description: 'What I still maintain by hand.', category: 'ai', tags: ['ai'] },
    { slug: 'graph', title: 'Top 20 Graph API Cmdlets', description: 'The Microsoft Graph cmdlets I use most, and the details.', category: 'microsoft-graph', tags: ['microsoft-graph'] },
  ]
  const found = (query) => searchPosts(posts, query).map((post) => post.slug)

  assert.deepEqual(found('BitLocker'), ['pin'])
  // A word matches where a word of the post starts: `power` is PowerShell,
  // and `ai` is not the middle of "maintain" or "details".
  // (The Graph note is listed on the PowerShell shelf.)
  assert.deepEqual(found('power'), ['jamf', 'graph'])
  assert.deepEqual(found('ai'), ['agents'])
  assert.deepEqual(found('shell'), [])
  // Every word must match, in any order, whatever the case and punctuation.
  assert.deepEqual(found('pin autopilot'), ['pin'])
  assert.deepEqual(found('autopilot, PIN!'), ['pin'])
  assert.deepEqual(found('pin graph'), [])
  // The category and the tags count, and so does the shelf a category is
  // listed on.
  assert.deepEqual(found('endpoint'), ['jamf'])
  assert.deepEqual(found('intune'), ['pin', 'jamf'])
  assert.deepEqual(found('career'), ['agents'])
  assert.deepEqual(found('mdm'), ['jamf'])
  assert.deepEqual(found('graph'), ['graph'])
  // No words: every post, in the order given.
  assert.deepEqual(found(''), ['pin', 'jamf', 'agents', 'graph'])
  assert.deepEqual(found('  ,  '), ['pin', 'jamf', 'agents', 'graph'])
})

test('a search over the published posts finds every BitLocker note and nothing else', async () => {
  const posts = await loadPosts()
  const found = searchPosts(posts, 'bitlocker').map((post) => post.slug)
  const expected = posts
    .filter((post) => [post.title, post.description, ...(post.tags ?? [])].join(' ').toLowerCase().includes('bitlocker'))
    .map((post) => post.slug)
  assert.ok(found.length >= 2)
  assert.deepEqual(found, expected)
})
