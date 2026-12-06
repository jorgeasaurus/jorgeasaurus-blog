import usePageMetadata from '../hooks/usePageMetadata'
import Topbar from '../components/Topbar'
import WallpaperStage from '../components/WallpaperStage'
import BackdropCredit from '../components/BackdropCredit'

interface Project {
  name: string
  href: string
  description: string
  tags: string[]
  cta: string
  /* A card whose link is down stays in the data and off the page. */
  hidden?: boolean
}

const featuredProjects: Project[] = [
  {
    name: 'Intune Hydration Kit',
    href: 'https://www.intunehydrationkit.com/',
    description:
      'Bootstrap Microsoft Intune tenants with baseline policies, compliance, Conditional Access, Microsoft Graph deployment, previews, and safety checks.',
    tags: ['Intune', 'Graph', 'Automation'],
    cta: 'Visit site',
  },
  {
    name: 'Endpoint Jobs',
    href: 'https://endpointjobs.dev/',
    description:
      'Focused job board for endpoint engineering, MDM, UEM, client platform, and endpoint security roles.',
    tags: ['Endpoint', 'Careers', 'MDM'],
    cta: 'Visit site',
  },
  {
    name: 'Graph Explorer Plus',
    href: 'https://graphexplorerpl.us/',
    description:
      'Power-user Microsoft Graph explorer with curated samples, resource browsing, code snippets, and sovereign cloud support.',
    tags: ['TypeScript', 'Graph', 'Next.js'],
    cta: 'Visit site',
    // TODO(jorge): CRO-1. graphexplorerpl.us returned 503 DEPLOYMENT_PAUSED in the 2026-12-05 audit. Unpause, relink or remove.
    hidden: true,
  },
  {
    name: 'Tenant Graph',
    href: 'https://tenantgraph.com/',
    description:
      'Visualizes Microsoft Intune and Entra relationships across users, devices, groups, apps, policies, and Conditional Access.',
    tags: ['Intune', 'Entra', 'Graph'],
    cta: 'Visit site',
  },
  {
    name: 'NukeTune',
    href: 'https://nuketune.com/',
    description:
      'Bulk deletion tool for resetting Intune environments across devices, apps, policies, and configurations.',
    tags: ['TypeScript', 'Intune', 'Graph'],
    cta: 'Visit site',
  },
  {
    name: 'Intune Gazette',
    href: 'https://jorgeasaurus.github.io/IntuneDocsAutomation/',
    description:
      'Static newspaper-style dashboard that tracks Microsoft Intune documentation updates from Microsoft Learn.',
    tags: ['Intune', 'Docs', 'GitHub Actions'],
    cta: 'Visit site',
  },
]

