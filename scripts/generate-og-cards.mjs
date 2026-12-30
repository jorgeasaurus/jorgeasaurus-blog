// Writes the cards link previews show (SEO-5), 1200x630 PNG:
//
//   public/images/social-card.png   the site's card, which every page but a
//                                   post points at: the Swiss Forest Green
//                                   brand lockup, emblem, and tagline
//   public/images/og/<slug>.png     for each post without a `socialImage`
//                                   in posts.ts: the brand lockup, outlined
//                                   category pill, post title, and colophon
//
// Chrome (through Playwright) draws them in the site's self-hosted fonts on a
// crisp #ffffff poster ground in #165b37 Forest Green ink. Every card's text
// is checked to clear 4.5:1 contrast before writing.
//
// Run `npm run og:cards` after adding a post or changing a title, then commit
// the cards and scripts/og-card-manifest.json. It is idempotent: a card whose
// record and file are current is skipped; when every card is current, no
// browser is started.
//
//   node scripts/generate-og-cards.mjs          draw what is missing or stale
//   node scripts/generate-og-cards.mjs --check  write nothing; warn of a stale
//                                               card and fail on a missing one
//                                               (the build runs this)

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { postCardImage, siteCardImage } from '../src/lib/pageMetadata.mjs'
import { categoryLabel } from '../src/lib/postSearch.mjs'
import { escapeXml, loadPosts } from './lib/site.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const publicDir = join(root, 'public')
const manifestPath = join(root, 'scripts/og-card-manifest.json')
const fontsDir = join(root, 'src/assets/fonts')
const checkOnly = process.argv.includes('--check')

// Bump when the drawing below changes, to redraw every card.
const SETTINGS = 3
const WIDTH = 1200
const HEIGHT = 630
const MIN_CONTRAST = 4.5
const ORIGIN = 'https://og-card.invalid'

const posts = await loadPosts()
const siteYear = posts.reduce((latest, post) => {
  const year = Number.parseInt(post.date.slice(0, 4), 10)
  return Number.isFinite(year) && year > latest ? year : latest
}, 2026)

