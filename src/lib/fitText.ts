/*
  Sets one line of type exactly as wide as the box it is in: measured at a
  probe size and scaled, because advance widths differ from font to font.
*/
const probe = 100

export function fitText(line: HTMLElement) {
  const box = line.parentElement!
  let width = 0
  const fit = () => {
    const { paddingLeft, paddingRight } = getComputedStyle(box)
    const available = box.clientWidth - Number.parseFloat(paddingLeft) - Number.parseFloat(paddingRight)
    line.style.fontSize = `${probe}px`
    const natural = line.offsetWidth
    line.style.fontSize = natural > 0 ? `${(probe * available) / natural}px` : ''
  }
  fit()
  let left = false
  void document.fonts?.ready.then(() => {
    if (!left) fit()
  })
  // Its own height follows the type, so only a change of width refits it.
  const observer = new ResizeObserver(() => {
    if (box.clientWidth === width) return
    width = box.clientWidth
    fit()
  })
  observer.observe(box)
  return () => {
    left = true
    observer.disconnect()
  }
}
