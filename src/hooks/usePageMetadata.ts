import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { getPageMetadata, serializeJsonLd, type PageKind, type PageMetadataOptions } from '../lib/pageMetadata.mjs'
import { postModified } from '../lib/postModified'
import trackPageView from '../lib/pageView'

export default function usePageMetadata(kind: PageKind, { post, topic }: PageMetadataOptions = {}) {
  const { pathname, search } = useLocation()
  useEffect(() => {
    const metadata = getPageMetadata(kind, { post, topic, modified: post && postModified(post) })
    document.title = metadata.title
    trackPageView()

    // Replace the entire managed set, including tags from the previous route.
    document.head.querySelectorAll(
      'meta[name="description"], meta[name="robots"], meta[property^="og:"], meta[name^="twitter:"], meta[property^="article:"], link[rel="canonical"], script#ld-graph'
    ).forEach((element) => element.remove())

    for (const attributes of metadata.meta) {
      const element = document.createElement('meta')
      for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value)
      document.head.append(element)
    }
    if (metadata.canonical) {
      const element = document.createElement('link')
      element.rel = 'canonical'
      element.href = metadata.canonical
      document.head.append(element)
    }
    if (metadata.jsonLd) {
      const element = document.createElement('script')
      element.id = 'ld-graph'
      element.type = 'application/ld+json'
      element.textContent = serializeJsonLd(metadata.jsonLd)
      document.head.append(element)
    }
  }, [kind, post, topic, pathname, search])
}
