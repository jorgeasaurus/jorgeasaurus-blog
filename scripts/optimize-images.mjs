// Writes the image files the site serves from the ones it is authored with.
//
//   Post images   public/images/posts/**/*.{png,jpg,jpeg,gif} (not socialcard.*)
//                 -> a .webp sibling, at most MAX_WIDTH wide and MAX_BYTES big.
//                 PNG stays lossless (UI screenshots) when that fits the budget
//                 and is no bigger than the PNG; everything else is lossy,
//                 stepping quality down until it fits.
//   Backdrop      public/images/site/wallpaper.webp
//                 -> wallpaper-<width>w.avif and .webp for each width in
//                 BACKDROP_WIDTHS (chosen in src/styles/App.css).
//
// Runs at the start of `npm run build`. It is idempotent: scripts/image-manifest.json
// records the hash of each source and the settings it was encoded with, and a
// source whose record and outputs are current is skipped (sharp is not even
// loaded). Add an image, run the build (or `npm run optimize:images`), commit
// the new .webp and the manifest. `--check` writes nothing and fails if
// anything is missing or stale.

import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { dirname, extname, join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { isOptimizedSource, optimizedSrc } from '../src/lib/optimizedImage.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const publicDir = join(root, 'public')
const manifestPath = join(root, 'scripts/image-manifest.json')
const checkOnly = process.argv.includes('--check')

// Bump when the encoding rules below change, to re-encode everything.
const SETTINGS = 1
// Twice the article column (792 CSS px at its widest).
const MAX_WIDTH = 1600
// The audit's ceiling for a post image is 300 KB; leave some room under it.
const MAX_BYTES = 280_000
const LOSSY_QUALITIES = [86, 80, 74, 68, 60, 50]

const BACKDROP_SOURCE = 'images/site/wallpaper.webp'
const BACKDROP_WIDTHS = [1080, 1440, 1920, 2560, 3840]
// The two largest are only used on dense or very wide screens, where a lower
// AVIF quality is not visible; it keeps them near a quarter and a half megabyte.
const BACKDROP_FORMATS = {
  avif: (width) => ({ quality: width > 1920 ? 50 : 60, effort: 6 }),
  webp: () => ({ quality: 60, effort: 6 }),
}

const posix = (path) => path.split(sep).join('/')
const hashOf = (buffer) => createHash('sha256').update(buffer).digest('hex').slice(0, 16)

function walk(dir) {
  return readdirSync(dir, { withFileTypes: true })
    .sort((a, b) => a.name.localeCompare(b.name, 'en'))
    .flatMap((entry) => entry.isDirectory() ? walk(join(dir, entry.name)) : [join(dir, entry.name)])
}

let sharpModule
async function sharp(...args) {
  sharpModule ??= (await import('sharp')).default
  return sharpModule(...args)
}

async function encodePostImage(input, file) {
  const extension = extname(file).toLowerCase()
  const animated = extension === '.gif'
  const pipeline = async () => (await sharp(input, { animated })).resize({ width: MAX_WIDTH, withoutEnlargement: true })
  const attempts = [
    ...(extension === '.png' ? [{ mode: 'lossless', options: { lossless: true, effort: 6 } }] : []),
    ...LOSSY_QUALITIES.map((quality) => ({ mode: `q${quality}`, options: { quality, effort: 6, smartSubsample: true } })),
  ]
  for (const { mode, options } of attempts) {
    const { data, info } = await (await pipeline()).webp(options).toBuffer({ resolveWithObject: true })
    // Lossless only pays when it is no bigger than the file it replaces (a
    // resized diagram can come out larger than its PNG).
    if (data.length <= MAX_BYTES && (mode !== 'lossless' || data.length <= input.length)) {
      return { data, mode, width: info.width, height: info.pageHeight ?? info.height }
    }
  }
  throw new Error(`${file}: still over ${MAX_BYTES} bytes at the lowest quality; shrink the source`)
}

const previous = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, 'utf8')) : {}
const manifest = {}
const stale = []
let written = 0

