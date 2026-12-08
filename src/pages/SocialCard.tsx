import usePageMetadata from '../hooks/usePageMetadata'

export default function SocialCard() {
  usePageMetadata('social-card')

  return (
    <main className="social-card-page" aria-label="Jorgeasaurus social preview">
      <div className="wallpaper-stage" aria-hidden="true" />
      <section className="social-card-panel" aria-label="Jorgeasaurus">
        <div className="social-card-brand">
          <span aria-hidden="true">&gt;</span>
          <h1>Jorgeasaurus</h1>
        </div>
        <p>Learn. Build. Automate.</p>
      </section>
    </main>
  )
}
