/*
  Google Analytics 4 loads once the page has loaded and the browser is idle,
  so it stays out of the first paint. The queue below exists as soon as this
  script runs, so nothing pushed before the tag arrives is lost. Client-side
  navigations send a page_view after the route title is written.
*/
(function () {
  var measurementId = 'G-C1DN56HMMV'
  window.dataLayer = window.dataLayer || []
  function gtag() {
    window.dataLayer.push(arguments)
  }
  window.gtag = gtag
  gtag('js', new Date())

  function sendPageView() {
    gtag('event', 'page_view', {
      page_title: document.title,
      page_location: location.href,
      page_path: location.pathname + location.search,
    })
  }

  function trackClientRoutes() {
    var last = location.href
    function send() {
      if (location.href === last) return
      last = location.href
      sendPageView()
    }
    function schedule() {
      var previous = document.title
      var done = false
      function finish() {
        if (done) return
        done = true
        observer.disconnect()
        send()
      }
      var observer = new MutationObserver(function () {
        if (document.title !== previous) finish()
      })
      var title = document.querySelector('title')
      if (title) observer.observe(title, { childList: true, characterData: true, subtree: true })
      setTimeout(finish, 100)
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
      schedule()
      return result
    }
    window.addEventListener('popstate', schedule)
  }

  function load() {
    gtag('config', measurementId)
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
