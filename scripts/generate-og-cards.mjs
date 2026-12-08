// Writes the cards link previews show (SEO-5), 1200x630 PNG:
//
//   public/images/social-card.png   the site's card, which every page but a
//                                   post points at: the name and tagline
//   public/images/og/<slug>.png     for each post without a `socialImage`
//                                   in posts.ts: the name on a line above
//                                   the post's title, and the post's
//                                   category and the site's address under it
//
// Each is the listing's field (src/lib/fieldLook.mjs), held still and
// quieted round the text, which sits on the page's tone; the site's card is
// what /social-card shows. Chrome (through Playwright) draws them, in the
// site's own fonts. A card whose field did not draw, or whose text reads
// under 4.5:1 against the brightest pixel behind it, is not written.
//
// The field is drawn with WebGL on SwiftShader, Chrome's own software
// renderer, so a card comes out the same on any machine that runs the same
// Chrome. The engine draws a cheaper look (characters, not square cells) on a
// software renderer, to spare a live page's CPU, so the page here reports a
// hardware renderer's name and takes the look a visitor's GPU draws.
//
// Run `npm run og:cards` after adding a post or changing a title, then commit
// the cards and scripts/og-card-manifest.json. It is idempotent: the manifest
// records what each card was drawn from, and a card whose record and file are
// current is skipped; when every card is current, no browser is started.
//
//   node scripts/generate-og-cards.mjs          draw what is missing or stale
//   node scripts/generate-og-cards.mjs --check  write nothing; warn of a stale
//                                               card and fail on a missing one
//                                               (the build runs this)

import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { fieldLook } from '../src/lib/fieldLook.mjs'
import { postCardImage, siteCardImage } from '../src/lib/pageMetadata.mjs'
import { categoryLabel } from '../src/lib/postSearch.mjs'
import { escapeXml, loadPosts } from './lib/site.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const publicDir = join(root, 'public')
const manifestPath = join(root, 'scripts/og-card-manifest.json')
const fontsDir = join(root, 'src/assets/fonts')
const engineDir = join(root, 'node_modules/asciify-engine/dist')
const checkOnly = process.argv.includes('--check')

// Bump when the drawing below changes, to redraw every card.
const SETTINGS = 2
const WIDTH = 1200
const HEIGHT = 630
const MIN_CONTRAST = 4.5
// The page the cards are drawn on; Playwright answers every request to it.
const ORIGIN = 'https://og-card.invalid'

const sha = (text) => createHash('sha256').update(text).digest('hex').slice(0, 16)

// What the field is drawn with: the engine's version and the look.
const engine = JSON.parse(readFileSync(join(root, 'node_modules/asciify-engine/package.json'), 'utf8')).version
const field = sha(JSON.stringify({ engine, fieldLook }))
const posts = await loadPosts()

