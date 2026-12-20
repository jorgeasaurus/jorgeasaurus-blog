import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const themeInitPath = fileURLToPath(new URL('../../src/theme-init.js', import.meta.url))
const themeInitSource = () => readFileSync(themeInitPath)
const themeInitFile = () => {
  const hash = createHash('sha256').update(themeInitSource()).digest('hex').slice(0, 8)
  return `assets/theme-init-${hash}.js`
}

// theme-init.js must run before first paint, so it stays a classic blocking
// script. The build emits a hashed copy under /assets/, which vercel.json
// caches for a year; script-src 'self' still allows it.
export function themeInitAsset() {
  return {
    name: 'theme-init-asset',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (req.url?.split('?')[0] === '/theme-init.js') {
          res.setHeader('Content-Type', 'text/javascript; charset=utf-8')
          res.end(themeInitSource())
          return
        }
        next()
      })
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: themeInitFile(), source: themeInitSource() })
    },
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        if (ctx.server) return html
        return html.replace('src="/theme-init.js"', `src="/${themeInitFile()}"`)
      },
    },
  }
}
