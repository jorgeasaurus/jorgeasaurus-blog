import { existsSync, readFileSync, realpathSync, statSync } from 'node:fs'
import { extname, join, resolve, sep } from 'node:path'

function loadPathRedirects(rootDir) {
  const configPath = resolve(rootDir, 'vercel.json')
  if (!existsSync(configPath)) return []
  const config = JSON.parse(readFileSync(configPath, 'utf8'))
  const redirects = Array.isArray(config.redirects) ? config.redirects : []
  return redirects
    .filter((entry) => entry && typeof entry.source === 'string' && typeof entry.destination === 'string' && !entry.has?.length)
    .map((entry) => {
      const escaped = entry.source
        .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
        .replace(/:([A-Za-z0-9_]+)/g, '(?<$1>[^/]+?)')
      return {
        pattern: new RegExp(`^${escaped}$`),
        destination: entry.destination,
      }
    })
}

function matchRedirect(redirects, pathname) {
  for (const { pattern, destination } of redirects) {
    const match = pattern.exec(pathname)
    if (!match) continue
    return destination.replace(/:([A-Za-z0-9_]+)/g, (_, name) => match.groups?.[name] ?? '')
  }
  return null
}

function isExistingFile(filePath, canonicalOutDir) {
  if (!filePath.startsWith(canonicalOutDir + sep)) return false
  try {
    if (!statSync(filePath).isFile()) return false
    return realpathSync.native(filePath) === filePath
  } catch {
    return false
  }
}

/*
  `vite preview` answers /about with dist/index.html, the home page's HTML,
  and unknown paths with 200; Vercel answers built routes with their own
  `<path>/index.html`, applies `vercel.json` redirects, and answers unmatched
  paths with `dist/404.html` and status 404. Mirroring that here keeps local
  preview and tests aligned with production (SEO-1).
*/
function stubVisitsApi(req, res) {
  const rawUrl = req.url ?? '/'
  const pathname = rawUrl.split('?')[0]
  if (pathname !== '/api/visits') return false
  const method = req.method ?? 'GET'
  if (method === 'OPTIONS') {
    res.statusCode = 204
    res.setHeader('Allow', 'GET, POST, OPTIONS')
    res.setHeader('Cache-Control', 'no-store')
    res.end()
    return true
  }
  const body = JSON.stringify({ count: null, configured: false })
  res.statusCode = 200
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('Content-Length', Buffer.byteLength(body))
  res.end(method === 'HEAD' ? undefined : body)
  return true
}

export function previewBuiltPages() {
  return {
    name: 'preview-built-pages',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (stubVisitsApi(req, res)) return
        next()
      })
    },
    configurePreviewServer(server) {
      const outDir = resolve(server.config.root, server.config.build.outDir)
      const redirects = loadPathRedirects(server.config.root)
      server.middlewares.use((req, res, next) => {
        if (stubVisitsApi(req, res)) return
        const method = req.method ?? 'GET'
        if (method !== 'GET' && method !== 'HEAD') return next()

        const rawUrl = req.url ?? '/'
        const queryIndex = rawUrl.indexOf('?')
        const pathname = queryIndex === -1 ? rawUrl : rawUrl.slice(0, queryIndex)
        const search = queryIndex === -1 ? '' : rawUrl.slice(queryIndex)

        const redirected = matchRedirect(redirects, pathname)
        if (redirected) {
          res.statusCode = 301
          res.setHeader('Location', `${redirected}${search}`)
          res.end()
          return
        }

        if (pathname === '/') return next()
        const trimmed = pathname.endsWith('/') ? pathname.replace(/\/+$/, '') : pathname
        if (!trimmed || extname(trimmed)) return next()

        const canonicalOutDir = existsSync(outDir) ? realpathSync.native(outDir) : outDir
        let decoded
        try {
          decoded = decodeURIComponent(trimmed)
        } catch {
          decoded = null
        }

        if (decoded !== null) {
          const page = join(canonicalOutDir, decoded, 'index.html')
          if (isExistingFile(page, canonicalOutDir)) {
            if (!pathname.endsWith('/')) req.url = `${pathname}/index.html${search}`
            return next()
          }
          const directFile = join(canonicalOutDir, decoded)
          if (isExistingFile(directFile, canonicalOutDir)) return next()
        }

        const notFound = join(canonicalOutDir, '404.html')
        if (existsSync(notFound)) {
          const body = readFileSync(notFound)
          res.statusCode = 404
          res.setHeader('Content-Type', 'text/html; charset=utf-8')
          res.setHeader('Content-Length', body.length)
          res.end(method === 'HEAD' ? undefined : body)
          return
        }
        next()
      })
    },
  }
}
