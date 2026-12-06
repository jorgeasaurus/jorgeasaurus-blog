// Post images are authored as PNG, JPEG or GIF under public/images/posts and
// served as a WebP sibling that scripts/optimize-images.mjs writes next to
// each one (same folder, same base name). Social cards are left alone: link
// previews and sent newsletters point at those files.

const source = /^\/images\/posts\/.+\.(?:png|jpe?g|gif)$/i
const socialCard = /\/socialcard\.[a-z]+$/i

export function isOptimizedSource(src) {
  return typeof src === 'string' && source.test(src) && !socialCard.test(src)
}

/** The path a post image is served from; anything else is returned as it is. */
export function optimizedSrc(src) {
  return isOptimizedSource(src) ? src.replace(/\.[a-z]+$/i, '.webp') : src
}
