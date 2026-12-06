import { createRoot, hydrateRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import './styles/fonts.css'
import './styles/index.css'
import './styles/App.css'
import App from './App.tsx'
import { legacyListingRedirect } from './lib/postSearch.mjs'
import { preloadRoute } from './routes.ts'

const container = document.getElementById('root')!
const app = (
  <BrowserRouter>
    <App />
  </BrowserRouter>
)

/*
  The first render waits for the chunk of the page being opened (none for the
  listing) and what it reads, so the first paint is that page rather than a
  placeholder. A built page holds its route's HTML and names the route in
  `data-prerendered` (scripts/generate-post-html.mjs). That HTML is hydrated
  when it was built for this URL and everything loaded; otherwise (the
  not-found page, an article whose content failed to load) the page renders
  afresh over it (SEO-1).
*/
function start() {
  void preloadRoute(window.location.pathname).then((ready) => {
    const path = window.location.pathname.replace(/\/+$/, '') || '/'
    if (ready && container.dataset.prerendered === path) hydrateRoot(container, app)
    else createRoot(container).render(app)
  })
}

// An address from before the topic hubs (SEO-3) is replaced before anything
// renders: by the hub it named, loaded the way Vercel's redirect loads it, or,
// when it named none, by the same page without the old parameters.
const { pathname, search, hash } = window.location
const legacy = legacyListingRedirect(pathname, search)
if (legacy && new URL(legacy, window.location.origin).pathname !== pathname) {
  window.location.replace(`${legacy}${hash}`)
} else {
  if (legacy) window.history.replaceState(window.history.state, '', `${legacy}${hash}`)
  start()
}
