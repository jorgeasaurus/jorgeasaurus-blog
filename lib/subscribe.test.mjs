import assert from 'node:assert/strict'
import test from 'node:test'
import {
  buildRateLimitKey,
  checkRedisRateLimit,
  checkSubscribeRateLimit,
  extractClientIp,
} from './rate-limit.mjs'
import { GET, OPTIONS, POST } from '../api/subscribe.js'

test('extractClientIp prefers Vercel forwarded header and falls back cleanly', () => {
  const reqVercel = new Request('https://www.jorgeasaur.us/api/subscribe', {
    headers: {
      'x-vercel-forwarded-for': '203.0.113.10, 10.0.0.1',
      'x-forwarded-for': '198.51.100.2',
    },
  })
  assert.equal(extractClientIp(reqVercel), '203.0.113.10')

  const reqForwarded = new Request('https://www.jorgeasaur.us/api/subscribe', {
    headers: { 'x-forwarded-for': '198.51.100.2, 198.51.100.3' },
  })
  assert.equal(extractClientIp(reqForwarded), '198.51.100.2')

  const reqUnknown = new Request('https://www.jorgeasaur.us/api/subscribe')
  assert.equal(extractClientIp(reqUnknown), 'unknown')
})

test('buildRateLimitKey hashes the identifier deterministically without raw IP', () => {
  const key = buildRateLimitKey('subscribe:ip', '203.0.113.10')
  assert.match(key, /^ratelimit:subscribe:ip:[a-f0-9]{32}$/u)
  assert.equal(key.includes('203.0.113.10'), false)
  assert.equal(key, buildRateLimitKey('subscribe:ip', '203.0.113.10'))
})

test('checkRedisRateLimit enforces fixed window with expiry and AbortSignal', async () => {
  const calls = []
  let counter = 0
  let ttl = -1

  const fakeFetch = async (url, init) => {
    calls.push({ url, init })
    if (url.endsWith('/pipeline')) {
      counter += 1
      return {
        ok: true,
        async json() {
          return [{ result: counter }, { result: ttl }]
        },
      }
    }
    if (url.includes('/expire/')) {
      ttl = 600
      return {
        ok: true,
        async json() {
          return { result: 1 }
        },
      }
    }
    throw new Error(`Unexpected URL: ${url}`)
  }

  const config = { url: 'https://example.upstash.io', token: 'tok', key: 'visits:total' }

  const first = await checkRedisRateLimit(config, 'ratelimit:subscribe:ip:abc', {
    limit: 2,
    windowSeconds: 600,
    fetchImpl: fakeFetch,
  })
  assert.equal(first.allowed, true)
  assert.equal(first.count, 1)
  assert.equal(first.remaining, 1)
  assert.equal(first.retryAfterSeconds, 600)
  assert.equal(calls.length, 2)
  assert.ok(calls[0].init.signal instanceof AbortSignal)
  assert.ok(calls[1].init.signal instanceof AbortSignal)

  const second = await checkRedisRateLimit(config, 'ratelimit:subscribe:ip:abc', {
    limit: 2,
    windowSeconds: 600,
    fetchImpl: fakeFetch,
  })
  assert.equal(second.allowed, true)
  assert.equal(second.count, 2)
  assert.equal(calls.length, 3)

  const third = await checkRedisRateLimit(config, 'ratelimit:subscribe:ip:abc', {
    limit: 2,
    windowSeconds: 600,
    fetchImpl: fakeFetch,
  })
  assert.equal(third.allowed, false)
  assert.equal(third.count, 3)
  assert.equal(third.remaining, 0)
  assert.equal(third.retryAfterSeconds, 600)
})

test('checkSubscribeRateLimit falls back gracefully when Redis env vars are unset', async () => {
  const req = new Request('https://www.jorgeasaur.us/api/subscribe', { method: 'POST' })
  const res = await checkSubscribeRateLimit(req, { env: {} })
  assert.deepEqual(res, { allowed: true, configured: false })
})

