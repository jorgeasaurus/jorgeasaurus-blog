import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const analyticsInitPath = fileURLToPath(new URL('../../src/analytics-init.js', import.meta.url))
const analyticsInitSource = () => readFileSync(analyticsInitPath)
const analyticsInitFile = () => {
  const hash = createHash('sha256').update(analyticsInitSource()).digest('hex').slice(0, 8)
  return `assets/analytics-init-${hash}.js`
}

// analytics-init.js is a classic deferred script: the GA4 queue is ready
// before load, and the build emits a hashed copy under /assets/, which
// vercel.json caches for a year; script-src 'self' still allows it.
export function analyticsInitAsset() {
  return {
    name: 'analytics-init-asset',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (req.url?.split('?')[0] === '/analytics-init.js') {
          res.setHeader('Content-Type', 'text/javascript; charset=utf-8')
          res.end(analyticsInitSource())
          return
        }
        next()
      })
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: analyticsInitFile(), source: analyticsInitSource() })
    },
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        if (ctx.server) return html
        return html.replace('src="/analytics-init.js"', `src="/${analyticsInitFile()}"`)
      },
    },
  }
}
