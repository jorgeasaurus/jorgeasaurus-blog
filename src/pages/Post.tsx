import usePostContent from '../hooks/usePostContent'
import usePageMetadata from '../hooks/usePageMetadata'
import { useScrollToTopOnLink } from '../hooks/useArrivalScroll'
import { Link, useParams } from 'react-router-dom'
import {
  createContext,
  use,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import RouteLoading from '../components/RouteLoading'
import NewsletterSignup from '../components/NewsletterSignup'
import ArticleActions from '../components/ArticleActions'
import ArticleWayfinder from '../components/ArticleWayfinder'
import CodeBlock from '../components/CodeBlock'
import PostTags from '../components/PostTags'
import { AuthorByline, AuthorCard } from '../components/Author'
import { IconClose } from '../components/Icons'
import useReadingProgress from '../components/ReadingProgress'
import { postModified } from '../lib/postModified'
import { categoryLabel, listingPath } from '../lib/postSearch.mjs'
import { collectHeadings, resolveInPageLinks, scrollHeadingIntoView, type ArticleHeading } from '../lib/headings'
import { resolveAnchor } from '../lib/anchors.mjs'
import { readingMinutes, readingStatus } from '../lib/readingTime'
import { relatedFieldNotes } from '../lib/relatedPosts'
import { postHeroImage } from '../content/postImages'
import imageMetadata from '../content/imageMetadata'
import { optimizedSrc } from '../lib/optimizedImage.mjs'
import posts from '../content/posts'
import { postModules, type MdxComponents } from './postContent'
import useModalDialog from '../hooks/useModalDialog'
import { ControlButton } from '../components/Controls'
import { useOverflowsX } from '../lib/useOverflowsX'
import PageShell from '../components/PageShell'
import YouTubeLinks from '../components/YouTubeLinks'
import { youtubeLinkFrom } from '../lib/youtube.mjs'

type MdxImageProps = React.ComponentPropsWithoutRef<'img'>

interface ExpandedImage {
  src: string
  alt: string
  caption?: string
}

type OpenExpandedImage = (image: ExpandedImage, trigger?: HTMLElement | null) => void

interface LightboxDialogProps {
  image: ExpandedImage
  onClose: () => void
}

const ExpandImageContext = createContext<OpenExpandedImage | null>(null)

// The post being read, for the links in its body.
const PostSlugContext = createContext<string | null>(null)

function captionFrom(trigger: HTMLElement) {
  const caption = trigger.closest('figure')?.querySelector('figcaption')?.textContent?.replace(/\s+/g, ' ').trim()
  return caption || undefined
}

/* Images are authored as PNG, JPEG or GIF and shown in the article as their
   WebP copy; dimensions and loading stay keyed by the authored path, and the
   lightbox still opens the authored, full-resolution file. */
function ExpandablePostImage({ alt = '', src: authored, ...props }: MdxImageProps) {
  const expandImage = use(ExpandImageContext)
  const metadata = authored ? imageMetadata[authored] : undefined
  const src = optimizedSrc(authored)

  if (!authored || !expandImage) {
    return <img loading="lazy" {...metadata} {...props} src={src} alt={alt} />
  }

  return (
    <button
      className="image-expand-trigger image-expand-trigger--content"
      type="button"
      onClick={(event) => expandImage(
        { src: authored, alt, caption: captionFrom(event.currentTarget) },
        event.currentTarget,
      )}
      aria-label={alt ? `Open image: ${alt}` : 'Open image'}
    >
      <img loading="lazy" {...metadata} {...props} src={src} alt={alt} />
    </button>
  )
}

/* A YouTube link in a post says which post it was followed from (CRO-2). */
function PostLink({ href, ...props }: React.ComponentPropsWithoutRef<'a'>) {
  const slug = use(PostSlugContext)
  return <a {...props} href={slug ? youtubeLinkFrom(slug, href) : href} />
}

/* A task-list item's text is the label of its (read-only) checkbox. */
function ListItem({ children, ...props }: React.ComponentPropsWithoutRef<'li'>) {
  if (!props.className?.split(' ').includes('task-list-item')) return <li {...props}>{children}</li>
  return (
    <li {...props}>
      <label className="task-list-label">{children}</label>
    </li>
  )
}

/* A table wider than the column scrolls sideways; only then is it a tab stop. */
function ScrollableTable(props: React.ComponentPropsWithoutRef<'table'>) {
  const ref = useRef<HTMLDivElement>(null)
  const scrollable = useOverflowsX(ref)
  return (
    <div
      ref={ref}
      className="post-table-scroll"
      role={scrollable ? 'group' : undefined}
      aria-label={scrollable ? 'Scrollable table' : undefined}
      tabIndex={scrollable ? 0 : undefined}
    >
      <table {...props} />
    </div>
  )
}

// A list that continues an earlier one starts its step numbers where its
// `start` says, in the built HTML as on screen.
function OrderedList({ start, style, ...props }: React.ComponentPropsWithoutRef<'ol'>) {
  const from = Number(start)
  const counter = start !== undefined && Number.isFinite(from) ? { counterReset: `post-step ${from - 1}` } : undefined
  return <ol {...props} start={start} style={counter ? { ...counter, ...style } : style} />
}

const maxNowrapInlineCode = 24
const leadingSwitchPattern = /^(--?[A-Za-z0-9_.-]{1,22})(.+)$/

/* Keep short inline code tokens and leading-hyphen switches unbroken without
   forcing long paths or commands past a narrow phone column. */
function InlineCode({ children, className, ...props }: React.ComponentPropsWithoutRef<'code'>) {
  if (
    typeof children !== 'string'
    || children.includes('\n')
    || /\b(?:hljs|language-)/.test(className ?? '')
  ) {
    return <code {...props} className={className}>{children}</code>
  }

  if (!/\s/.test(children)) {
    if (children.length <= maxNowrapInlineCode) {
      return <code {...props} className={className} data-nowrap="">{children}</code>
    }
    const match = leadingSwitchPattern.exec(children)
    if (match) {
      return (
        <code {...props} className={className}>
          <span className="code-token">{match[1]}</span>
          {match[2]}
        </code>
      )
    }
    return <code {...props} className={className}>{children}</code>
  }

  if (children.includes('-')) {
    const parts = children.split(/(\s+)/)
    let offset = 0
    const nodes: React.ReactNode[] = []
    for (const part of parts) {
      const key = `${offset}:${part}`
      offset += part.length
      if (!part || /^\s+$/.test(part) || !part.includes('-')) {
        nodes.push(part)
        continue
      }
      if (part.length <= maxNowrapInlineCode) {
        nodes.push(<span key={key} className="code-token">{part}</span>)
        continue
      }
      const match = leadingSwitchPattern.exec(part)
      if (match) {
        nodes.push(
          <span key={key}>
            <span className="code-token">{match[1]}</span>
            {match[2]}
          </span>,
        )
        continue
      }
      nodes.push(part)
    }
    return <code {...props} className={className}>{nodes}</code>
  }

  return <code {...props} className={className}>{children}</code>
}

const mdxComponents: MdxComponents = {
  a: PostLink,
  code: InlineCode,
  ol: OrderedList,
  img: ExpandablePostImage,
  table: ScrollableTable,
  pre: CodeBlock,
  li: ListItem,
}

function LightboxDialog({ image, onClose }: LightboxDialogProps) {
  const dialogRef = useModalDialog(onClose)

  return (
    <dialog
      ref={dialogRef}
      className="glass-dialog image-lightbox"
      role="dialog"
      aria-modal="true"
      aria-label="Expanded image preview"
    >
      <ControlButton
        className="image-lightbox__close"
        onClick={onClose}
        aria-label="Close expanded image"
        icon={<IconClose />}
      />
      <figure className="image-lightbox__figure">
        <img
          className="image-lightbox__image"
          src={image.src}
          alt={image.alt}
        />
        {image.caption && (
          <figcaption className="image-lightbox__caption">{image.caption}</figcaption>
        )}
      </figure>
    </dialog>
  )
}

// A post with no outline, the same array each render.
const noOutline: ArticleHeading[] = []

export default function Post() {
  const { slug } = useParams<{ slug: string }>()
  useScrollToTopOnLink()
  const postMeta = posts.find((post) => post.slug === slug)
  const postLoad = usePostContent(slug, postModules[`../content/${slug}.mdx`])
  const [expandedImage, setExpandedImage] = useState<ExpandedImage | null>(null)
  const contentRef = useRef<HTMLDivElement>(null)
  const focusReturnRef = useRef<HTMLElement | null>(null)
  const progressRef = useRef<HTMLDivElement>(null)
  const statusRef = useRef<HTMLSpanElement>(null)
  const compactStatusRef = useRef<HTMLSpanElement>(null)
  const article = postLoad.status === 'loaded' ? postLoad.content : null
  const PostContent = article?.default ?? null
  const outline = article?.outline ?? noOutline
  const minutes = readingMinutes(slug ?? '')
  useReadingProgress(
    progressRef,
    statusRef,
    contentRef,
    minutes,
    postLoad.status === 'loaded' && Boolean(PostContent),
    slug,
    compactStatusRef,
  )
  const openExpandedImage = useCallback((image: ExpandedImage, trigger?: HTMLElement | null) => {
    focusReturnRef.current = trigger ?? null
    setExpandedImage(image)
  }, [])
  const closeExpandedImage = useCallback(() => {
    setExpandedImage(null)
  }, [])
  const related = postMeta ? relatedFieldNotes(postMeta, posts) : []

  usePageMetadata(!postMeta || postLoad.status === 'failed' ? 'not-found' : 'post', { post: postMeta })

  useLayoutEffect(() => {
    const root = contentRef.current
    if (!root) return
    const ids = collectHeadings(root).map((heading) => heading.id)
    resolveInPageLinks(root, ids)
    // The heading a URL fragment names, in whichever slug style it was written.
    const scrollToFragment = () => {
      let hash: string
      try {
        hash = decodeURIComponent(window.location.hash.replace(/^#/, ''))
      } catch {
        return
      }
      if (!hash) return
      const target = document.getElementById(resolveAnchor(hash, ids) ?? hash)
      if (!target || !root.contains(target)) return
      scrollHeadingIntoView(target)
    }
    const frame = window.requestAnimationFrame(scrollToFragment)
    window.addEventListener('hashchange', scrollToFragment)
    return () => {
      window.cancelAnimationFrame(frame)
      window.removeEventListener('hashchange', scrollToFragment)
    }
  }, [PostContent, slug])

  useEffect(() => {
    if (expandedImage) return
    const target = focusReturnRef.current
    if (!target) return
    focusReturnRef.current = null
    target.focus()
  }, [expandedImage])

  if (postLoad.status === 'loading') return <RouteLoading />

  if (!postMeta || !PostContent) {
    return (
      <PageShell>
        <div key="missing" className="content-panel glass-panel">
          <h1>Post not found</h1>
          <p className="hero-copy">
            The post you're looking for doesn't exist.
          </p>
          <p>
            <Link to="/">Back to home</Link>
          </p>
        </div>
      </PageShell>
    )
  }

  const heroImage = postHeroImage(slug ?? '')

  return (
    <PageShell campaign={postMeta.slug}>
      <div
        key="progress"
        className="reading-progress"
        ref={progressRef}
        aria-hidden="true"
      />
      <div className="reading-status">
        <span className="reading-status__text" ref={statusRef}>
          {readingStatus(minutes, 0)}
        </span>
      </div>
      <div
        className={`post-frame glass-panel${outline.length >= 2 ? ' post-frame--with-wayfinder' : ''}`}
      >
      <ArticleWayfinder key={slug} outline={outline} minutes={minutes} statusRef={compactStatusRef} />
      <article key="article" className="content-panel">
        <header className="post__header">
          <div className="post__kicker">
            <ul className="post-card-tags" aria-label="Post category">
              <li>
                <Link className="post__category" to={listingPath({ category: postMeta.category })}>
                  {categoryLabel(postMeta.category)}
                </Link>
              </li>
            </ul>
          </div>
          <h1 tabIndex={-1}>{postMeta.title}</h1>
          <AuthorByline published={postMeta.date} modified={postModified(postMeta)} minutes={minutes} />
          {postMeta.description && (
            <p className="hero-copy post__lede">{postMeta.description}</p>
          )}
          <ArticleActions watch={youtubeLinkFrom(postMeta.slug, postMeta.video)} />
        </header>
        {heroImage && (
          <figure className="post-hero-figure">
            <button
              className="image-expand-trigger image-expand-trigger--hero"
              type="button"
              onClick={(event) =>
                openExpandedImage({
                  src: heroImage.src,
                  alt: heroImage.alt,
                  caption: heroImage.caption,
                }, event.currentTarget)
              }
              aria-label={`Open image: ${heroImage.alt || 'Article illustration'}`}
            >
              <img
                src={optimizedSrc(heroImage.src)}
                {...imageMetadata[heroImage.src]}
                fetchPriority="high"
                alt={heroImage.alt}
                loading="eager"
              />
            </button>
            {heroImage.caption && <figcaption>{heroImage.caption}</figcaption>}
          </figure>
        )}
        <div className="post-content" ref={contentRef}>
          <PostSlugContext.Provider value={postMeta.slug}>
            <ExpandImageContext.Provider value={openExpandedImage}>
              <PostContent components={mdxComponents} />
            </ExpandImageContext.Provider>
          </PostSlugContext.Provider>
        </div>
        <PostTags tags={postMeta.tags} />
        <YouTubeLinks slug={postMeta.slug} video={postMeta.video} />
        <AuthorCard />
        {related.length > 0 && (
          <section className="related-notes" aria-labelledby="related-notes-title">
            <h2 id="related-notes-title" className="article-section-title">Related field notes</h2>
            <ul>
              {related.map((post) => (
                <li key={post.slug}>
                  <Link to={`/${post.slug}`}>
                    <span>{categoryLabel(post.category)}</span>
                    <strong>{post.title}</strong>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
        <NewsletterSignup surface="inline" />
      </article>
      </div>
      {expandedImage && (
        <LightboxDialog image={expandedImage} onClose={closeExpandedImage} />
      )}
    </PageShell>
  )
}
