import { createRoot } from 'react-dom/client'
import './styles/fonts.css'
import './styles/index.css'
import './styles/App.css'
import App from './App.tsx'
import { legacyListingRedirect } from './lib/postSearch.mjs'
import { preloadRoute } from './routes.ts'

// The first render waits for the chunk of the page being opened (none for the
// listing), so the first paint is that page rather than a placeholder.
function start() {
  void preloadRoute(window.location.pathname).then(() => {
    createRoot(document.getElementById('root')!).render(<App />)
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
