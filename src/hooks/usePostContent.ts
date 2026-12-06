import { useEffect, useState } from 'react'

type Loader<T> = () => Promise<{ default: T }>

type LoadState<T> = { slug: string | undefined } & (
  | { status: 'loading' }
  | { status: 'loaded'; content: T }
  | { status: 'failed' }
)

// Content that has loaded, by its loader. A page whose content is here
// renders it on its first render, which is what a built page is hydrated
// with (SEO-1). A failed load is not kept, so the next visit tries again.
const loaded = new WeakMap<Loader<unknown>, unknown>()

/** Loads content before the page that shows it renders; resolves to whether it loaded. */
export function preloadContent<T>(load: Loader<T>): Promise<boolean> {
  if (loaded.has(load)) return Promise.resolve(true)
  return load().then(
    (module) => {
      loaded.set(load, module.default)
      return true
    },
    () => false,
  )
}

export default function usePostContent<T>(slug: string | undefined, load: Loader<T> | undefined) {
  const [state, setState] = useState<LoadState<T>>({ slug, status: 'loading' })

  useEffect(() => {
    if (!load || loaded.has(load)) return
    let canceled = false

    async function loadContent() {
      try {
        const module = await load!()
        loaded.set(load!, module.default)
        if (!canceled) setState({ slug, status: 'loaded', content: module.default })
      } catch {
        if (!canceled) setState({ slug, status: 'failed' })
      }
    }

    void loadContent()
    return () => { canceled = true }
  }, [slug, load])

  // Never expose the previous article's content or failure state on navigation.
  if (!load) return { slug, status: 'failed' as const }
  if (loaded.has(load)) return { slug, status: 'loaded' as const, content: loaded.get(load) as T }
  return state.slug === slug ? state : { slug, status: 'loading' as const }
}
