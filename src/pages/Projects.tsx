import usePageMetadata from '../hooks/usePageMetadata'
import PageShell from '../components/PageShell'
import { featuredProjects, repositoryProjects, type Project } from '../content/projects'

function ProjectCard({ project, featured = false }: { project: Project; featured?: boolean }) {
  return (
    <article className={`project-card ${featured ? 'project-card--featured' : ''}`}>
      <div className="project-card-heading">
        <h3 className="project-card-title">{project.name}</h3>
      </div>
      <p className="project-description">{project.description}</p>
      <div className="project-tags" aria-label={`${project.name} tags`}>
        {project.tags.map((tag) => (
          <span key={tag}>{tag}</span>
        ))}
      </div>
      <a
        className="project-link"
        href={project.href}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`${project.cta}: ${project.name}`}
      >
        {project.cta}
      </a>
    </article>
  )
}

export default function Projects() {

  usePageMetadata('projects')

  return (
    <PageShell>
      <article className="projects-sheet glass-panel">
        <header className="projects-header">
          <h1>Projects</h1>
        </header>
        <section className="projects-section" aria-labelledby="live-projects">
          <h2 id="live-projects" className="projects-section__title">Live projects</h2>
          <div className="projects-grid projects-grid--featured">
            {featuredProjects.map((project) => (
              <ProjectCard project={project} featured key={project.name} />
            ))}
          </div>
        </section>
        <section className="projects-section" aria-labelledby="repos-and-experiments">
          <h2 id="repos-and-experiments" className="projects-section__title">Repos and experiments</h2>
          <div className="projects-grid">
            {repositoryProjects.map((project) => (
              <ProjectCard project={project} key={project.name} />
            ))}
          </div>
        </section>
      </article>
    </PageShell>
  )
}
