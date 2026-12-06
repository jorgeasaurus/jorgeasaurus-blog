// Writes the card a link preview shows for each post that has none of its own,
// and the compressed card every other page is shared with (SEO-5).
//
//   public/images/social-card.png   the site's card, kept as the master
//     -> public/images/social-card.jpg       the same card as a JPEG: the
//                                            fallback the pages point at
//     -> public/images/og/<slug>.jpg         for each post without a
//                                            `socialImage` in posts.ts: the
//                                            same forest and glass panel, the
//                                            name moved to a line above the
//                                            post's title, and the post's
//                                            category and the site's address
//                                            under it. 1200x630.
//
// Run `npm run og:cards` after adding a post or changing a title, then commit
// the cards and scripts/og-card-manifest.json. It is idempotent: the manifest
// records what each card was drawn from, and a card whose record and file are
// current is skipped; when every card is current, no browser is started. Chrome
// (through Playwright) sets the text, in the site's own fonts.
//
//   node scripts/generate-og-cards.mjs          draw what is missing or stale
//   node scripts/generate-og-cards.mjs --check  write nothing; warn of a stale
//                                               card and fail on a missing one
//                                               (the build runs this)

import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { postCardImage, siteCardImage } from '../src/lib/pageMetadata.mjs'
import { categoryLabel } from '../src/lib/postSearch.mjs'
import { escapeXml, loadPosts } from './lib/site.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const publicDir = join(root, 'public')
const manifestPath = join(root, 'scripts/og-card-manifest.json')
const masterPath = join(publicDir, 'images/social-card.png')
const fontsDir = join(root, 'src/assets/fonts')
const checkOnly = process.argv.includes('--check')

// Bump when the drawing below changes, to redraw every card.
const SETTINGS = 1
const WIDTH = 1200
const HEIGHT = 630
const JPEG = { quality: 82, mozjpeg: true }
// The master's name and tagline, with their shadow and glow, inside its panel.
const NAME_BOX = { left: 90, top: 195, right: 920, bottom: 430 }

const sha = (buffer) => createHash('sha256').update(buffer).digest('hex').slice(0, 16)

const master = readFileSync(masterPath)
const masterHash = sha(master)
const posts = await loadPosts()

// Each card to write, with the record that says what it is drawn from.
const cards = [
  { file: siteCardImage.src, record: { settings: SETTINGS, master: masterHash } },
  ...posts.filter((post) => !post.socialImage).map((post) => ({
    file: postCardImage(post.slug).src,
    title: post.title,
    category: categoryLabel(post.category),
    record: { settings: SETTINGS, master: masterHash, title: post.title, category: categoryLabel(post.category) },
  })),
]

const manifest = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, 'utf8')) : {}
const outputPath = (file) => join(publicDir, file.slice(1))
const isCurrent = ({ file, record }) =>
  existsSync(outputPath(file)) && JSON.stringify(manifest[file]) === JSON.stringify(record)

const pending = cards.filter((card) => !isCurrent(card))

if (checkOnly) {
  const missing = pending.filter(({ file }) => !existsSync(outputPath(file)))
  for (const { file } of pending.filter((card) => !missing.includes(card))) {
    console.warn(`og cards: warning ${file} is stale; run npm run og:cards and commit it`)
  }
  if (missing.length > 0) {
    for (const { file } of missing) console.error(`og cards: ${file} is missing; run npm run og:cards and commit it`)
    process.exit(1)
  }
  console.log(`og cards: ${cards.length - pending.length} of ${cards.length} current`)
} else if (pending.length === 0) {
  console.log(`og cards: all ${cards.length} current`)
} else {
  const { default: sharp } = await import('sharp')
  const drawn = await drawCards(sharp, pending)
  for (const { file, record } of pending) {
    const bytes = drawn.get(file)
    mkdirSync(dirname(outputPath(file)), { recursive: true })
    writeFileSync(outputPath(file), bytes)
    manifest[file] = record
    console.log(`og cards: wrote ${file} (${bytes.length} bytes)`)
  }
  const sorted = Object.fromEntries(Object.entries(manifest)
    .filter(([file]) => cards.some((card) => card.file === file))
    .sort(([a], [b]) => a.localeCompare(b, 'en')))
  writeFileSync(manifestPath, `${JSON.stringify(sorted, null, 2)}\n`)
}

async function drawCards(sharp, pending) {
  const drawn = new Map()
  const toJpeg = (input) => sharp(input).flatten().jpeg(JPEG).toBuffer()
  const postCards = pending.filter((card) => card.title)
  if (pending.some((card) => card.file === siteCardImage.src)) drawn.set(siteCardImage.src, await toJpeg(master))
  if (postCards.length === 0) return drawn

  const background = await blankPanel(sharp)
  const { chromium } = await import('@playwright/test')
  const browser = await chromium.launch({ channel: 'chrome' })
  try {
    const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: 1 })
    for (const card of postCards) {
      await page.setContent(cardHtml(background, card), { waitUntil: 'load' })
      await page.evaluate(fitTitle)
      drawn.set(card.file, await toJpeg(await page.screenshot({ type: 'png' })))
    }
  } finally {
    await browser.close()
  }
  return drawn
}

