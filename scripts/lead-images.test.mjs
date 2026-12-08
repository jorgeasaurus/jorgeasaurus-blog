import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { leadImageFor, webpHasAlpha } from './lib/lead-images.mjs'

const served = '/images/posts/example/hero.webp'
const lead = (width, height, more = {}) =>
  leadImageFor({ served, size: { width, height }, cutout: false, excluded: false, ...more })

test('a landscape or square hero, up to twice as wide as tall, leads at its own size', () => {
  assert.deepEqual(lead(1536, 1024), { src: served, width: 1536, height: 1024, cutout: false })
  assert.deepEqual(lead(1024, 1024), { src: served, width: 1024, height: 1024, cutout: false })
  assert.deepEqual(lead(2000, 1000), { src: served, width: 2000, height: 1000, cutout: false })
})

test('a portrait strip or a panorama does not lead', () => {
  assert.equal(lead(373, 685), undefined)
  assert.equal(lead(999, 1000), undefined)
  assert.equal(lead(2010, 1000), undefined)
  assert.equal(lead(1449, 394), undefined)
})

test('an excluded hero, or one with no recorded size, does not lead', () => {
  assert.equal(lead(1200, 800, { excluded: true }), undefined)
  assert.equal(leadImageFor({ served, size: undefined, cutout: false, excluded: false }), undefined)
})

test('a cutout keeps its mark so the lead can set it on a plate', () => {
  assert.equal(lead(1024, 1024, { cutout: true })?.cutout, true)
})

const image = (path) => readFileSync(new URL(`../public/images/posts/${path}`, import.meta.url))

test('transparency is read from the served WebP', () => {
  // A logo on a transparent ground (lossless, alpha used).
  assert.equal(webpHasAlpha(image('bootstrap-your-intune-tenant-in-a-single-command/IHKLogo.webp')), true)
  // A screenshot whose PNG has an alpha channel that is opaque everywhere.
  assert.equal(webpHasAlpha(image('back-up-or-restore-jamf-pro-objects-with-powershell/image-1.webp')), false)
  // A lossy WebP.
  assert.equal(webpHasAlpha(image('ai-agents-changed-how-i-build-things/ai-in-the-loop.webp')), false)
  assert.throws(() => webpHasAlpha(Buffer.from('not an image at all')), /not a WebP/)
})
