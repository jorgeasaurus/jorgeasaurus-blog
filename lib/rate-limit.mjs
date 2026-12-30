import { createHash } from 'node:crypto'
import { resolveRedisConfig } from './visits.mjs'

const REDIS_TIMEOUT_MS = 5000
export const SUBSCRIBE_RATE_LIMIT_MAX = 5
export const SUBSCRIBE_RATE_LIMIT_WINDOW_SECONDS = 600

export function extractClientIp(request) {
  const forwarded =
    request.headers.get('x-vercel-forwarded-for') ||
    request.headers.get('x-forwarded-for') ||
    request.headers.get('x-real-ip') ||
    ''
  const first = forwarded.split(',')[0].trim()
  return first || 'unknown'
}

export function buildRateLimitKey(namespace, identifier) {
  const hash = createHash('sha256').update(String(identifier)).digest('hex').slice(0, 32)
  return `ratelimit:${namespace}:${hash}`
}

export async function checkRedisRateLimit(
  config,
  key,
  {
    limit = SUBSCRIBE_RATE_LIMIT_MAX,
    windowSeconds = SUBSCRIBE_RATE_LIMIT_WINDOW_SECONDS,
    fetchImpl = fetch,
  } = {},
) {
  const pipelineResponse = await fetchImpl(`${config.url}/pipeline`, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${config.token}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify([
      ['INCR', key],
      ['TTL', key],
    ]),
    signal: AbortSignal.timeout(REDIS_TIMEOUT_MS),
  })

  if (!pipelineResponse.ok) {
    throw new Error(`Upstash Redis responded with HTTP ${pipelineResponse.status}`)
  }

  const results = await pipelineResponse.json()
  if (!Array.isArray(results) || results.length < 2) {
    throw new Error('Upstash Redis pipeline returned an unexpected payload')
  }

  const [incrResult, ttlResult] = results
  if (incrResult?.error) {
    throw new Error(`Upstash Redis error: ${incrResult.error}`)
  }
  if (ttlResult?.error) {
    throw new Error(`Upstash Redis error: ${ttlResult.error}`)
  }

  const count = Number.parseInt(String(incrResult?.result ?? '0'), 10)
  const ttl = Number.parseInt(String(ttlResult?.result ?? '-1'), 10)

  if (!Number.isFinite(count) || count < 1) {
    throw new Error('Upstash Redis returned an invalid rate-limit counter')
  }

  let retryAfterSeconds = Number.isFinite(ttl) && ttl > 0 ? ttl : windowSeconds

  if (!Number.isFinite(ttl) || ttl < 0) {
    const expireResponse = await fetchImpl(
      `${config.url}/expire/${encodeURIComponent(key)}/${windowSeconds}`,
      {
        method: 'POST',
        headers: {
          authorization: `Bearer ${config.token}`,
        },
        signal: AbortSignal.timeout(REDIS_TIMEOUT_MS),
      },
    )

    if (!expireResponse.ok) {
      throw new Error(`Upstash Redis EXPIRE responded with HTTP ${expireResponse.status}`)
    }

    retryAfterSeconds = windowSeconds
  }

  return {
    allowed: count <= limit,
    count,
    limit,
    remaining: Math.max(0, limit - count),
    retryAfterSeconds,
  }
}

export async function checkSubscribeRateLimit(
  request,
  {
    env = process.env,
    limit = SUBSCRIBE_RATE_LIMIT_MAX,
    windowSeconds = SUBSCRIBE_RATE_LIMIT_WINDOW_SECONDS,
    fetchImpl = fetch,
  } = {},
) {
  const config = resolveRedisConfig(env)
  if (!config) {
    return { allowed: true, configured: false }
  }

  const ip = extractClientIp(request)
  const key = buildRateLimitKey('subscribe:ip', ip)
  const result = await checkRedisRateLimit(config, key, {
    limit,
    windowSeconds,
    fetchImpl,
  })

  return { ...result, configured: true }
}
