/*
  The listing's lead (src/components/PostCard.tsx) shows its post's hero beside
  the title on a wide page. Which hero qualifies is decided here, at build
  time, so the listing ships a few entries instead of every post's images.

  A hero (postHeroImage: a post's only image) leads when
    - its size is recorded in src/content/imageMetadata.ts,
    - it is landscape or square and at most twice as wide as it is tall, so
      it fills its well: a portrait strip or a panorama would sit in a band of
      empty well, and
    - src/content/leadImageExclusions.mjs does not name it.
  A hero whose served image has transparency is a cutout, drawn for a light
  page, so the lead sets it on a light plate in both schemes.
*/

export const minAspect = 1
export const maxAspect = 2

/** The lead's picture for a hero, or undefined when it should not lead. */
export function leadImageFor({ served, size, cutout, excluded }) {
  if (!size || excluded) return undefined
  const aspect = size.width / size.height
  if (aspect < minAspect || aspect > maxAspect) return undefined
  return { src: served, width: size.width, height: size.height, cutout }
}

/*
  Whether a WebP file has transparency, from its header: a lossless image
  says so in its VP8L header, an extended one in its VP8X flags, and a
  simple lossy one has none.
*/
export function webpHasAlpha(buffer) {
  if (buffer.toString('ascii', 0, 4) !== 'RIFF' || buffer.toString('ascii', 8, 12) !== 'WEBP') {
    throw new Error('not a WebP file')
  }
  const chunk = buffer.toString('ascii', 12, 16)
  if (chunk === 'VP8X') return (buffer[20] & 0x10) !== 0
  if (chunk === 'VP8L') return ((buffer.readUInt32LE(21) >>> 28) & 1) === 1
  return false
}