const repositoryProjects: Project[] = [
  {
    name: 'TerminalSlides',
    href: 'https://jorgeasaurus.github.io/TerminalSlides/',
    description:
      'Build, deliver, and export ANSI-rendered terminal slide decks with a cross-platform PowerShell module.',
    tags: ['PowerShell', 'Terminal', 'ANSI'],
    cta: 'Visit docs',
  },
  {
    name: 'InTUI',
    href: 'https://github.com/jorgeasaurus/InTUI',
    description:
      'PowerShell terminal interface for managing Microsoft Intune through Microsoft Graph.',
    tags: ['PowerShell', 'Intune', 'TUI'],
    cta: 'View repository',
  },
  {
    name: 'Win32Forge',
    href: 'https://jorgeasaurus.github.io/Win32Forge/',
    description:
      'Package, publish, and deploy Intune Win32 apps with repeatable metadata and Graph upload workflows.',
    tags: ['PowerShell', 'Intune', 'Win32'],
    cta: 'Visit site',
  },
  {
    name: 'PSIndex',
    href: 'https://psindex.vercel.app',
    description:
      'Searchable reference for Microsoft Graph, Azure, Entra, Exchange, Teams, SharePoint, and MECM PowerShell cmdlets, with an MCP endpoint.',
    tags: ['PowerShell', 'Reference', 'MCP'],
    cta: 'Visit site',
  },
  {
    name: 'ErrorIndex',
    href: 'https://jorgeasaurus.github.io/errorindex/',
    description:
      'Searchable static reference for error codes across Entra ID, Microsoft Graph, Intune, SCCM, Exchange, Windows Installer, and Windows Update.',
    tags: ['Errors', 'Windows', 'Reference'],
    cta: 'Visit site',
  },
  {
    name: 'PSModuleBrowser',
    href: 'https://github.com/jorgeasaurus/PSModuleBrowser',
    description:
      'Keyboard-driven terminal interface for searching, inspecting, and installing PowerShell Gallery modules.',
    tags: ['PowerShell', 'Gallery', 'TUI'],
    cta: 'View repository',
  },
  {
    name: 'WinGet-Manifest-Fetcher',
    href: 'https://github.com/jorgeasaurus/WinGet-Manifest-Fetcher',
    description:
      'PowerShell module for reading installer details from WinGet manifests without requiring the WinGet client.',
    tags: ['PowerShell', 'WinGet', 'Packaging'],
    cta: 'View repository',
  },
  {
    name: 'FleetDM-PowerShell',
    href: 'https://github.com/jorgeasaurus/FleetDM-PowerShell',
    description: 'PowerShell wrapper module for the FleetDM API.',
    tags: ['PowerShell', 'FleetDM', 'API'],
    cta: 'View repository',
  },
  {
    name: 'WinStoreRip',
    href: 'https://github.com/jorgeasaurus/WinStoreRip',
    description:
      'Command-line tool for querying and downloading Windows Store app packages.',
    tags: ['PowerShell', 'Windows Store', 'CLI'],
    cta: 'View repository',
  },
  {
    name: 'PSRedditTUI',
    href: 'https://github.com/jorgeasaurus/PSRedditTUI',
    description:
      'PowerShell terminal interface for browsing Reddit, favorites, and subreddit data through JSON endpoints.',
    tags: ['PowerShell', 'Reddit', 'TUI'],
    cta: 'View repository',
  },
  {
    name: 'JamfAssignmentChecker',
    href: 'https://github.com/jorgeasaurus/JamfAssignmentChecker',
    description: 'Checks Jamf Pro assignments across computers, users, and groups.',
    tags: ['PowerShell', 'Jamf', 'Audit'],
    cta: 'View repository',
  },
  {
    name: 'Intune-Snapshot-Recovery',
    href: 'https://github.com/jorgeasaurus/Intune-Snapshot-Recovery',
    description:
      'PowerShell and GitHub Actions toolkit for backing up and restoring Intune tenant configuration.',
    tags: ['PowerShell', 'Intune', 'Backup'],
    cta: 'View repository',
  },
  {
    name: 'PsJamfBackupRestore',
    href: 'https://github.com/jorgeasaurus/PsJamfBackupRestore',
    description:
      'PowerShell utility for backing up and restoring Jamf Pro configuration through the Jamf API.',
    tags: ['PowerShell', 'Jamf', 'Backup'],
    cta: 'View repository',
  },
  {
    name: 'MgConsoleGuiGraphSearch',
    href: 'https://github.com/jorgeasaurus/MgConsoleGuiGraphSearch',
    description:
      'Console GUI search for Microsoft Graph objects across Microsoft 365 and Entra.',
    tags: ['PowerShell', 'Graph', 'Console'],
    cta: 'View repository',
  },
  {
    name: 'PSIntuneWinDetection',
    href: 'https://github.com/jorgeasaurus/PSIntuneWinDetection',
    description:
      'Reusable generator for PowerShell detection scripts used by Windows app deployments.',
    tags: ['PowerShell', 'Intune', 'Detection'],
    cta: 'View repository',
  },
  {
    name: 'PS-MDR',
    href: 'https://github.com/jorgeasaurus/PS-MDR',
    description:
      'Console-based interactive game implemented in PowerShell around macro data refinement.',
    tags: ['PowerShell', 'Game', 'Console'],
    cta: 'View repository',
    // TODO(jorge): CRO-1. github.com/jorgeasaurus/PS-MDR returned 404 in the 2026-12-05 audit. Make public, relink or remove.
    hidden: true,
  },
]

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
    <main className="blog-shell">
      <WallpaperStage />
      <Topbar />
      <article className="projects-sheet glass-panel liquid-glass-surface">
        <header className="projects-header">
          <h1>Projects</h1>
        </header>
        <section className="projects-section" aria-labelledby="live-projects">
          <h2 id="live-projects" className="projects-section__title">Live projects</h2>
          <div className="projects-grid projects-grid--featured">
            {featuredProjects.filter((project) => !project.hidden).map((project) => (
              <ProjectCard project={project} featured key={project.name} />
            ))}
          </div>
        </section>
        <section className="projects-section" aria-labelledby="repos-and-experiments">
          <h2 id="repos-and-experiments" className="projects-section__title">Repos and experiments</h2>
          <div className="projects-grid">
            {repositoryProjects.filter((project) => !project.hidden).map((project) => (
              <ProjectCard project={project} key={project.name} />
            ))}
          </div>
        </section>
      </article>
      <BackdropCredit />
    </main>
  )
}
