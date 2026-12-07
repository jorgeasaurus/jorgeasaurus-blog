// The enforced Content-Security-Policy in vercel.json lets an inline script
// run only by its SHA-256 hash. script-src must list the hash of every inline
// script the build wrote and no other, so an edit to the script in index.html
// fails the build instead of being refused on the site. Runs at the end of
// `npm run build`.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import test from 'node:test'

const dist = new URL('../dist/', import.meta.url)
const { headers } = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'))
const policy = headers.find(({ source }) => source === '/(.*)')?.headers.find(({ key }) => key === 'Content-Security-Policy')?.value ?? ''
const scriptSrc = policy.split(';').map((directive) => directive.trim().split(/\s+/u)).find(([name]) => name === 'script-src')

test('security headers: script-src lists the hash of every inline script the build wrote, and no other', () => {
  assert.ok(scriptSrc, 'vercel.json sends no Content-Security-Policy with script-src for /(.*)')
  const used = new Set()
  for (const file of readdirSync(dist, { recursive: true }).filter((path) => path.endsWith('.html'))) {
    const html = readFileSync(new URL(file, dist), 'utf8')
    for (const [, attributes, body] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gu)) {
      // Structured data is not run, and a script with src is allowed by its origin.
      if (/\bsrc=|type="application\/ld\+json"/u.test(attributes)) continue
      const hash = `'sha256-${createHash('sha256').update(body).digest('base64')}'`
      assert.ok(scriptSrc.includes(hash), `${file}: an inline script hashes to ${hash}; script-src in vercel.json does not list it`)
      used.add(hash)
    }
  }
  assert.deepEqual(scriptSrc.filter((source) => source.startsWith("'sha256-")).toSorted(), [...used].toSorted())
})
