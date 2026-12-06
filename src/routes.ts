import { createElement, use, type ComponentType } from 'react'
import NotFound from './pages/NotFound.tsx'

/*
  The article reader, About and Projects are each their own chunk, so the
  listing's script does not carry them (SPD-4). The social card page is half
  a kilobyte and stays in the main script.

  A route renders its page as soon as the chunk is in. Until then it suspends:
  the router navigates inside a transition, so the page being left stays on
  screen, and on a first load main.tsx waits for the chunk before it renders
  anything (the built HTML module-preloads it beside the main script). A chunk
  that cannot be fetched shows the not-found page, as a post whose content
  fails to load already does.
*/
export interface LazyRoute {
  (): React.ReactElement
  preload: () => Promise<void>
}

function lazyRoute(load: () => Promise<{ default: ComponentType }>): LazyRoute {
  let page: ComponentType | undefined
  let pending: Promise<void> | undefined
  const preload = () => (pending ??= load().then(
    (module) => { page = module.default },
    () => { page = NotFound },
  ))
  function Route() {
    if (!page) use(preload())
    return createElement(page!)
  }
  return Object.assign(Route, { preload })
}

export const Post = lazyRoute(() => import('./pages/Post.tsx'))
export const About = lazyRoute(() => import('./pages/About.tsx'))
export const Projects = lazyRoute(() => import('./pages/Projects.tsx'))

// Paths, as App.tsx routes them, to the chunk they need (none for the pages
// in the main script).
const pages: Record<string, LazyRoute | undefined> = {
  '': undefined,
  '/social-card': undefined,
  '/about': About,
  '/projects': Projects,
}

/** Fetches the chunk the route at `pathname` renders, if it has one. */
export function preloadRoute(pathname: string): Promise<void> {
  const path = pathname.toLowerCase().replace(/\/+$/, '')
  const page = path in pages ? pages[path] : /^\/(?:post\/)?[^/]+$/.test(path) ? Post : undefined
  return page ? page.preload() : Promise.resolve()
}
