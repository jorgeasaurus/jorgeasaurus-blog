import { Link } from 'react-router-dom'
import { person } from '../lib/person.mjs'
import { formatDate } from '../lib/posts'
import { formatPostDateIso, isUpdatedLater } from '../lib/postDates.mjs'

interface AuthorBylineProps {
  published: string
  modified: string
  // Minutes to read the article; none is shown when it is not known (0).
  minutes: number
}

/*
  Under an article's title: who wrote it, when, and how long it takes to
  read (CON-1). The name is the one in the page's structured data. The photo
  sits beside the name and says nothing the name does not, so it has no text
  alternative. "Updated" appears only when the article changed on a later day
  than it was published. From 1320px wide the reading status gives the
  reading time instead (App.css), so it is read once at any width.
*/
export function AuthorByline({ published, modified, minutes }: AuthorBylineProps) {
  return (
    <div className="post-byline">
      <img
        className="post-byline__photo"
        src={person.image.src}
        alt=""
        width={40}
        height={40}
        decoding="async"
      />
      <div className="post-byline__text">
        <p className="post-byline__author">
          <Link to={person.path} rel="author">{person.name}</Link>, {person.credential}
        </p>
        <p className="post-card-date post-byline__dates">
          <span>
            Published <time dateTime={formatPostDateIso(published)}>{formatDate(published)}</time>
          </span>
          {isUpdatedLater(published, modified) && (
            <span>
              Updated <time dateTime={formatPostDateIso(modified)}>{formatDate(modified)}</time>
            </span>
          )}
          {minutes > 0 && <span className="post-byline__minutes">{minutes} min read</span>}
        </p>
      </div>
    </div>
  )
}

/* At the end of an article: the author in the About page's own words. */
export function AuthorCard() {
  return (
    <section className="author-card" aria-labelledby="author-card-title">
      <h2 id="author-card-title" className="article-section-title">About the author</h2>
      <div className="author-card__body">
        <img
          className="author-card__photo"
          src={person.image.src}
          alt=""
          width={64}
          height={64}
          loading="lazy"
          decoding="async"
        />
        <div className="author-card__text">
          <p className="author-card__name">
            <Link to={person.path}>{person.name}</Link>
          </p>
          <p>{person.description}</p>
          <p>{person.siteNote}</p>
        </div>
      </div>
    </section>
  )
}
