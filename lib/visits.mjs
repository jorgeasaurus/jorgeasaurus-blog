const DEFAULT_KEY = 'visits:total'

// Common crawlers and link-preview fetchers: return the current count without
// incrementing so automated traffic does not inflate the counter. WhatsApp is
// intentionally omitted because its in-app browser also sends `WhatsApp/…` in
// real user sessions while link-preview fetchers do not run JavaScript.
const botPattern =
  /\b(?:googlebot|bingbot|adsbot|applebot|duckduckbot|yandexbot|baiduspider|bytespider|twitterbot|linkedinbot|discordbot|slackbot|telegrambot|mj12bot|dotbot|petalbot|gptbot|claudebot|oai-searchbot|perplexitybot|semrushbot|ahrefsbot|crawler|spider|slurp|mediapartners|facebookexternalhit|bingpreview|yandex|semrush|ahrefs|anthropic-ai|headlesschrome|lighthouse|curl|wget|python-requests|go-http-client)\b/i

export function resolveRedisConfig(env = process.env) {
  const url = (env.UPSTASH_REDIS_REST_URL || env.KV_REST_API_URL || '').trim().replace(/\/+$/u, '')
  const token = (env.UPSTASH_REDIS_REST_TOKEN || env.KV_REST_API_TOKEN || '').trim()
  const key = (env.VISITS_COUNTER_KEY || DEFAULT_KEY).trim() || DEFAULT_KEY
  if (!url || !token) return null
  return { url, token, key }
}

export function isBotUserAgent(userAgent) {
  if (!userAgent || typeof userAgent !== 'string') return false
  return botPattern.test(userAgent)
}

const REDIS_TIMEOUT_MS = 5000

export function isAllowedOrigin(origin, requestHost) {
  if (!origin || typeof origin !== 'string') return false
  let parsed
  try {
    parsed = new URL(origin)
  } catch {
    return false
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return false
  }
  const host = parsed.host.toLowerCase()
  const reqHost = typeof requestHost === 'string'
    ? requestHost.split(',')[0].trim().toLowerCase()
    : ''
  if (reqHost) return host === reqHost
  return host === 'www.jorgeasaur.us' || host === 'jorgeasaur.us'
}

async function runRedisCommand(config, command, fetchImpl = fetch) {
  const response = await fetchImpl(`${config.url}/${command}/${encodeURIComponent(config.key)}`, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${config.token}`,
    },
    signal: AbortSignal.timeout(REDIS_TIMEOUT_MS),
  })

  if (!response.ok) {
    throw new Error(`Upstash Redis responded with HTTP ${response.status}`)
  }

  const data = await response.json()
  if (data?.error) {
    throw new Error(`Upstash Redis error: ${data.error}`)
  }

  const parsed = Number.parseInt(String(data?.result ?? '0'), 10)
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0
}

export function getVisitCount(config, fetchImpl = fetch) {
  return runRedisCommand(config, 'get', fetchImpl)
}

export function incrementVisitCount(config, fetchImpl = fetch) {
  return runRedisCommand(config, 'incr', fetchImpl)
}
