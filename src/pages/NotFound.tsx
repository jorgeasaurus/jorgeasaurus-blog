import usePageMetadata from '../hooks/usePageMetadata'
import { Link } from 'react-router-dom'
import Topbar from '../components/Topbar'
import WallpaperStage from '../components/WallpaperStage'
import BackdropCredit from '../components/BackdropCredit'

export default function NotFound() {

  usePageMetadata('not-found')

  return (
    <main className="blog-shell">
      <WallpaperStage />
      <Topbar />
      <div className="content-panel glass-panel liquid-glass-surface">
        <h1>Page Not Found</h1>
        <p className="hero-copy">
          The page you're looking for doesn't exist.
        </p>
        <p>
          <Link to="/">Back to home</Link>
        </p>
      </div>
      <BackdropCredit />
    </main>
  )
}