// The master without its name and tagline: each column of the box is painted
// from the panel just above it to the panel just below it, then blurred into
// the panel around it. The panel is blurred glass, so nothing shows the seam.
async function blankPanel(sharp) {
  const { data, info } = await sharp(master).removeAlpha().raw().toBuffer({ resolveWithObject: true })
  const { left, top, right, bottom } = NAME_BOX
  const pixel = (x, y, channel) => data[(y * info.width + x) * 3 + channel]
  const rowAverage = (x, y, channel) => (pixel(x, y, channel) + pixel(x, y + 1, channel) + pixel(x, y + 2, channel) + pixel(x, y + 3, channel)) / 4
  const painted = Buffer.from(data)
  for (let x = left; x < right; x += 1) {
    for (let y = top; y < bottom; y += 1) {
      const t = (y - top) / (bottom - top)
      for (let channel = 0; channel < 3; channel += 1) {
        const above = rowAverage(x, top - 4, channel)
        const below = rowAverage(x, bottom, channel)
        painted[(y * info.width + x) * 3 + channel] = Math.round(above * (1 - t) + below * t)
      }
    }
  }
  const margin = 30
  const patch = { left: left - margin, top: top - margin, width: right - left + 2 * margin, height: bottom - top + 2 * margin }
  const raw = { raw: { width: info.width, height: info.height, channels: 3 } }
  const blurred = await sharp(painted, raw).extract(patch).blur(14).raw().toBuffer()
  const feather = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${patch.width}" height="${patch.height}">
    <filter id="f"><feGaussianBlur stdDeviation="12"/></filter>
    <rect x="${margin - 2}" y="${margin - 2}" width="${patch.width - 2 * margin + 4}" height="${patch.height - 2 * margin + 4}" fill="#fff" filter="url(#f)"/>
  </svg>`)
  const alpha = await sharp(feather).extractChannel(0).raw().toBuffer()
  const overlay = Buffer.alloc(patch.width * patch.height * 4)
  for (let i = 0; i < patch.width * patch.height; i += 1) {
    blurred.copy(overlay, i * 4, i * 3, i * 3 + 3)
    overlay[i * 4 + 3] = alpha[i]
  }
  return sharp(painted, raw)
    .composite([{ input: overlay, raw: { width: patch.width, height: patch.height, channels: 4 }, left: patch.left, top: patch.top }])
    .png()
    .toBuffer()
}

function dataUrl(type, buffer) {
  return `data:${type};base64,${buffer.toString('base64')}`
}

function font(file) {
  return dataUrl('font/woff2', readFileSync(join(fontsDir, file)))
}

// The panel's text, in the master's type: the prompt and the mono line in IBM
// Plex Mono, the name and the title in Instrument Sans.
function cardHtml(background, { title, category }) {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><style>
@font-face { font-family: 'Instrument Sans'; font-weight: 400 700; src: url(${font('instrument-sans-latin-wght.woff2')}) format('woff2'); }
@font-face { font-family: 'IBM Plex Mono'; font-weight: 700; src: url(${font('ibm-plex-mono-latin-700.woff2')}) format('woff2'); }
html, body { margin: 0; width: ${WIDTH}px; height: ${HEIGHT}px; overflow: hidden; }
body { background: url(${dataUrl('image/png', background)}) 0 0 / ${WIDTH}px ${HEIGHT}px no-repeat; color: #f7fdf9; font-family: 'Instrument Sans', sans-serif; }
.card { position: absolute; left: 122px; top: 104px; width: 956px; height: 422px; display: flex; flex-direction: column; justify-content: space-between; }
.brand { display: flex; align-items: baseline; gap: 14px; margin: 0; font-size: 40px; font-weight: 700; letter-spacing: -0.05em; line-height: 1; text-shadow: 0 2px 10px rgba(0, 0, 0, 0.5), 0 1px 1px rgba(0, 0, 0, 0.5); }
.brand span, .meta { color: #d7ffe3; font-family: 'IBM Plex Mono', monospace; font-weight: 700; }
.brand span { font-size: 38px; letter-spacing: 0; text-shadow: 0 0 30px rgba(157, 240, 182, 0.28); }
h1 { margin: 0; font-size: var(--size, 76px); font-weight: 700; line-height: 1.08; letter-spacing: -0.035em; text-wrap: balance; text-shadow: 0 2px 10px rgba(0, 0, 0, 0.5), 0 1px 1px rgba(0, 0, 0, 0.5); }
.meta { display: flex; justify-content: space-between; gap: 24px; margin: 0 0 0 4px; font-size: 22px; letter-spacing: 0.18em; line-height: 1.2; text-transform: uppercase; text-shadow: 0 2px 10px rgba(0, 0, 0, 0.42), 0 0 22px rgba(157, 240, 182, 0.2); }
</style></head><body>
<div class="card">
  <p class="brand"><span>&gt;</span>Jorgeasaurus</p>
  <h1>${escapeXml(title)}</h1>
  <p class="meta"><span>${escapeXml(category)}</span><span>jorgeasaur.us</span></p>
</div>
</body></html>`
}

// The largest title size at which the title takes three lines or fewer.
function fitTitle() {
  const heading = document.querySelector('h1')
  for (const size of [76, 70, 64, 58, 54, 50, 46, 42]) {
    heading.style.setProperty('--size', `${size}px`)
    if (heading.getBoundingClientRect().height <= size * 1.08 * 3 + 1) return size
  }
  return null
}
