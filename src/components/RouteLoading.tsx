import PageShell from './PageShell'

/* The sheet shown while a page's script or an article's content is on its way. */
export default function RouteLoading() {
  return (
    <PageShell>
      <div key="loading" className="content-panel reading-sheet glass-panel">
        <div className="loading-inline">
          <div className="spinner" />
          Loading&hellip;
        </div>
      </div>
    </PageShell>
  )
}
