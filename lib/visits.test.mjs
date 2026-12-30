import assert from 'node:assert/strict'
import test from 'node:test'
import {
  getVisitCount,
  incrementVisitCount,
  isAllowedOrigin,
  isBotUserAgent,
  resolveRedisConfig,
} from './visits.mjs'
import { GET, OPTIONS, POST } from '../api/visits.js'

test('resolveRedisConfig accepts Upstash Redis or Vercel KV env vars', () => {
  assert.equal(resolveRedisConfig({}), null)

  assert.deepEqual(
    resolveRedisConfig({
      UPSTASH_REDIS_REST_URL: 'https://example.upstash.io/',
      UPSTASH_REDIS_REST_TOKEN: 'secret-token',
    }),
    {
      url: 'https://example.upstash.io',
      token: 'secret-token',
      key: 'visits:total',
    },
  )

  assert.deepEqual(
    resolveRedisConfig({
      KV_REST_API_URL: 'https://kv.example.com///',
      KV_REST_API_TOKEN: 'kv-token',
      VISITS_COUNTER_KEY: 'custom:visits',
    }),
    {
      url: 'https://kv.example.com',
      token: 'kv-token',
      key: 'custom:visits',
    },
  )
})

test('isBotUserAgent identifies common crawlers and leaves browsers alone', () => {
  assert.equal(isBotUserAgent('Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)'), true)
  assert.equal(isBotUserAgent('Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)'), true)
  assert.equal(isBotUserAgent('AdsBot-Google (+http://www.google.com/adsbot.html)'), true)
  assert.equal(isBotUserAgent('curl/8.7.1'), true)
  assert.equal(isBotUserAgent('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36'), false)
  assert.equal(isBotUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 WhatsApp/2.24.20'), false)
  assert.equal(isBotUserAgent('Mozilla/5.0 (Linux; Android 13; CUBOT KING KONG) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36'), false)
  assert.equal(isBotUserAgent(''), false)
})

test('isAllowedOrigin requires a valid same-host origin and rejects missing or foreign origins', () => {
  assert.equal(isAllowedOrigin(null, 'www.jorgeasaur.us'), false)
  assert.equal(isAllowedOrigin('', 'www.jorgeasaur.us'), false)
  assert.equal(isAllowedOrigin('https://www.jorgeasaur.us', 'www.jorgeasaur.us'), true)
  assert.equal(isAllowedOrigin('https://jorgeasaurus-blog-abc.vercel.app', 'jorgeasaurus-blog-abc.vercel.app'), true)
  assert.equal(isAllowedOrigin('http://localhost:4000', 'localhost:4000'), true)
  assert.equal(isAllowedOrigin('ftp://www.jorgeasaur.us', 'www.jorgeasaur.us'), false)
  assert.equal(isAllowedOrigin('https://other-project.vercel.app', 'www.jorgeasaur.us'), false)
  assert.equal(isAllowedOrigin('http://localhost:3000', 'www.jorgeasaur.us'), false)
  assert.equal(isAllowedOrigin('https://evil.example', 'www.jorgeasaur.us'), false)
  assert.equal(isAllowedOrigin('not-a-url', 'www.jorgeasaur.us'), false)
})

test('getVisitCount and incrementVisitCount call the expected Upstash REST commands with timeout signal', async () => {
  const calls = []
  const fakeFetch = async (url, init) => {
    calls.push({ url, init })
    return {
      ok: true,
      async json() {
        return { result: url.includes('/incr/') ? 42 : '41' }
      },
    }
  }
  const config = { url: 'https://example.upstash.io', token: 'tok', key: 'visits:total' }

  assert.equal(await getVisitCount(config, fakeFetch), 41)
  assert.equal(await incrementVisitCount(config, fakeFetch), 42)
  assert.equal(calls[0].url, 'https://example.upstash.io/get/visits%3Atotal')
  assert.equal(calls[1].url, 'https://example.upstash.io/incr/visits%3Atotal')
  assert.equal(calls[0].init.headers.authorization, 'Bearer tok')
  assert.ok(calls[0].init.signal instanceof AbortSignal)
  assert.ok(calls[1].init.signal instanceof AbortSignal)
})

test('api/visits returns unconfigured response cleanly when Redis env vars are absent', async () => {
  const saved = {
    UPSTASH_REDIS_REST_URL: process.env.UPSTASH_REDIS_REST_URL,
    UPSTASH_REDIS_REST_TOKEN: process.env.UPSTASH_REDIS_REST_TOKEN,
    KV_REST_API_URL: process.env.KV_REST_API_URL,
    KV_REST_API_TOKEN: process.env.KV_REST_API_TOKEN,
  }
  delete process.env.UPSTASH_REDIS_REST_URL
  delete process.env.UPSTASH_REDIS_REST_TOKEN
  delete process.env.KV_REST_API_URL
  delete process.env.KV_REST_API_TOKEN

  try {
    const opt = await OPTIONS()
    assert.equal(opt.status, 204)

    const getRes = await GET()
    assert.equal(getRes.status, 200)
    assert.deepEqual(await getRes.json(), { count: null, configured: false })

    const postRes = await POST(new Request('https://www.jorgeasaur.us/api/visits', {
      method: 'POST',
      headers: { origin: 'https://www.jorgeasaur.us', host: 'www.jorgeasaur.us' },
    }))
    assert.equal(postRes.status, 200)
    assert.deepEqual(await postRes.json(), { count: null, configured: false })

    const missingOrigin = await POST(new Request('https://www.jorgeasaur.us/api/visits', {
      method: 'POST',
      headers: { host: 'www.jorgeasaur.us' },
    }))
    assert.equal(missingOrigin.status, 403)

    const badOrigin = await POST(new Request('https://www.jorgeasaur.us/api/visits', {
      method: 'POST',
      headers: { origin: 'https://evil.example', host: 'www.jorgeasaur.us' },
    }))
    assert.equal(badOrigin.status, 403)
  } finally {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k]
      else process.env[k] = v
    }
  }
})

test('api/visits skips increments in Vercel preview deployments', async () => {
  const saved = {
    UPSTASH_REDIS_REST_URL: process.env.UPSTASH_REDIS_REST_URL,
    UPSTASH_REDIS_REST_TOKEN: process.env.UPSTASH_REDIS_REST_TOKEN,
    VERCEL_ENV: process.env.VERCEL_ENV,
  }
  const originalFetch = globalThis.fetch
  const calls = []

  process.env.UPSTASH_REDIS_REST_URL = 'https://example.upstash.io'
  process.env.UPSTASH_REDIS_REST_TOKEN = 'tok'
  process.env.VERCEL_ENV = 'preview'

  globalThis.fetch = async (url, init) => {
    calls.push({ url, init })
    return {
      ok: true,
      async json() {
        return { result: 99 }
      },
    }
  }

  try {
    const res = await POST(new Request('https://preview-blog.vercel.app/api/visits', {
      method: 'POST',
      headers: {
        origin: 'https://preview-blog.vercel.app',
        host: 'preview-blog.vercel.app',
        'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/131.0.0.0 Safari/537.36',
      },
    }))
    assert.equal(res.status, 200)
    assert.deepEqual(await res.json(), { count: 99 })
    assert.equal(calls.length, 1)
    assert.equal(calls[0].url, 'https://example.upstash.io/get/visits%3Atotal')
  } finally {
    globalThis.fetch = originalFetch
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k]
      else process.env[k] = v
    }
  }
})
