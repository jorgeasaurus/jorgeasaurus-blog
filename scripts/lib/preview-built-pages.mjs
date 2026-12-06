import { existsSync } from 'node:fs'
import { extname, join, resolve, sep } from 'node:path'

/*
  `vite preview` answers /about with dist/index.html, the home page's HTML;
  Vercel answers it with dist/about/index.html. Now that every built page
  holds its own HTML (SEO-1), the preview serves a page's own file the way
  Vercel does, so what the tests load is what the site serves.
*/
export function previewBuiltPages() {
  return {
    name: 'preview-built-pages',
    configurePreviewServer(server) {
      const outDir = resolve(server.config.root, server.config.build.outDir)
      server.middlewares.use((req, _res, next) => {
        const url = new URL(req.url ?? '/', 'http://preview.local')
        if (url.pathname.endsWith('/') || extname(url.pathname)) return next()
        let page
        try {
          page = join(outDir, decodeURIComponent(url.pathname), 'index.html')
        } catch {
          return next()
        }
        if (page.startsWith(outDir + sep) && existsSync(page)) req.url = `${url.pathname}/index.html${url.search}`
        next()
      })
    },
  }
}