// Each card to write, with the record that says what it is drawn from.
const cards = [
  { file: siteCardImage.src, record: { settings: SETTINGS, theme: 'forest-swiss', year: siteYear } },
  ...posts.filter((post) => !post.socialImage).map((post) => ({
    file: postCardImage(post.slug).src,
    title: post.title,
    category: categoryLabel(post.category),
    record: { settings: SETTINGS, theme: 'forest-swiss', title: post.title, category: categoryLabel(post.category), year: siteYear },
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
  const browser = await chromium.launch({ channel: 'chrome' })
  try {
    const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: 1, colorScheme: 'light', reducedMotion: 'reduce' })
    let card
    page.on('pageerror', (error) => console.error(`og cards: ${card.file}: ${error.message}`))
    await page.route(`${ORIGIN}/**`, (route) => {
      const { pathname } = new URL(route.request().url())
      if (pathname === '/') return route.fulfill({ contentType: 'text/html', body: cardHtml(card) })
      if (pathname.startsWith('/fonts/')) return route.fulfill({ contentType: 'font/woff2', body: readFileSync(join(fontsDir, pathname.slice('/fonts/'.length))) })
      return route.abort()
    })
    for (card of pending) {
      await page.goto(`${ORIGIN}/`)
      await page.waitForFunction(() => window.cardReady === true)
      const shot = await page.screenshot({ type: 'png' })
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

async function worstContrast(sharp, page, file) {
  const lines = await page.evaluate(() => [...document.querySelectorAll('.card h1, .card .name, .card .pill, .card .tagline, .card .foot span')].flatMap((element) => {
    const range = document.createRange()
    range.selectNodeContents(element)
    const color = getComputedStyle(element).color.match(/\d+/g).slice(0, 3).map(Number)
    return [...range.getClientRects()].map(({ x, y, width, height }) => ({ color, x, y, width, height }))
  }))
  await page.addStyleTag({ content: '.card, .card * { color: transparent !important; border-color: transparent !important; }' })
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

function cardHtml({ title, category }) {
  const brandMarkSvg = `<svg class="mark" viewBox="0 0 108 44" fill="none" aria-hidden="true">
  <rect x="2" y="2" width="104" height="40" rx="20" stroke="currentColor" stroke-width="3.5" />
  <path d="M 38 2 A 20 20 0 0 0 38 42" stroke="currentColor" stroke-width="3.5" />
  <path d="M 70 2 A 20 20 0 0 1 70 42" stroke="currentColor" stroke-width="3.5" />
  <circle cx="54" cy="22" r="20" stroke="currentColor" stroke-width="3.5" />
  <path d="M 47.5 13 L 63.5 22 L 47.5 31 L 47.5 26.4 L 55.4 22 L 47.5 17.6 Z" fill="currentColor" />
</svg>`
  const body = title
    ? `<div class="top">
    <div class="brand-lockup">${brandMarkSvg}<b class="name">Jorgeasaurus</b></div>
    <span class="pill">${escapeXml(category)}</span>
  </div>
  <h1>${escapeXml(title)}</h1>
  <div class="foot"><span>Field Notes Dept.</span><span>&copy; ${siteYear} / jorgeasaur.us</span></div>`
    : `<div class="brand-site">
    <h1>Jorgeasaurus</h1>
    ${brandMarkSvg}
  </div>
  <div class="site-row">
    <span class="pill pill--lg">Field Notes</span>
    <span class="dash">&mdash;</span>
    <p class="tagline">Learn. Build. Automate.</p>
  </div>
  <div class="foot"><span>Endpoint Systems Dept.</span><span>&copy; ${siteYear} / jorgeasaur.us</span></div>`

  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><style>
@font-face { font-family: 'Instrument Sans'; font-weight: 400 700; src: url(/fonts/instrument-sans-latin-wght.woff2) format('woff2'); }
html, body { margin: 0; width: ${WIDTH}px; height: ${HEIGHT}px; overflow: hidden; }
body {
  box-sizing: border-box;
  display: grid;
  align-items: center;
  padding: 58px 86px;
  background: #ffffff;
  color: #165b37;
  font-family: 'Instrument Sans', sans-serif;
  font-weight: 700;
}
.card {
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
}
h1, p { margin: 0; }
.top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
}
.brand-lockup {
  display: inline-flex;
  align-items: center;
  gap: 18px;
}
.brand-lockup .mark { height: 42px; width: auto; color: #165b37; }
.name { font-size: 40px; letter-spacing: -0.045em; line-height: 1; }
.brand-site {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 32px;
}
.brand-site h1 {
  font-size: 112px;
  line-height: 0.9;
  letter-spacing: -0.055em;
}
.brand-site .mark { height: 92px; width: auto; color: #165b37; flex: none; }
.site-row {
  display: flex;
  align-items: center;
  gap: 24px;
}
.pill {
  display: inline-flex;
  align-items: center;
  padding: 8px 24px;
  border: 3.5px solid #165b37;
  border-radius: 999px;
  font-size: 26px;
  letter-spacing: -0.025em;
  line-height: 1.1;
  white-space: nowrap;
}
.pill--lg {
  padding: 12px 32px;
  border-width: 4px;
  font-size: 36px;
}
.dash { font-size: 42px; line-height: 1; }
.tagline { font-size: 44px; letter-spacing: -0.03em; line-height: 1.1; }
h1 {
  font-size: var(--size, 74px);
  line-height: 1.04;
  letter-spacing: -0.045em;
  text-wrap: balance;
}
.foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-top: 22px;
  border-top: 3.5px solid #165b37;
  font-size: 28px;
  letter-spacing: -0.02em;
  line-height: 1.2;
}
</style></head><body>
<div class="card">
  ${body}
</div>
<script type="module">
await document.fonts.ready
const heading = document.querySelector('.top + h1')
for (const size of heading ? [74, 68, 62, 56, 52, 48, 44] : []) {
  heading.style.setProperty('--size', size + 'px')
  if (heading.getBoundingClientRect().height <= size * 1.04 * 3 + 2) break
}
window.cardReady = true
</script>
</body></html>`
}
