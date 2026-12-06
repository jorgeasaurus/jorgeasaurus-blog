import { createRoot } from 'react-dom/client'
import './styles/fonts.css'
import './styles/index.css'
import './styles/App.css'
import App from './App.tsx'
import { preloadRoute } from './routes.ts'

// The first render waits for the chunk of the page being opened (none for the
// listing), so the first paint is that page rather than a placeholder.
void preloadRoute(window.location.pathname).then(() => {
  createRoot(document.getElementById('root')!).render(<App />)
})
