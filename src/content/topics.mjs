/*
  The wording of the topic hubs at /topics/<slug> (SEO-3). Which hubs exist,
  and which posts each lists, comes from the posts' categories and tags
  (src/lib/topics.mjs); this file only names hubs and introduces them.

  Every hub a search engine indexes (a category, or a tag on at least three
  posts) has an entry below with an `intro` of its own. Any other hub shows
  the placeholder intro at the end of this file.
*/
export const topicCopy = {
  intune: {
    intro: 'Intune assignments, filters, compliance, Remediations, and Autopilot, plus the gotchas every admin learns eventually. Most notes include the PowerShell or Graph script behind them.',
  },
  powershell: {
    intro: 'Make try/catch catch native command failures, turn a script into a module, and batch Graph requests to cut export times by up to 88%. My PowerShell Summit 2026 recap is here too.',
  },
  career: {
    intro: 'Career essays and the AI tools I use. Read about imposter syndrome and making yourself obsolete, or see how I build with coding agents and run the GitHub Copilot CLI on other models.',
  },
  ai: {
    label: 'AI',
    intro: 'What AI changes for people who automate: coding agents inside the repo, and repeatable IT work that gets cheaper. My PowerShell Summit 2026 recap covers how Jeffrey Snover framed the shift.',
  },
  automation: {
    label: 'Automation',
    intro: 'Scripts that replace manual admin work: sync ABM and VPP tokens, back up Jamf Pro, and bootstrap an Intune tenant in one command. Also the career case for automating your own repeated work.',
  },
  autopilot: {
    label: 'Autopilot',
    intro: 'Windows Autopilot, during and after provisioning. Shrink the OOBE critical path to cut device preparation time, then add a BitLocker startup PIN once the user reaches the desktop.',
  },
  bitlocker: {
    label: 'BitLocker',
    intro: 'BitLocker on Intune-managed Windows devices. Ask for a startup PIN after Autopilot, check it with custom compliance, and export recovery keys before you delete stale devices.',
  },
  'device-management': {
    label: 'Device management',
    intro: 'Find out what your devices run with KQL device queries and app inventory, then target them with filters by manufacturer, model, or OS version. Plus the Intune behaviors that surprise admins most often.',
  },
  'endpoint-management': {
    label: 'Endpoint management',
    intro: 'Endpoint management as an engineering discipline: schedule rollouts and check the results, and save BitLocker recovery keys before deleting stale devices. Plus my MMSMOA 2026 recap and why I built Endpoint Jobs.',
  },
  'entra-id': {
    label: 'Entra ID',
    intro: 'Entra ID where it meets Intune: dynamic device groups by model, device groups synced from user groups, and Conditional Access driven by compliance. The permissions note compares delegated and application access in Graph.',
  },
  growth: {
    label: 'Growth',
    intro: "Grow as an engineer by handing off yesterday's work so you are free for tomorrow's problems. Treat imposter syndrome as a sign that you care, and verify everything AI produces.",
  },
  'microsoft-graph': {
    label: 'Microsoft Graph',
    intro: 'Microsoft Graph calls for Intune and Entra work: export BitLocker recovery keys, build and sync device groups, and bootstrap a tenant. Also how to choose between delegated and application permissions, and why it matters.',
  },
  scripting: {
    label: 'Scripting',
    intro: 'Reusable PowerShell for endpoint work: a Remediation template with predictable exit codes, and application detection across 32-bit, 64-bit, and user installs. Plus a way to find legacy WMI calls before they break.',
  },
  security: {
    label: 'Security',
    intro: 'Give each Graph script the least-privileged permission, and know that enrollment restrictions are not a security boundary. My MMSMOA 2026 recap argues endpoint engineering is security engineering now.',
  },
  tutorial: {
    label: 'Tutorials',
    intro: 'Step-by-step setups for Intune app inventory and a BitLocker startup PIN after Autopilot. Also walkthroughs of Intune filter rules, 20 Graph PowerShell cmdlets, and the .NET methods I use most.',
  },
  windows: {
    label: 'Windows',
    intro: 'Manage Windows devices with Intune and PowerShell: remind users to reboot, allow-list VS Code extensions, and require a BitLocker startup PIN. Plus a registry search for uninstall keys.',
  },
}

// The intro of /topics, the page listing every hub (CRO-4).
export const topicsIntro =
  'Every field note, by category and by keyword. A keyword collects the notes on one subject, such as Autopilot or Microsoft Graph, wherever they are filed.'

// The intro of a hub with no `intro` above: the smaller tag hubs, which are
// not indexed, and any new hub until it has one.
export function placeholderIntro({ kind, label, posts }) {
  const count = posts.length === 1 ? 'One field note is' : `${posts.length} field notes are`
  return `${count} ${kind === 'category' ? 'filed under' : 'tagged'} ${label} so far. The Topics page lists every category and keyword.`
}
