# Jorgeasaurus Blog

Personal field-notes site for PowerShell, endpoint management, Microsoft Graph, automation, and practical engineering notes.

Live site: [Jorgeasaur.us](https://www.jorgeasaur.us)

![Jorgeasaurus blog homepage](./WebPage.png)

## Stack

- React
- Vite
- TypeScript
- MDX
- React Router
- Vercel Analytics
- Vercel Functions
- Resend

## Local Development

Install dependencies:

```bash
npm install
```

Start the dev server:

```bash
npm run dev
```

Build for production:

```bash
npm run build
```

Preview the production build:

```bash
npm run preview
```

Run the Vercel function locally:

```bash
vercel dev
```

## Production Domain

Use `https://www.jorgeasaur.us` for canonical URLs. Vercel → Project Settings → Domains is configured to redirect `jorgeasaur.us` to `www.jorgeasaur.us` with **308 Permanent Redirect**; preserve this setting, which is managed outside Git.

After deploying, verify the apex redirects preserve paths/query strings and the final page canonical uses `www`.

## Newsletter

Required env vars in Vercel and GitHub Actions repository secrets:

- `RESEND_API_KEY`
- `NEWSLETTER_SEGMENT_ID`
- `NEWSLETTER_FROM`

The signup form posts to `/api/subscribe`. Subscribers are added to `NEWSLETTER_SEGMENT_ID`; count them with `npm run newsletter:count` or `npm run newsletter:count -- --json`.

Newsletter emails use Resend Broadcasts, not Resend transactional Templates. The reusable broadcast template lives in `scripts/lib/newsletter-template.mjs`.

After a post is deployed to production:

```bash
npm run newsletter:latest
npm run newsletter:latest -- --draft --slug post-slug
npm run newsletter:latest -- --send --yes --slug post-slug
```

Dry-run first, create a Resend draft for review, then send explicitly. Omit `--slug` only when the newest post is definitely the one being announced.

Create or update the Resend Template for ad hoc messages:

```bash
npm run newsletter:template:adhoc
npm run newsletter:template:adhoc -- --publish --yes
```

The template alias is `newsletter-adhoc`. It includes `SUBJECT`, `PREHEADER`, `EYEBROW`, `TITLE`, `BODY_HTML`, `BODY_TEXT`, `CTA_LABEL`, and `CTA_URL` variables. Default mode is a dry run; `--yes` creates or updates the template, and `--publish` publishes it.

GitHub Actions uses the same three values as repository secrets. On pushes to `main`, `.github/workflows/newsletter-draft.yml` uses `scripts/resolve-newsletter-draft.mjs` and creates a draft only when the diff adds exactly one post slug; edits or ambiguous pushes should use `workflow_dispatch` with a slug. It waits for `https://www.jorgeasaur.us/<slug>`, creates a Resend Broadcast draft, then tags `newsletter-draft/<slug>` to avoid duplicate drafts. Send the draft manually from Resend Broadcasts.

## Visit Counter

The footer shows a site-wide visit counter backed by `/api/visits` and Upstash Redis (or Vercel KV). Connect an Upstash Redis database to the Vercel project via **Storage → Marketplace → Upstash Redis** (which injects `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`, or `KV_REST_API_URL` and `KV_REST_API_TOKEN`). Optional: set `VISITS_COUNTER_KEY` (defaults to `visits:total`). When those variables are not set, `/api/visits` returns `{ count: null, configured: false }` and the footer omits the counter cleanly.

## Project Structure

- `src/content/` contains post metadata, MDX posts, and post image mappings.
- `src/pages/` contains the home, about, and post routes.
- `src/components/` contains shared UI components.
- `src/styles/` contains the global and app-level styling.
- `public/images/` contains site and post assets. Post images are authored as PNG, JPEG, or GIF; `npm run build` (or `npm run optimize:images`) writes the WebP copy each article serves next to it. Commit the generated files together with `scripts/image-manifest.json`.
- `public/images/social-card.png` and `public/images/og/` are the link-preview cards: the same field, held still, with the site's name or a post's title. `npm run og:cards` draws them in Chrome; commit them together with `scripts/og-card-manifest.json`.

## Notes

The site is designed around a Swiss neo-grotesque editorial poster aesthetic: crisp white archival paper (`#ffffff`) with monochromatic Forest Green ink (`#165b37`), thick-stroked stadium pill stamps, a kinetic concentric ring emblem, a subtle pointer-reactive Bayer-dithered ASCII field contained inside the listing hero band (with a pause/play toggle in the top bar), and an inverted deep forest dark mode toggled from the top bar. The link-preview cards (`public/images/social-card.png` and `public/images/og/`) and `/social-card` share the same poster identity. It includes responsive mobile layouts, article hero media, and reduced-motion/high-contrast fallbacks.