// Each card to write, with the record that says what it is drawn from.
const cards = [
  { file: siteCardImage.src, record: { settings: SETTINGS, field } },
  ...posts.filter((post) => !post.socialImage).map((post) => ({
    file: postCardImage(post.slug).src,
    title: post.title,
    category: categoryLabel(post.category),
    record: { settings: SETTINGS, field, title: post.title, category: categoryLabel(post.category) },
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
    const { bytes, contrast } = drawn.get(file)
    mkdirSync(dirname(outputPath(file)), { recursive: true })
    writeFileSync(outputPath(file), bytes)
    manifest[file] = record
    console.log(`og cards: wrote ${file} (${bytes.length} bytes, text at least ${contrast.toFixed(2)}:1)`)
  }
  const sorted = Object.fromEntries(Object.entries(manifest)
    .filter(([file]) => cards.some((card) => card.file === file))
    .sort(([a], [b]) => a.localeCompare(b, 'en')))
  writeFileSync(manifestPath, `${JSON.stringify(sorted, null, 2)}\n`)
}

async function drawCards(sharp, pending) {
  const drawn = new Map()
  const { chromium } = await import('@playwright/test')
  const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
  try {
    const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: 1, colorScheme: 'dark', reducedMotion: 'reduce' })
    await page.addInitScript(reportHardwareRenderer)
    let card
    page.on('pageerror', (error) => console.error(`og cards: ${card.file}: ${error.message}`))
    await page.route(`${ORIGIN}/**`, (route) => {
      const { pathname } = new URL(route.request().url())
      if (pathname === '/') return route.fulfill({ contentType: 'text/html', body: cardHtml(card) })
      if (pathname.startsWith('/fonts/')) return route.fulfill({ contentType: 'font/woff2', body: readFileSync(join(fontsDir, pathname.slice('/fonts/'.length))) })
      return route.fulfill({ contentType: 'text/javascript', body: readFileSync(join(engineDir, pathname.slice('/engine/'.length))) })
    })
    for (card of pending) {
      await page.goto(`${ORIGIN}/`)
      const path = await page.waitForFunction(() => window.fieldPath).then((handle) => handle.jsonValue())
      if (path !== 'WebGL') throw new Error(`og cards: ${card.file}: the field took the engine's ${path} path, not its WebGL one`)
      const shot = await stillFrame(sharp, page, card.file)
      drawn.set(card.file, {
        bytes: await sharp(shot).removeAlpha().png({ compressionLevel: 9 }).toBuffer(),
        contrast: await worstContrast(sharp, page, card.file),
      })
    }
  } finally {
    await browser.close()
  }
  return drawn
}

// The field draws once, a frame or two after it mounts. The frame is taken
// once two screens in a row are the same and show its ink.
async function stillFrame(sharp, page, file) {
  let previous
  for (let attempt = 0; attempt < 100; attempt += 1) {
    const shot = await page.screenshot({ type: 'png' })
    if (previous?.equals(shot) && await inkPixels(sharp, shot) > 0) return shot
    previous = shot
    await page.waitForTimeout(100)
  }
  throw new Error(`og cards: ${file}: the field drew no still frame`)
}

// Pixels in the field's green: green well above red and blue.
async function inkPixels(sharp, image) {
  const { data } = await sharp(image).removeAlpha().raw().toBuffer({ resolveWithObject: true })
  let count = 0
  for (let index = 0; index < data.length; index += 3) {
    if (data[index + 1] > 60 && data[index + 1] > data[index] + 40 && data[index + 1] > data[index + 2] + 30) count += 1
  }
  return count
}

// The lowest contrast of any line of the card's text against the brightest
// pixel behind it, read with the text taken away.
async function worstContrast(sharp, page, file) {
  const lines = await page.evaluate(() => [...document.querySelectorAll('.card span, .card h1, .card .name')].flatMap((element) => {
    const range = document.createRange()
    range.selectNodeContents(element)
    const color = getComputedStyle(element).color.match(/\d+/g).slice(0, 3).map(Number)
    return [...range.getClientRects()].map(({ x, y, width, height }) => ({ color, x, y, width, height }))
  }))
  await page.addStyleTag({ content: '.card, .card * { color: transparent !important; }' })
  const { data } = await sharp(await page.screenshot({ type: 'png' })).removeAlpha().raw().toBuffer({ resolveWithObject: true })
  let worst = Infinity
  for (const { color, x, y, width, height } of lines) {
    for (let row = Math.floor(y); row < Math.ceil(y + height); row += 1) {
      for (let column = Math.floor(x); column < Math.ceil(x + width); column += 1) {
        const index = (row * WIDTH + column) * 3
        worst = Math.min(worst, contrast(color, [data[index], data[index + 1], data[index + 2]]))
      }
    }
  }
  if (!(worst >= MIN_CONTRAST)) throw new Error(`og cards: ${file}: text reads at ${worst.toFixed(2)}:1, under ${MIN_CONTRAST}:1`)
  return worst
}

function contrast(a, b) {
  const luminance = (rgb) => rgb.map((value) => {
    const channel = value / 255
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
  }).reduce((sum, channel, index) => sum + channel * [0.2126, 0.7152, 0.0722][index], 0)
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (light + 0.05) / (dark + 0.05)
}