test('api/subscribe enforces origin, preserves honeypot/validation, and applies rate limits', async () => {
  const saved = {
    UPSTASH_REDIS_REST_URL: process.env.UPSTASH_REDIS_REST_URL,
    UPSTASH_REDIS_REST_TOKEN: process.env.UPSTASH_REDIS_REST_TOKEN,
    KV_REST_API_URL: process.env.KV_REST_API_URL,
    KV_REST_API_TOKEN: process.env.KV_REST_API_TOKEN,
    RESEND_API_KEY: process.env.RESEND_API_KEY,
    NEWSLETTER_SEGMENT_ID: process.env.NEWSLETTER_SEGMENT_ID,
  }
  const originalFetch = globalThis.fetch
  const originalError = console.error

  delete process.env.UPSTASH_REDIS_REST_URL
  delete process.env.UPSTASH_REDIS_REST_TOKEN
  delete process.env.KV_REST_API_URL
  delete process.env.KV_REST_API_TOKEN
  delete process.env.RESEND_API_KEY
  delete process.env.NEWSLETTER_SEGMENT_ID
  console.error = () => {}

  try {
    assert.equal((await OPTIONS()).status, 204)
    assert.equal(GET().status, 405)

    // Missing Origin -> 403
    const missingOrigin = await POST(new Request('https://www.jorgeasaur.us/api/subscribe', {
      method: 'POST',
      headers: {
        host: 'www.jorgeasaur.us',
        'content-type': 'application/json',
      },
      body: JSON.stringify({ email: 'reader@example.com' }),
    }))
    assert.equal(missingOrigin.status, 403)

    // Foreign Origin -> 403
    const foreignOrigin = await POST(new Request('https://www.jorgeasaur.us/api/subscribe', {
      method: 'POST',
      headers: {
        origin: 'https://evil.example',
        host: 'www.jorgeasaur.us',
        'content-type': 'application/json',
      },
      body: JSON.stringify({ email: 'reader@example.com' }),
    }))
    assert.equal(foreignOrigin.status, 403)

    // Cross-site Sec-Fetch-Site -> 403
    const crossSite = await POST(new Request('https://www.jorgeasaur.us/api/subscribe', {
      method: 'POST',
      headers: {
        origin: 'https://www.jorgeasaur.us',
        host: 'www.jorgeasaur.us',
        'sec-fetch-site': 'cross-site',
        'content-type': 'application/json',
      },
      body: JSON.stringify({ email: 'reader@example.com' }),
    }))
    assert.equal(crossSite.status, 403)

    // Honeypot preserved -> 200
    const honeypot = await POST(new Request('https://www.jorgeasaur.us/api/subscribe', {
      method: 'POST',
      headers: {
        origin: 'https://www.jorgeasaur.us',
        host: 'www.jorgeasaur.us',
        'content-type': 'application/json',
      },
      body: JSON.stringify({ email: 'bot@example.com', website: 'https://spam.example' }),
    }))
    assert.equal(honeypot.status, 200)
    assert.deepEqual(await honeypot.json(), { message: "You're on the list." })

    // Invalid email preserved -> 400
    const badEmail = await POST(new Request('https://www.jorgeasaur.us/api/subscribe', {
      method: 'POST',
      headers: {
        origin: 'https://www.jorgeasaur.us',
        host: 'www.jorgeasaur.us',
        'content-type': 'application/json',
      },
      body: JSON.stringify({ email: 'not-an-email' }),
    }))
    assert.equal(badEmail.status, 400)

    // Graceful fallback when Redis unset -> reaches Resend env check (500)
    const unconfigured = await POST(new Request('https://www.jorgeasaur.us/api/subscribe', {
      method: 'POST',
      headers: {
        origin: 'https://www.jorgeasaur.us',
        host: 'www.jorgeasaur.us',
        'content-type': 'application/json',
      },
      body: JSON.stringify({ email: 'reader@example.com' }),
    }))
    assert.equal(unconfigured.status, 500)

    // Rate limited when Upstash Redis count exceeds limit -> 429 with Retry-After
    process.env.UPSTASH_REDIS_REST_URL = 'https://example.upstash.io'
    process.env.UPSTASH_REDIS_REST_TOKEN = 'tok'
    globalThis.fetch = async (url) => {
      assert.equal(url, 'https://example.upstash.io/pipeline')
      return {
        ok: true,
        async json() {
          return [{ result: 6 }, { result: 420 }]
        },
      }
    }

    const throttled = await POST(new Request('https://www.jorgeasaur.us/api/subscribe', {
      method: 'POST',
      headers: {
        origin: 'https://www.jorgeasaur.us',
        host: 'www.jorgeasaur.us',
        'x-vercel-forwarded-for': '203.0.113.42',
        'content-type': 'application/json',
      },
      body: JSON.stringify({ email: 'reader@example.com' }),
    }))
    assert.equal(throttled.status, 429)
    assert.equal(throttled.headers.get('retry-after'), '420')
  } finally {
    globalThis.fetch = originalFetch
    console.error = originalError
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k]
      else process.env[k] = v
    }
  }
})
