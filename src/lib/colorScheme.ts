/*
  Persisted manual light/dark override over prefers-color-scheme.
  - No saved value: CSS follows OS prefers-color-scheme natively.
  - Saved 'light' or 'dark': written to localStorage under 'site-color-scheme'
    and reflected on <html data-color-scheme="...">.
  - Storage failures (blocked cookies/storage) fall back to in-memory state.
*/
export type ColorScheme = 'light' | 'dark'

const storageKey = 'site-color-scheme'
const lightQuery = '(prefers-color-scheme: light)'
const listeners = new Set<() => void>()

let memoryOverride: ColorScheme | undefined
let initialized = false

function readStored(): ColorScheme | undefined {
  try {
    const value = window.localStorage.getItem(storageKey)
    return value === 'light' || value === 'dark' ? value : undefined
  } catch {
    return undefined
  }
}

function readDom(): ColorScheme | undefined {
  if (typeof document === 'undefined') return undefined
  const value = document.documentElement.dataset.colorScheme
  return value === 'light' || value === 'dark' ? value : undefined
}

function ensureInitialized() {
  if (initialized || typeof window === 'undefined') return
  initialized = true
  memoryOverride = readStored() ?? readDom()
  applyToDocument(memoryOverride)
}

function applyToDocument(scheme: ColorScheme | undefined) {
  if (typeof document === 'undefined') return
  if (scheme) document.documentElement.dataset.colorScheme = scheme
  else delete document.documentElement.dataset.colorScheme
}

function notify() {
  for (const listener of listeners) listener()
}

export function subscribeColorScheme(listener: () => void) {
  listeners.add(listener)
  const media = typeof window !== 'undefined' ? window.matchMedia(lightQuery) : null
  media?.addEventListener('change', listener)
  const onStorage = (event: StorageEvent) => {
    if (event.key !== storageKey) return
    memoryOverride = event.newValue === 'light' || event.newValue === 'dark' ? event.newValue : undefined
    applyToDocument(memoryOverride)
    listener()
  }
  window.addEventListener('storage', onStorage)
  return () => {
    listeners.delete(listener)
    media?.removeEventListener('change', listener)
    window.removeEventListener('storage', onStorage)
  }
}

export function getEffectiveColorScheme(): ColorScheme {
  ensureInitialized()
  if (memoryOverride) return memoryOverride
  if (typeof window !== 'undefined' && window.matchMedia(lightQuery).matches) return 'light'
  return 'dark'
}

export function getServerColorScheme(): ColorScheme {
  return 'dark'
}

export function toggleColorScheme() {
  const next: ColorScheme = getEffectiveColorScheme() === 'dark' ? 'light' : 'dark'
  memoryOverride = next
  initialized = true
  applyToDocument(next)
  try {
    window.localStorage.setItem(storageKey, next)
  } catch {
    // Keep the choice for this session when storage is blocked.
  }
  notify()
}
