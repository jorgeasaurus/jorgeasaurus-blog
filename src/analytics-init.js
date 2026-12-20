/*
  Google Analytics 4 loads once the page has loaded and the browser is idle,
  so it stays out of the first paint. The queue below exists as soon as this
  script runs, so nothing pushed before the tag arrives is lost. The landing
  page_view is queued at boot with the address captured then. Later
  client-side navigations send a page_view after the route title is written.
  Hash-only changes, such as article outline links, are not page views.
*/
(function () {
  var measurementId = 'G-C1DN56HMMV'
  window.dataLayer = window.dataLayer || []
  function gtag() {
    window.dataLayer.push(arguments)
  }
  window.gtag = gtag
  gtag('js', new Date())

  function pagePath() {
    return location.pathname + location.search
  }

  function pageLocation() {
    return location.origin + pagePath()
  }

  function sendPageView(title, path, href) {
    gtag('event', 'page_view', {
      page_title: title,
      page_location: href,
      page_path: path,
    })
  }

  var landingTitle = document.title
  var landingPath = pagePath()
  var landingLocation = pageLocation()
  sendPageView(landingTitle, landingPath, landingLocation)

  function trackClientRoutes() {
    var last = landingPath
    var pending = 0
    var flushPending = null
    function send() {
      var path = pagePath()
      if (path === last) return
      last = path
      sendPageView(document.title, path, pageLocation())
    }
    function schedule() {
      if (flushPending) flushPending()
      var token = ++pending
      var previous = document.title
      var done = false
      var observer
      function finish() {
        if (done || token !== pending) return
        done = true
        flushPending = null
        observer.disconnect()
        send()
      }
      flushPending = finish
      observer = new MutationObserver(function () {
        if (document.title !== previous) finish()
      })
      var title = document.querySelector('title')
      if (title) observer.observe(title, { childList: true, characterData: true, subtree: true })
      // Pages whose title stays the same still record a view after this wait.
      // Lazy routes can keep the previous title until their chunk commits.
      setTimeout(finish, 2000)
    }
    if (pagePath() !== last) schedule()
    var push = history.pushState
    var replace = history.replaceState
    history.pushState = function () {
      var result = push.apply(this, arguments)
      schedule()
      return result
    }
    history.replaceState = function () {
      var result = replace.apply(this, arguments)
      schedule()
      return result
    }
    window.addEventListener('popstate', schedule)
  }

  function load() {
    gtag('config', measurementId, {
      send_page_view: false,
      page_title: landingTitle,
      page_location: landingLocation,
      page_path: landingPath,
    })
    trackClientRoutes()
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
