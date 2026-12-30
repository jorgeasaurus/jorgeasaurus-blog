import {
  getVisitCount,
  incrementVisitCount,
  isAllowedOrigin,
  isBotUserAgent,
  resolveRedisConfig,
} from '../lib/visits.mjs'

function json(body, init = {}) {
  return Response.json(body, {
    ...init,
    headers: {
      'cache-control': 'no-store',
      ...init.headers,
    },
  })
}

export async function OPTIONS() {
  return new Response(null, {
    status: 204,
    headers: {
      allow: 'GET, POST, OPTIONS',
      'cache-control': 'no-store',
    },
  })
}

export async function GET() {
  const config = resolveRedisConfig()
  if (!config) {
    return json({ count: null, configured: false })
  }

  try {
    const count = await getVisitCount(config)
    return json({ count })
  } catch (error) {
    console.error('visits_get_error', { message: error.message })
    return json({ count: null }, { status: 502 })
  }
}

export async function POST(request) {
  const origin = request.headers.get('origin')
  const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host')
  if (!isAllowedOrigin(origin, host)) {
    return json({ count: null, message: 'Forbidden origin.' }, { status: 403 })
  }

  const config = resolveRedisConfig()
  if (!config) {
    return json({ count: null, configured: false })
  }

  const userAgent = request.headers.get('user-agent') ?? ''
  const isPreview = process.env.VERCEL_ENV === 'preview'

  try {
    const count = isPreview || isBotUserAgent(userAgent)
      ? await getVisitCount(config)
      : await incrementVisitCount(config)
    return json({ count })
  } catch (error) {
    console.error('visits_post_error', { message: error.message })
    return json({ count: null }, { status: 502 })
  }
}
