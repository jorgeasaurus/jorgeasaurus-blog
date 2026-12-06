import { renderToString } from 'react-dom/server'
import { StaticRouter } from 'react-router-dom'
import App from './App.tsx'
import { preloadRoute } from './routes.ts'

/*
  The HTML of the page at `path`, rendered once its chunk and what it reads
  are loaded, the same way main.tsx loads them before hydrating it.
  scripts/generate-post-html.mjs writes it into each built page (SEO-1).
*/
export async function render(path: string): Promise<string> {
  if (!(await preloadRoute(path))) throw new Error(`The page at ${path} did not load`)
  return renderToString(
    <StaticRouter location={path}>
      <App />
    </StaticRouter>,
  )
}
