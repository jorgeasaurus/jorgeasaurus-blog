import { useEffect, useSyncExternalStore } from 'react'

const sessionKey = 'site-visit-counted'
const numberFormat = new Intl.NumberFormat('en-US')

let cachedCount: number | null = null
let inFlight: Promise<void> | null = null
const listeners = new Set<() => void>()

function emit() {
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

const getSnapshot = () => cachedCount
const getServerSnapshot = () => null

function wasCountedThisSession(): boolean {
  try {
    return sessionStorage.getItem(sessionKey) === '1'
  } catch {
    return false
  }
}

function markCountedThisSession() {
  try {
    sessionStorage.setItem(sessionKey, '1')
  } catch {
    // Storage may be blocked; in-memory cache still avoids duplicate posts.
  }
}

async function fetchVisitCount() {
  const counted = wasCountedThisSession()
  const method = counted ? 'GET' : 'POST'
  try {
    const response = await fetch('/api/visits', {
      method,
      headers: { accept: 'application/json' },
    })
    if (!response.ok) return
    const data = await response.json().catch(() => null)
    if (typeof data?.count === 'number' && Number.isFinite(data.count) && data.count >= 0) {
      cachedCount = Math.floor(data.count)
      if (!counted) markCountedThisSession()
      emit()
    }
  } catch {
    // Offline or unavailable: keep the counter quiet rather than showing a fallback number.
  }
}

function ensureVisitCount() {
  if (cachedCount !== null || inFlight) return
  inFlight = fetchVisitCount().finally(() => {
    inFlight = null
  })
}

/*
  Site-wide visit readout tucked into the footer pill. Built HTML omits it so
  hydration matches on first paint; once the page is up, the first visit in a
  browser session increments `/api/visits`, and subsequent navigations reuse
  the cached value. When the backing store is not configured yet, nothing is
  rendered.
*/
export default function VisitCounter() {
  const count = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)

  useEffect(() => {
    ensureVisitCount()
  }, [])

  if (count === null) return null

  const formatted = numberFormat.format(count)
  const unit = count === 1 ? 'visit' : 'visits'

  return (
    <p className="site-footer__visits" aria-label={`${formatted} site ${unit}`}>
      <span className="site-footer__visits-count">{formatted}</span> {unit}
    </p>
  )
}
