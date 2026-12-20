/* The arithmetic the home page's scroll stages are written in. */

export const clamp = (value: number, min = 0, max = 1) => Math.min(max, Math.max(min, value))
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
/** Where `value` sits between a and b, held to 0–1: the unit every beat is written in. */
export const range = (value: number, a: number, b: number) => clamp((value - a) / (b - a))
export const smoothstep = (t: number) => t * t * (3 - 2 * t)
export const easeOutCubic = (t: number) => 1 - (1 - t) ** 3
export const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2)

/**
 * Progress through a tall section whose child is `position: sticky`: 0 when
 * the section's top meets the window's, 1 when the child is about to unpin.
 */
export function pinProgress(section: HTMLElement) {
  const rect = section.getBoundingClientRect()
  const height = window.innerHeight
  return { p: clamp(-rect.top / Math.max(1, rect.height - height)), rect, height }
}

/** A repeatable source of numbers in 0–1, so a drawing is the same on every visit. */
export function seeded(seed: number) {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
