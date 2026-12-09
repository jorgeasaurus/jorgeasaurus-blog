/*
  How the site's field looks, wherever it is drawn with asciify-engine's
  `drift` preset: behind the site's pages (listingField.ts), /social-card
  (pages/SocialCard.tsx) and the link-preview cards
  (scripts/generate-og-cards.mjs). Small square cells in an ordered dither
  of one green, the --sprout token.
*/
export const fieldLook = {
  palette: '--sprout',
  cellSize: 5,
  look: { mark: 'bayer', scale: 2, cellAspect: 1 },
}
