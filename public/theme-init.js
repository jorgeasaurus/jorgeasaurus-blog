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
})()
