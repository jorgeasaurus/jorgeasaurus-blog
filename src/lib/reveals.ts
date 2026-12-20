/*
  The quiet entrance of what lies between the pinned stages. The built page
  shows every [data-reveal]; only once this runs are the ones out of sight
  hidden, to appear the first time they are scrolled to. What is already on
  screen is left as it is, so nothing blinks.
*/
export function watchReveals(root: HTMLElement) {
  if (!('IntersectionObserver' in window)) return () => {}
  const observer = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting) continue
      target.setAttribute('data-reveal', 'in')
      observer.unobserve(target)
    }
  }, { rootMargin: '0px 0px -10% 0px' })
  for (const target of root.querySelectorAll<HTMLElement>('[data-reveal]')) {
    const { top, bottom } = target.getBoundingClientRect()
    if (bottom > 0 && top < window.innerHeight) continue
    target.setAttribute('data-reveal', 'out')
    observer.observe(target)
  }
  return () => observer.disconnect()
}
