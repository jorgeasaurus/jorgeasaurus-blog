import usePostContent from '../hooks/usePostContent'
import usePageMetadata from '../hooks/usePageMetadata'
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
import Topbar from '../components/Topbar'
import NewsletterSignup from '../components/NewsletterSignup'
import WallpaperStage from '../components/WallpaperStage'
import BackdropCredit from '../components/BackdropCredit'
import ArticleActions from '../components/ArticleActions'
import ArticleWayfinder from '../components/ArticleWayfinder'
import CodeBlock from '../components/CodeBlock'
import PostTags from '../components/PostTags'
import { IconClose } from '../components/Icons'
import useReadingProgress from '../components/ReadingProgress'
import { formatDate, sortPostsByDate } from '../lib/posts'
import { categoryLabel, listingPath } from '../lib/postSearch.mjs'
import { collectHeadings, resolveInPageLinks, scrollHeadingIntoView, type ArticleHeading } from '../lib/headings'
import { resolveAnchor } from '../lib/anchors.mjs'
import { readingMinutes, readingStatus } from '../lib/readingTime'
import { relatedFieldNotes } from '../lib/relatedPosts'
import postImages from '../content/postImages'
import imageMetadata from '../content/imageMetadata'
import { optimizedSrc } from '../lib/optimizedImage.mjs'
import posts from '../content/posts'
import useModalDialog from '../hooks/useModalDialog'
import { ControlButton } from '../components/Controls'
import { useOverflowsX } from '../lib/useOverflowsX'

type MdxImageProps = React.ComponentPropsWithoutRef<'img'>

interface MdxComponents {
  img?: React.ComponentType<MdxImageProps>
  table?: React.ComponentType<React.ComponentPropsWithoutRef<'table'>>
  pre?: React.ComponentType<React.ComponentPropsWithoutRef<'pre'>>
  li?: React.ComponentType<React.ComponentPropsWithoutRef<'li'>>
}

interface MdxContentProps {
  components?: MdxComponents
}

interface MdxModule {
  default: React.ComponentType<MdxContentProps>
}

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

const mdxComponents: MdxComponents = {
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

const postModules = Object.fromEntries(
  Object.entries(import.meta.glob<MdxModule>('../content/*.mdx'))
    .filter(([modulePath]) =>
      posts.some((post) => modulePath.endsWith(`/${post.slug}.mdx`))
    )
)

export default function Post() {
  const { slug } = useParams<{ slug: string }>()
  const postMeta = posts.find((post) => post.slug === slug)
  const sortedPosts = sortPostsByDate(posts)
  const postIndex = sortedPosts.findIndex((post) => post.slug === slug)
  const newerPost = postIndex > 0 ? sortedPosts[postIndex - 1] : null
  const olderPost =
    postIndex >= 0 && postIndex < sortedPosts.length - 1
      ? sortedPosts[postIndex + 1]
      : null
  const postLoad = usePostContent(slug, postModules[`../content/${slug}.mdx`])
  const [outline, setOutline] = useState<ArticleHeading[]>([])
  const [expandedImage, setExpandedImage] = useState<ExpandedImage | null>(null)
  const contentRef = useRef<HTMLDivElement>(null)
  const focusReturnRef = useRef<HTMLElement | null>(null)
  const progressRef = useRef<HTMLDivElement>(null)
  const statusRef = useRef<HTMLSpanElement>(null)
  const PostContent = postLoad.status === 'loaded' ? postLoad.content : null
  const minutes = readingMinutes(slug ?? '')
  useReadingProgress(
    progressRef,
    statusRef,
    contentRef,
    minutes,
    postLoad.status === 'loaded' && Boolean(PostContent),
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
    if (!root) {
      setOutline([])
      return
    }
    const next = collectHeadings(root)
    const ids = next.map((heading) => heading.id)
    resolveInPageLinks(root, ids)
    for (const list of root.querySelectorAll<HTMLOListElement>(':scope > ol')) {
      const raw = list.getAttribute('start')
      const start = raw === null ? 1 : Number(raw)
      if (!Number.isFinite(start)) continue
      list.style.counterReset = `post-step ${start - 1}`
    }
    setOutline(next)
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

  if (postLoad.status === 'loading') {
    return (
      <main className="blog-shell">
        <WallpaperStage />
        <Topbar />
        <div key="loading" className="content-panel reading-sheet glass-panel">
          <div className="loading-inline">
            <div className="spinner" />
            Loading&hellip;
          </div>
        </div>
        <BackdropCredit />
      </main>
    )
  }

  if (!postMeta || !PostContent) {
    return (
      <main className="blog-shell">
        <WallpaperStage />
        <Topbar />
        <div key="missing" className="content-panel reading-sheet glass-panel">
          <h1>Post Not Found</h1>
          <p className="hero-copy">
            The post you're looking for doesn't exist.
          </p>
          <p>
            <Link to="/">Back to home</Link>
          </p>
        </div>
        <BackdropCredit />
      </main>
    )
  }

  const images = postImages[slug ?? ''] ?? []
  const [heroImage] = images
  const hasArticleHero = images.length === 1 && heroImage

  return (
    <main className="blog-shell">
      <WallpaperStage />
      <Topbar />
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
        className={`post-frame reading-sheet glass-panel${outline.length >= 2 ? ' post-frame--with-wayfinder' : ''}`}
      >
      <ArticleWayfinder key={slug} outline={outline} />
      <article key="article" className="content-panel">
        <header className="post__header">
          <div className="post__kicker">
            <p className="post-card-date">{formatDate(postMeta.date)}</p>
            <ul className="post-card-tags" aria-label="Post category">
              <li>
                <Link className="post__category" to={listingPath({ category: postMeta.category })}>
                  {categoryLabel(postMeta.category)}
                </Link>
              </li>
            </ul>
            <PostTags tags={postMeta.tags} className="post__tags" />
          </div>
          <h1 tabIndex={-1}>{postMeta.title}</h1>
          {postMeta.description && (
            <p className="hero-copy post__lede">{postMeta.description}</p>
          )}
          <ArticleActions />
        </header>
        {hasArticleHero && (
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
          <ExpandImageContext.Provider value={openExpandedImage}>
            <PostContent components={mdxComponents} />
          </ExpandImageContext.Provider>
        </div>
        <ArticleActions showCopy={false} showBackToTop />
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
        {(newerPost || olderPost) && (
          <nav className="article-nav" aria-label="Adjacent field notes">
            {olderPost ? (
              <Link
                className="article-nav-link"
                to={`/${olderPost.slug}`}
                aria-label={`Older: ${olderPost.title}`}
              >
                <strong>{olderPost.title}</strong>
              </Link>
            ) : (
              <span className="article-nav-link article-nav-link--empty" />
            )}
            {newerPost ? (
              <Link
                className="article-nav-link article-nav-link--next"
                to={`/${newerPost.slug}`}
                aria-label={`Newer: ${newerPost.title}`}
              >
                <strong>{newerPost.title}</strong>
              </Link>
            ) : (
              <span className="article-nav-link article-nav-link--empty" />
            )}
          </nav>
        )}
        <NewsletterSignup surface="inline" />
      </article>
      </div>
      {expandedImage && (
        <LightboxDialog image={expandedImage} onClose={closeExpandedImage} />
      )}
      <BackdropCredit />
    </main>
  )
}