function current(key, hash, outputs) {
  const record = previous[key]
  return record && record.settings === SETTINGS && record.sourceHash === hash
    && outputs.every((output) => existsSync(join(publicDir, output)))
}

// Post images
const sources = walk(join(publicDir, 'images/posts'))
  .map((file) => posix(relative(publicDir, file)))
  .filter((file) => isOptimizedSource(`/${file}`))

// A source's served copy, as a path under public/. Never the source itself.
function outputFor(file) {
  const output = optimizedSrc(`/${file}`).slice(1)
  if (output === file || !output.endsWith('.webp')) throw new Error(`${file}: no distinct output path`)
  return output
}

const outputs = new Map()
for (const file of sources) {
  const output = outputFor(file)
  if (outputs.has(output)) {
    throw new Error(`${file} and ${outputs.get(output)} would both be served as ${output}; rename one`)
  }
  outputs.set(output, file)
}

for (const file of sources) {
  const input = readFileSync(join(publicDir, file))
  const sourceHash = hashOf(input)
  const output = outputFor(file)
  if (current(file, sourceHash, [output])) {
    manifest[file] = previous[file]
    continue
  }
  if (checkOnly) {
    stale.push(file)
    continue
  }
  const { data, mode, width, height } = await encodePostImage(input, file)
  writeFileSync(join(publicDir, output), data)
  manifest[file] = { settings: SETTINGS, sourceHash, sourceBytes: input.length, output, bytes: data.length, width, height, mode }
  written += 1
  console.log(`${file}: ${input.length} -> ${data.length} bytes (${mode}, ${width}x${height})`)
}

// Backdrop
{
  const input = readFileSync(join(publicDir, BACKDROP_SOURCE))
  const sourceHash = hashOf(input)
  const variants = BACKDROP_WIDTHS.flatMap((width) =>
    Object.keys(BACKDROP_FORMATS).map((format) => ({ width, format, output: `images/site/wallpaper-${width}w.${format}` })),
  )
  if (current(BACKDROP_SOURCE, sourceHash, variants.map(({ output }) => output))) {
    manifest[BACKDROP_SOURCE] = previous[BACKDROP_SOURCE]
  } else if (checkOnly) {
    stale.push(BACKDROP_SOURCE)
  } else {
    const record = { settings: SETTINGS, sourceHash, sourceBytes: input.length, outputs: {} }
    for (const { width, format, output } of variants) {
      const data = await (await sharp(input)).resize({ width, withoutEnlargement: true })[format](BACKDROP_FORMATS[format](width)).toBuffer()
      writeFileSync(join(publicDir, output), data)
      record.outputs[output] = data.length
      written += 1
      console.log(`${output}: ${data.length} bytes`)
    }
    manifest[BACKDROP_SOURCE] = record
  }
}

if (checkOnly) {
  if (stale.length > 0) {
    console.error(`Images without a current optimized copy (run \`npm run optimize:images\`):\n  ${stale.join('\n  ')}`)
    process.exit(1)
  }
  console.log(`optimize-images: ${sources.length + 1} sources are current`)
} else {
  const serialized = `${JSON.stringify(manifest, null, 2)}\n`
  if (!existsSync(manifestPath) || readFileSync(manifestPath, 'utf8') !== serialized) writeFileSync(manifestPath, serialized)
  const over = Object.entries(manifest).filter(([, record]) => record.bytes > MAX_BYTES)
  if (over.length > 0) throw new Error(`Over budget: ${over.map(([file]) => file).join(', ')}`)
  const total = Object.values(manifest).reduce((sum, record) => sum + (record.bytes ?? 0), 0)
  console.log(`optimize-images: ${written} written, ${sources.length + 1} sources tracked, post images total ${total} bytes (${statSync(manifestPath).size} byte manifest)`)
}
