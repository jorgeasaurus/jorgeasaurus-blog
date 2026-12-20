import type { CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { landing } from '../../content/landing'
import { person } from '../../lib/person.mjs'

const { manifesto } = landing
const order = (index: number) => ({ '--i': index }) as CSSProperties

export default function Manifesto() {
  return (
    <section className="manifesto" aria-labelledby="manifesto-heading">
      <h2 id="manifesto-heading" className="visually-hidden">{manifesto.heading}</h2>
      <p className="manifesto__statement" data-reveal="">{manifesto.statement}</p>
      <div className="manifesto__aside">
        <div className="manifesto__byline" data-reveal="" style={order(1)}>
          <img src={person.image.src} width="56" height="56" alt="" loading="lazy" decoding="async" />
          <p>
            <strong>{person.name}</strong>
            <span>
              {person.jobTitle},{' '}
              <a href={person.credentialUrl} target="_blank" rel="noopener noreferrer">{person.credential}</a>
            </span>
          </p>
        </div>
        <p data-reveal="" style={order(2)}>{manifesto.body}</p>
        <p data-reveal="" style={order(3)}>{person.siteNote}</p>
        <p data-reveal="" style={order(4)}>
          <Link className="landing-link" to={person.path}>{manifesto.about}</Link>
        </p>
      </div>
    </section>
  )
}
