import { Link } from 'react-router-dom'
import { landing } from '../../content/landing'
import { featuredProjects } from '../../content/projects'
import { IconArrowOut } from '../Icons'

const { instruments } = landing
const listed = instruments.names.flatMap((name) => featuredProjects.find((project) => project.name === name) ?? [])

export default function Instruments({ tools }: { tools: number }) {
  return (
    <section className="instruments" aria-labelledby="instruments-heading">
      <header data-reveal="">
        <h2 id="instruments-heading">{instruments.heading}</h2>
        <p>{instruments.lede}</p>
        <Link className="landing-link" to="/projects">{instruments.all(tools)}</Link>
      </header>
      <ul>
        {listed.map((project) => (
          <li key={project.name} data-reveal="">
            <h3>
              <a href={project.href} target="_blank" rel="noopener noreferrer">
                {project.name}
                <IconArrowOut />
              </a>
            </h3>
            <p>{project.description}</p>
          </li>
        ))}
      </ul>
    </section>
  )
}
