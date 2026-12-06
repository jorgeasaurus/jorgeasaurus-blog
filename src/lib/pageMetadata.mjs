import { person, personSameAs } from './person.mjs'
import { categories, categoryLabel, listingCategory, topicPath, topicsPath } from './postSearch.mjs'

export const siteUrl = 'https://www.jorgeasaur.us'
export const siteName = 'Jorgeasaurus'
export const authorName = person.name
// One line for the site, used everywhere it is described: the RSS channel,
// and the home page's meta, Open Graph and Twitter descriptions (SEO-2).
export const siteDescription =
  'Field notes on PowerShell, endpoint management, Microsoft Graph, and automation.'
// The home page's visible tagline, and the terms its title carries.
export const siteTagline = 'PowerShell, Intune and Microsoft Graph field notes'
export const homeTitle = `${siteName}: PowerShell, Intune and Microsoft Graph notes`
export const personId = `${siteUrl}/#person`
// About as much of a title and a description as a search result shows (SEO-4).
export const titleLimit = 60
export const descriptionLimit = 160

// The cards a link preview shows (SEO-5), written by
// scripts/generate-og-cards.mjs: the site's card, for every page but a post,
// and one per post that has no `socialImage` of its own.
export const siteCardImage = {
  src: '/images/social-card.jpg',
  width: 1200,
  height: 630,
  type: 'image/jpeg',
}

export function postCardImage(slug) {
  return { ...siteCardImage, src: `/images/og/${slug}.jpg` }
}

const pages = {
  home: {
    title: homeTitle,
    description: siteDescription,
    path: '/',
  },
  about: {
    title: 'About',
    description: 'About Jorgeasaurus — engineering notes on PowerShell, endpoint management, Microsoft Graph, and automation.',
    path: '/about',
  },
  projects: {
    title: 'Projects',
    description: 'Projects by Jorgeasaurus: endpoint engineering tools, Microsoft Graph apps, PowerShell modules, and automation projects.',
    path: '/projects',
  },
  // Every topic hub (CRO-4).
  topics: {
    title: 'Topics',
    description: 'Every Jorgeasaurus field note by topic: Intune, PowerShell and Microsoft Graph, career and AI, and each keyword with its post count.',
    path: topicsPath,
  },
  'social-card': {
    title: 'Social Card',
    description: 'Internal tool for generating post social card images.',
    path: '/social-card',
  },
  'not-found': {
    title: 'Page Not Found',
    description: 'The page you are looking for does not exist.',
    path: '/404',
  },
}

// The author, as the one Person node every page's graph carries (SCH-1).
// Articles, the site and the profile page point at it by @id.
function personNode() {
  return {
    '@type': 'Person',
    '@id': personId,
    name: person.name,
    alternateName: person.alternateName,
    url: `${siteUrl}${person.path}`,
    image: `${siteUrl}${person.image.src}`,
    jobTitle: person.jobTitle,
    description: person.description,
    knowsAbout: person.knowsAbout,
    sameAs: personSameAs,
  }
}

// What each listed page is, beyond a plain WebPage (SCH-3).
const pageTypes = {
  about: { '@type': 'ProfilePage', mainEntity: { '@id': personId } },
  projects: { '@type': 'CollectionPage' },
  topics: { '@type': 'CollectionPage' },
  topic: { '@type': 'CollectionPage' },
}

// Where a page sits below the home page (SCH-2): a post under its
// category's hub, a hub and the list of hubs under home. Pages with no trail
// get no BreadcrumbList.
function breadcrumbTrail(kind, page, { post, topic }) {
  const home = { name: 'Home', path: '/' }
  if (kind === 'post') {
    const shelf = listingCategory(post.category)
    const hub = categories.some(({ slug }) => slug === shelf) ? [{ name: categoryLabel(shelf), path: topicPath(shelf) }] : []
    return [home, ...hub, { name: post.title, path: page.path }]
  }
  if (kind === 'topic') return [home, { name: topic.label, path: topic.path }]
  if (kind === 'topics') return [home, { name: pages.topics.title, path: topicsPath }]
  return null
}

function breadcrumbNode(url, trail) {
  return {
    '@type': 'BreadcrumbList',
    '@id': `${url}#breadcrumb`,
    itemListElement: trail.map(({ name, path }, index) => ({
      '@type': 'ListItem', position: index + 1, name, item: `${siteUrl}${path}`,
    })),
  }
}

function siteGraph(kind, page, url, trail) {
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebSite', '@id': `${siteUrl}/#website`, url: `${siteUrl}/`,
        name: siteName, description: siteDescription, inLanguage: 'en-US',
        publisher: { '@id': personId },
      },
      personNode(),
      {
        '@type': 'WebPage', '@id': url, url, name: page.title, description: page.description,
        isPartOf: { '@id': `${siteUrl}/#website` },
        ...pageTypes[kind],
        ...(trail ? { breadcrumb: { '@id': `${url}#breadcrumb` } } : {}),
      },
      ...(trail ? [breadcrumbNode(url, trail)] : []),
    ],
  }
}

