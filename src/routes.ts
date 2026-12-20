import { createElement, use, type ComponentType } from 'react'
import NotFound from './pages/NotFound.tsx'

/*
  The listing, topic index, article reader, About and Projects are each
  their own chunk, so a page's script does not carry the others (SPD-4).
  The social card page is half a kilobyte and stays in the main script.

  A route renders its page as soon as the chunk is in. Until then it suspends:
  the router navigates inside a transition, so the page being left stays on
  screen, and on a first load main.tsx waits for the chunk before it renders
  anything (the built HTML module-preloads it beside the main script). A chunk
  that cannot be fetched reloads the page once, then shows the not-found page.

  A route may also bring `prepare(pathname)`, which loads what the page's
  first render reads (an article's content) and resolves to whether it
  loaded. The built HTML of a page is hydrated only when its chunk and
  that data are in, so the first render on the client is the one the build
  wrote (SEO-1).
*/
interface RouteModule {
  default: ComponentType
  prepare?: (pathname: string) => Promise<boolean>
}

export interface LazyRoute {
  (): React.ReactElement
  preload: (pathname: string) => Promise<boolean>
}

const reloadKey = 'chunk-reload'

function reloadOnce(): boolean {
  try {
    const path = window.location.pathname
    if (sessionStorage.getItem(reloadKey) === path) return false
    sessionStorage.setItem(reloadKey, path)
  } catch {
    return false
  }
  window.location.reload()
  return true
}

function lazyRoute(load: () => Promise<RouteModule>): LazyRoute {
  let page: ComponentType | undefined
  let prepare: RouteModule['prepare']
  let pending: Promise<boolean> | undefined
  const loadChunk = () => (pending ??= load().then(
    (module) => {
      page = module.default
      prepare = module.prepare
      return true
    },
    () => {
      // A chunk that will not load is most often one a newer deploy replaced
      // while this tab stayed open. One full reload fetches the current HTML
      // and its chunks; a second failure for the same path is a real one.
      if (reloadOnce()) return new Promise<boolean>(() => {})
      page = NotFound
      return false
    },
  ))
  function Route() {
    if (!page) use(loadChunk())
    return createElement(page!)
  }
  const preload = async (pathname: string) => (await loadChunk()) && (prepare ? prepare(pathname) : true)
  return Object.assign(Route, { preload })
}

export const Home = lazyRoute(() => import('./pages/Home.tsx'))
export const Topics = lazyRoute(() => import('./pages/Topics.tsx'))
export const Post = lazyRoute(() =>
  Promise.all([import('./pages/Post.tsx'), import('./pages/postContent.ts')])
    .then(([page, content]) => ({ default: page.default, prepare: content.prepare })))
export const About = lazyRoute(() => import('./pages/About.tsx'))
export const Projects = lazyRoute(() => import('./pages/Projects.tsx'))

// Paths, as App.tsx routes them, to the chunk they need (none for the pages
// in the main script). Topic hubs reuse the listing.
const pages: Record<string, LazyRoute | undefined> = {
  '': Home,
  '/social-card': undefined,
  '/topics': Topics,
  '/about': About,
  '/projects': Projects,
}

/**
 * Loads the chunk the route at `pathname` renders, if it has one, and what
 * its first render reads. Resolves to whether all of it loaded.
 */
export function preloadRoute(pathname: string): Promise<boolean> {
  const path = pathname.toLowerCase().replace(/\/+$/, '')
  const page = path in pages
    ? pages[path]
    : path.startsWith('/topics/')
      ? Home
      : /^\/(?:post\/)?[^/]+$/.test(path) ? Post : undefined
  return page ? page.preload(pathname) : Promise.resolve(true)
}
