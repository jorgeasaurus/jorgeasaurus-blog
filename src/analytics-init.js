/*
  Google Analytics 4 loads once the page has loaded and the browser is idle,
  so it stays out of the first paint. js, config, and the landing page_view
  are queued at boot, in that order, so gtag.js can replay them after it
  arrives. Later client-side navigations send a page_view after the route
  title is written. Hash-only changes and boot URL cleanup are not page views.
  Listing search writes the address with replaceState, and that address
  change is a page view.
*/
(function () {
  var measurementId = 'G-C1DN56HMMV'
  window.dataLayer = window.dataLayer || []
  function gtag() {
    window.dataLayer.push(arguments)
  }
  window.gtag = gtag
  gtag('js', new Date())

  function canonicalPagePath() {
    var pathname = location.pathname.replace(/\/+$/, '') || '/'
    var params = new URLSearchParams(location.search)
    params.delete('category')
    params.delete('tag')
    params.delete('page')
    var search = params.toString()
    return pathname + (search ? '?' + search : '')
  }

  function snapshot() {
    var path = canonicalPagePath()
    return {
      page_path: path,
      page_location: location.origin + path,
      page_title: document.title,
    }
  }

  function sendPageView(view) {
    gtag('event', 'page_view', {
      page_title: view.page_title,
      page_location: view.page_location,
      page_path: view.page_path,
    })
  }

  var landing = snapshot()
  gtag('config', measurementId, {
    send_page_view: false,
    page_title: landing.page_title,
    page_location: landing.page_location,
    page_path: landing.page_path,
  })
  sendPageView(landing)

  var last = landing.page_path
  var pending = null

  function flush(view) {
    if (!view || view.page_path === last) return
    last = view.page_path
    sendPageView(view)
  }

  function finish(view) {
    if (pending !== view) return
    pending = null
    view.observer.disconnect()
    clearTimeout(view.timer)
    if (canonicalPagePath() === view.page_path) view.page_title = document.title
    flush(view)
  }

  function schedule() {
    var next = snapshot()
    if (pending) finish(pending)
    if (next.page_path === last) return
    var view = {
      page_path: next.page_path,
      page_location: next.page_location,
      page_title: next.page_title,
      observer: null,
      timer: 0,
    }
    pending = view
    view.observer = new MutationObserver(function () {
      if (document.title !== view.page_title) {
        view.page_title = document.title
        finish(view)
      }
    })
    var title = document.querySelector('title')
    if (title) view.observer.observe(title, { childList: true, characterData: true, subtree: true })
    // Pages whose title stays the same still record a view after this wait.
    // Lazy routes can keep the previous title until their chunk commits.
    view.timer = setTimeout(function () { finish(view) }, 2000)
  }

  function onReplace() {
    var path = canonicalPagePath()
    // Boot cleanup strips a trailing slash or legacy query. Keep lastRoute
    // in step with that address and do not count it as a new view.
    if (path === last) return
    schedule()
  }

  var push = history.pushState
  var replace = history.replaceState
  history.pushState = function () {
    var result = push.apply(this, arguments)
    schedule()
    return result
  }
  history.replaceState = function () {
    var result = replace.apply(this, arguments)
    onReplace()
    return result
  }
  window.addEventListener('popstate', schedule)

  function load() {
    var script = document.createElement('script')
    script.async = true
    script.src = 'https://www.googletagmanager.com/gtag/js?id=' + measurementId
    document.head.appendChild(script)
  }

  function whenIdle() {
    if ('requestIdleCallback' in window) requestIdleCallback(load, { timeout: 2000 })
    else setTimeout(load, 200)
  }

  if (document.readyState === 'complete') whenIdle()
  else window.addEventListener('load', whenIdle, { once: true })
})()
