/**
 * The Colchuck Lake photograph every surface sits on. It is marked as Glisse's
 * backdrop, so the top bar bends the photograph itself, in every browser, while
 * the page rests at its top (see useRefractionAtRest in src/lib/glisse.ts).
 */
export default function WallpaperStage() {
  return <div className="wallpaper-stage" aria-hidden="true" data-glisse-backdrop="" />
}
