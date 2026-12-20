/*
  Google Analytics 4 loads once the page has loaded and the browser is idle,
  so it stays out of the first paint. js and config are queued at boot, in
  that order, so gtag.js can replay them after it arrives. The React app
  sends each page_view after the route title is written.
*/
(function () {
  var measurementId = 'G-C1DN56HMMV'
  window.dataLayer = window.dataLayer || []
  function gtag() {
    window.dataLayer.push(arguments)
  }
  window.gtag = gtag
  gtag('js', new Date())
  gtag('config', measurementId, { send_page_view: false })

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
