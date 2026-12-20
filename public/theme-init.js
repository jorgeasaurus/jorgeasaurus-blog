/*
  Apply a reader's saved light or dark choice before first paint so reloads do
  not flash the OS scheme first. Absent a saved choice, CSS follows
  prefers-color-scheme natively. Storage errors (private/blocked) are ignored.
*/
(function () {
  try {
    var value = window.localStorage.getItem('site-color-scheme')
    if (value === 'light' || value === 'dark') {
      document.documentElement.dataset.colorScheme = value
    }
  } catch {
    // Follow the system color scheme when storage is unavailable.
  }
  // The built home page opens with its landing. A link to a search shows the
  // listing alone, so keep the landing from being drawn before the script
  // takes it away (src/styles/landing.css, src/pages/Home.tsx).
  var page = window.location
  if (page.pathname === '/' && (new URLSearchParams(page.search).get('q') || '').trim()) {
    document.documentElement.dataset.search = ''
  }
})()
