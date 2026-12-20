import { topicPath } from '../lib/postSearch.mjs'

/*
  The words of the home page above its listing. Counts are never written
  here: they are taken from the posts and the projects where the page is
  drawn, so a new note or tool changes them by itself.
*/
export const landing = {
  hero: {
    // The heading, a line each. The last line is the one the scroll resolves.
    steady: ['Endpoint', 'drift,'],
    resolved: 'reconciled.',
    lede: 'Field notes on PowerShell, Intune and Microsoft Graph, from the work of keeping large fleets in their desired state.',
    jump: 'Jump to field notes',
    start: { label: 'Start here', to: '/learn-intune-powershell-automation' },
    readouts: { entropy: 'Entropy', notes: 'Notes', tools: 'Tools' },
    states: {
      drifting: 'Drifting. Scroll to reconcile',
      reconciling: 'Reconciling',
      locked: 'Signal locked',
    },
  },
  // In the author's own words, from the About page.
  manifesto: {
    heading: 'About the author',
    statement: 'A lot of my opinions come from living with the operational consequences of the tools we build.',
    body: 'Today I focus on endpoint and identity platform architecture at enterprise scale: designing automations, dashboards, remediation workflows, and operational guardrails that make large fleets easier to manage and harder to break.',
    about: 'The longer introduction',
  },
  plane: {
    heading: 'One loop, four legs',
    lede: 'The work goes round: read the device, resolve the identity, enforce the policy, automate the fix. Each tick on a station is a field note or a tool you can open.',
    figure: 'A circuit drawn in one line through four stations: Signal, Graph, Policy and Automation, and back to Signal.',
    leg: 'Leg',
    closed: 'Loop closed',
    // `topic` is the hub whose notes are the station's ticks.
    steps: [
      {
        title: 'Signal',
        scope: 'Device queries and telemetry',
        detail: 'Find out what your devices run, with KQL device queries and app inventory.',
        topic: 'device-management',
      },
      {
        title: 'Graph',
        scope: 'Entra identity and Microsoft Graph',
        detail: 'Give each script the smallest permission, then batch the requests.',
        topic: 'powershell',
      },
      {
        title: 'Policy',
        scope: 'Compliance and Conditional Access',
        detail: 'Follow one device from a failed compliance check to a blocked sign-in.',
        topic: 'intune',
      },
      {
        title: 'Automation',
        scope: 'PowerShell modules and local AI agents',
        detail: 'Turn the script into a module, and the repeated work into a tool.',
        topic: 'career',
        projects: true,
      },
    ],
    projects: { label: 'Projects', to: '/projects' },
  },
  instruments: {
    heading: 'Instruments',
    lede: 'Tools I built because the work kept asking for them.',
    all: (count: number) => `All ${count} projects`,
    // Live projects, by the name each has in projects.ts, in this order.
    names: ['Intune Hydration Kit', 'Tenant Graph', 'PSIndex', 'Endpoint Jobs', 'NukeTune', 'Microsoft MVP Agent'],
  },
  notes: { heading: 'Field notes' },
} as const

export const planeSteps = landing.plane.steps.map((step) => ({ ...step, to: topicPath(step.topic) }))