function articleGraph(post, url, imageUrl, tags, modified, trail) {
  return {
    '@context': 'https://schema.org',
    '@graph': [
      personNode(),
      {
        '@type': 'Article',
        '@id': `${url}#article`,
        headline: post.title,
        description: post.description,
        image: [imageUrl],
        datePublished: post.date,
        dateModified: modified,
        author: { '@id': personId },
        publisher: { '@id': personId },
        mainEntityOfPage: { '@type': 'WebPage', '@id': url, breadcrumb: { '@id': `${url}#breadcrumb` } },
        url,
        ...(tags.length > 0 ? { keywords: tags.join(', ') } : {}),
        ...(post.faq?.length ? {
          hasPart: {
            '@type': 'FAQPage',
            '@id': `${url}#faq`,
            mainEntity: post.faq.map(({ question, answer }) => ({
              '@type': 'Question',
              name: question,
              acceptedAnswer: { '@type': 'Answer', text: answer },
            })),
          },
        } : {}),
      },
      breadcrumbNode(url, trail),
    ],
  }
}

// A page's <title>: its own title and the site's name, or its own title
// alone where both do not fit in titleLimit (SEO-4).
function documentTitle(title) {
  const withSiteName = `${title} | ${siteName}`
  return withSiteName.length <= titleLimit ? withSiteName : title
}

// `modified` is the day a post last changed (resolvePostModified in
// postDates.mjs); without it a post's own `updated` or publication date stands.
// `topic` is a hub from buildTopics in topics.mjs (SEO-3).
export function getPageMetadata(kind, { post, topic, modified } = {}) {
  if (kind === 'post' && !post) throw new Error('Post metadata is required')
  if (kind === 'topic' && !topic) throw new Error('Topic metadata is required')
  const page = kind === 'post' ? { ...post, path: `/${post.slug}` }
    : kind === 'topic' ? { title: topic.title, description: topic.description, path: topic.path }
    : pages[kind]
  if (!page) throw new Error(`Unknown page metadata kind: ${kind}`)

  const url = `${siteUrl}${page.path}`
  const isArticle = kind === 'post'
  const isUtility = kind === 'social-card' || kind === 'not-found'
  const image = isArticle ? post.socialImage ?? postCardImage(post.slug) : siteCardImage
  const imageUrl = `${siteUrl}${image.src}`
  const tags = isArticle ? post.tags ?? [] : []
  const dateModified = isArticle ? modified ?? post.updated ?? post.date : null
  const unindexed = (kind === 'topic' && !topic.indexed) || (isArticle && post.noindex === true)
  const meta = [
    { name: 'description', content: page.description },
    { name: 'robots', content: isUtility ? 'noindex,nofollow' : unindexed ? 'noindex,follow' : 'index,follow' },
    { property: 'og:title', content: page.title },
    { property: 'og:description', content: page.description },
    { property: 'og:site_name', content: siteName },
    { property: 'og:type', content: isArticle ? 'article' : 'website' },
    { property: 'og:url', content: url },
    { property: 'og:image', content: imageUrl },
    { property: 'og:image:secure_url', content: imageUrl },
    { property: 'og:image:type', content: image.type ?? 'image/png' },
    { property: 'og:image:width', content: String(image.width) },
    { property: 'og:image:height', content: String(image.height) },
    { name: 'twitter:card', content: 'summary_large_image' },
    { name: 'twitter:site', content: '@jorgeasaurus' },
    { name: 'twitter:creator', content: '@jorgeasaurus' },
    { name: 'twitter:title', content: page.title },
    { name: 'twitter:description', content: page.description },
    { name: 'twitter:image', content: imageUrl },
    ...(isArticle ? [
      { property: 'article:published_time', content: post.date },
      ...(dateModified !== post.date ? [{ property: 'article:modified_time', content: dateModified }] : []),
      { property: 'article:author', content: authorName },
      ...tags.map((tag) => ({ property: 'article:tag', content: tag })),
    ] : []),
  ]

  const trail = breadcrumbTrail(kind, page, { post, topic })
  const jsonLd = isUtility ? null
    : isArticle ? articleGraph(post, url, imageUrl, tags, dateModified, trail)
    : siteGraph(kind, page, url, trail)

  return {
    title: kind === 'home' ? page.title : documentTitle(page.title),
    canonical: isUtility ? null : url,
    meta,
    jsonLd,
  }
}

// The page's title and description where they run past titleLimit and
// descriptionLimit, one line each (SEO-4). The build prints them and goes on.
export function lengthWarnings(path, { title, meta }) {
  const description = meta.find((entry) => entry.name === 'description')?.content ?? ''
  return [
    ...(title.length > titleLimit ? [`${path}: title is ${title.length} characters (limit ${titleLimit}): ${title}`] : []),
    ...(description.length > descriptionLimit
      ? [`${path}: description is ${description.length} characters (limit ${descriptionLimit}): ${description}`]
      : []),
  ]
}

// Preserve JSON values while keeping serialized script elements safe in HTML.
export function serializeJsonLd(value) {
  return JSON.stringify(value).replaceAll('<', '\\u003c')
}
