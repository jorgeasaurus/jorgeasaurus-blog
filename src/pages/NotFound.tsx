import usePageMetadata from '../hooks/usePageMetadata'
import { Link } from 'react-router-dom'
import PageShell from '../components/PageShell'

export default function NotFound() {

  usePageMetadata('not-found')

  return (
    <PageShell>
      <div className="content-panel glass-panel liquid-glass-surface">
        <h1>Page Not Found</h1>
        <p className="hero-copy">
          The page you're looking for doesn't exist.
        </p>
        <p>
          <Link to="/">Back to home</Link>
        </p>
      </div>
    </PageShell>
  )
}