// Runs in the page before its scripts: names a hardware renderer (see the
// head of this file).
function reportHardwareRenderer() {
  for (const Context of [WebGLRenderingContext, WebGL2RenderingContext]) {
    const getParameter = Context.prototype.getParameter
    Context.prototype.getParameter = function (name) {
      // RENDERER and UNMASKED_RENDERER_WEBGL
      if (name === 0x1f01 || name === 0x9246) return 'ANGLE (og cards)'
      return getParameter.call(this, name)
    }
  }
}

// The card's page, laid out as /social-card is at 1200x630
// (src/styles/App.css): the prompt and the mono lines in IBM Plex Mono, the
// name and the title in Instrument Sans, in the dark scheme's tokens. A
// title takes the largest size at which it fits in three lines; then the
// field is drawn, held still, and quieted round the text.
function cardHtml({ title, category }) {
  const text = title
    ? `<p class="brand"><span>&gt;</span><b class="name">Jorgeasaurus</b></p>
  <h1>${escapeXml(title)}</h1>
  <p class="meta"><span>${escapeXml(category)}</span><span>jorgeasaur.us</span></p>`
    : `<p class="brand site"><span>&gt;</span><b class="name">Jorgeasaurus</b></p>
  <p class="meta site"><span>Learn. Build. Automate.</span></p>`
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><style>
@font-face { font-family: 'Instrument Sans'; font-weight: 400 700; src: url(/fonts/instrument-sans-latin-wght.woff2) format('woff2'); }
@font-face { font-family: 'IBM Plex Mono'; font-weight: 700; src: url(/fonts/ibm-plex-mono-latin-700.woff2) format('woff2'); }
:root { --sprout: #9df0b6; color-scheme: dark; }
html, body { margin: 0; width: ${WIDTH}px; height: ${HEIGHT}px; overflow: hidden; }
body { box-sizing: border-box; display: grid; align-items: center; padding: 42px 112px; background: #040806; color: #f7fdf9; font-family: 'Instrument Sans', sans-serif; font-weight: 700; }
.field { position: absolute; inset: 0; }
.card { position: relative; width: fit-content; display: grid; gap: 28px; }
p, h1 { margin: 0; }
.brand { display: flex; align-items: baseline; gap: 14px; font-size: 40px; letter-spacing: -0.05em; line-height: 1; }
.brand span, .meta { color: #d7ffe3; font-family: 'IBM Plex Mono', monospace; }
.brand span { font-size: 38px; letter-spacing: 0; }
.brand.site { gap: 24px; font-size: 121.6px; letter-spacing: -0.07em; line-height: 0.84; }
.brand.site span { font-size: 112px; line-height: 0.82; }
h1 { max-width: 976px; font-size: var(--size, 76px); line-height: 1.08; letter-spacing: -0.035em; text-wrap: balance; }
.meta { display: flex; justify-content: space-between; gap: 48px; font-size: 22px; letter-spacing: 0.18em; line-height: 1.2; text-transform: uppercase; }
.meta.site { margin-left: 6px; font-size: 32px; }
</style></head><body>
<div class="field"></div>
<div class="card">
  ${text}
</div>
<script type="module">
import { background, drift } from '/engine/kit.js'
await document.fonts.ready
const heading = document.querySelector('h1')
for (const size of heading ? [76, 70, 64, 58, 54, 50, 46, 42] : []) {
  heading.style.setProperty('--size', size + 'px')
  if (heading.getBoundingClientRect().height <= size * 1.08 * 3 + 1) break
}
const field = background(document.querySelector('.field'), {
  preset: drift,
  ...${JSON.stringify(fieldLook)},
  cursor: false,
  tap: false,
  clear: document.querySelector('.card'),
  reducedMotion: true,
  lazy: false,
})
window.fieldPath = field.field ? 'WebGL' : field.supported ? '2D canvas' : 'no drawing'
</script>
</body></html>`
}
