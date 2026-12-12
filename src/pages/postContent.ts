import { preloadContent } from '../hooks/usePostContent'
import type { ArticleHeading } from '../lib/headings'
import posts from '../content/posts'

export interface MdxComponents {
  a?: React.ComponentType<React.ComponentPropsWithoutRef<'a'>>
  code?: React.ComponentType<React.ComponentPropsWithoutRef<'code'>>
  img?: React.ComponentType<React.ComponentPropsWithoutRef<'img'>>
  table?: React.ComponentType<React.ComponentPropsWithoutRef<'table'>>
  pre?: React.ComponentType<React.ComponentPropsWithoutRef<'pre'>>
  li?: React.ComponentType<React.ComponentPropsWithoutRef<'li'>>
  ol?: React.ComponentType<React.ComponentPropsWithoutRef<'ol'>>
}

export interface MdxModule {
  default: React.ComponentType<{ components?: MdxComponents }>
  // The article's h2 and h3 headings, read when it is built (vite.config.ts).
  outline: ArticleHeading[]
}

/* Each published post's content, a chunk of its own, by module path. A load
   resolves to the whole module, the article and its outline. */
export const postModules = Object.fromEntries(
  Object.entries(import.meta.glob<MdxModule>('../content/*.mdx'))
    .filter(([modulePath]) =>
      posts.some((post) => modulePath.endsWith(`/${post.slug}.mdx`))
    )
    .map(([modulePath, load]) => [modulePath, () => load().then((module) => ({ default: module }))])
)

/* Loads the article at `pathname` before the page first renders (src/routes.ts). */
export function prepare(pathname: string): Promise<boolean> {
  const slug = pathname.replace(/\/+$/, '').split('/').at(-1)
  const load = postModules[`../content/${slug}.mdx`]
  return load ? preloadContent(load) : Promise.resolve(true)
}
