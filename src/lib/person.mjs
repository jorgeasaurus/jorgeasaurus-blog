// The site's author, described once. The About page, the article byline and
// bio card, and the Person node in every page's structured data (SCH-1) all
// read from here, so the visible name and the schema name cannot drift.
// Every value is taken from the About page or from links the site already
// carries; nothing here is new copy.
export const person = {
  name: 'Jorge Suarez',
  alternateName: 'Jorgeasaurus',
  // The byline's credential. The About page states it and links the profile.
  credential: 'Microsoft MVP',
  credentialUrl: 'https://mvp.microsoft.com/en-US/MVP/profile/79a79af0-1218-4504-b4ee-082ae4ff75f6',
  // First role named in the About page's opening line.
  jobTitle: 'Client platforms engineer',
  // The About page's opening line.
  description:
    'Client platforms engineer, Microsoft MVP, and automation builder focused on PowerShell, Microsoft Graph, Intune, and durable endpoint systems.',
  // The About page's description of this site, shown in the article bio card.
  siteNote:
    'This site is my field notebook: scripts, architecture notes, implementation lessons, and the occasional hard-earned opinion from endpoint and automation work.',
  path: '/about',
  image: { src: '/images/me.jpeg', width: 400, height: 400 },
  knowsAbout: ['PowerShell', 'Microsoft Intune', 'Microsoft Graph', 'Endpoint management'],
  profiles: {
    github: 'https://github.com/jorgeasaurus',
    linkedin: 'https://www.linkedin.com/in/jorgeasaurus/',
    youtube: 'https://www.youtube.com/@jorgeasaurus',
  },
  // TODO(jorge): the audit asks for an X profile in sameAs. The site names the
  // handle @jorgeasaurus in its twitter:site tag but links no X profile, so
  // none is listed. Add the profile URL here if it should be.
}

export const personSameAs = [
  person.profiles.github,
  person.profiles.linkedin,
  person.profiles.youtube,
  person.credentialUrl,
]
