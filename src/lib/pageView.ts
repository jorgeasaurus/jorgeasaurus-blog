// One GA4 page_view per pathname and search. Hash-only changes and repeated
// renders of the same address do not send another view.
let lastPath: string | null = null

export default function trackPageView() {
  const gtag = window.gtag
  if (typeof gtag !== 'function') return
  const pagePath = `${window.location.pathname}${window.location.search}`
  if (pagePath === lastPath) return
  lastPath = pagePath
  gtag('event', 'page_view', {
    page_path: pagePath,
    page_location: `${window.location.origin}${pagePath}`,
    page_title: document.title,
  })
}
