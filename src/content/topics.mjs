/*
  The wording of the topic hubs at /topics/<slug> (SEO-3). Which hubs exist,
  and which posts each lists, comes from the posts' categories and tags
  (src/lib/topics.mjs); this file only names hubs and introduces them.

  Every hub a search engine indexes (a category, or a tag on at least three
  posts) has an entry below. Each one shows a plain placeholder intro until
  it has an `intro` of its own.
*/
export const topicCopy = {
  // TODO(jorge): intro for the Intune hub (two or three sentences).
  intune: {},
  // TODO(jorge): intro for the PowerShell & Graph hub.
  powershell: {},
  // TODO(jorge): intro for the Career & AI hub.
  career: {},
  // TODO(jorge): intro for the AI tag hub.
  ai: { label: 'AI' },
  // TODO(jorge): intro for the Automation tag hub.
  automation: { label: 'Automation' },
  // TODO(jorge): intro for the Autopilot tag hub.
  autopilot: { label: 'Autopilot' },
  // TODO(jorge): intro for the BitLocker tag hub.
  bitlocker: { label: 'BitLocker' },
  // TODO(jorge): intro for the Device management tag hub.
  'device-management': { label: 'Device management' },
  // TODO(jorge): intro for the Endpoint management tag hub.
  'endpoint-management': { label: 'Endpoint management' },
  // TODO(jorge): intro for the Entra ID tag hub.
  'entra-id': { label: 'Entra ID' },
  // TODO(jorge): intro for the Growth tag hub.
  growth: { label: 'Growth' },
  // TODO(jorge): intro for the Microsoft Graph tag hub.
  'microsoft-graph': { label: 'Microsoft Graph' },
  // TODO(jorge): intro for the Scripting tag hub.
  scripting: { label: 'Scripting' },
  // TODO(jorge): intro for the Security tag hub.
  security: { label: 'Security' },
  // TODO(jorge): intro for the Tutorials tag hub.
  tutorial: { label: 'Tutorials' },
  // TODO(jorge): intro for the Windows tag hub.
  windows: { label: 'Windows' },
}

// TODO(jorge): intro for /topics, the page listing every hub (CRO-4).
export const topicsIntro = 'Every field note, by category and by keyword.'

// TODO(jorge): the placeholder intro every hub shows until its entry above
// has an `intro`; smaller tag hubs (not indexed) keep it.
export function placeholderIntro({ kind, label, posts }) {
  const count = posts.length === 1 ? 'One post so far.' : `${posts.length} posts so far.`
  return `Every field note ${kind === 'category' ? 'filed under' : 'tagged'} ${label}, newest first. ${count}`
}
