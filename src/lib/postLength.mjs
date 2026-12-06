// How long a post is to read, in the words a reader reads: its MDX source
// without the front matter and without fenced code. The build counts them
// (scripts/generate-reading-minutes.mjs); a post over `longPostWords` opens
// with a compact newsletter signup as well as ending with one (CRO-3).

export const longPostWords = 1500

export function proseWords(source) {
  return source
    .replace(/^---\r?\n[\s\S]*?\r?\n---/, ' ')
    .replace(/^```[^\n]*\n[\s\S]*?^```[ \t]*$/gm, ' ')
    .split(/\s+/)
    .filter((word) => /[A-Za-z0-9]/.test(word)).length
}
