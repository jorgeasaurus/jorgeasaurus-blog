import SocialIcon from './SocialIcon'
import { ControlLink } from './Controls'
import { youtubeChannel, youtubeHandle, youtubeLinkFrom } from '../lib/youtube.mjs'

interface YouTubeLinksProps {
  slug: string
  video?: string
}

/*
  Where a post sends its reader on YouTube (CRO-2), at the end of the
  article: the post's own walkthrough when it has one, and the channel. Each
  link is tagged with the post it was followed from (src/lib/youtube.mjs).
*/
export default function YouTubeLinks({ slug, video }: YouTubeLinksProps) {
  return (
    <div className="youtube-links">
      {video && (
        <ControlLink
          className="youtube-links__link"
          href={youtubeLinkFrom(slug, video)}
          target="_blank"
          rel="noopener noreferrer"
          icon={<SocialIcon name="youtube" />}
        >
          Watch the walkthrough
        </ControlLink>
      )}
      <ControlLink
        className="youtube-links__link"
        href={youtubeLinkFrom(slug, youtubeChannel)}
        target="_blank"
        rel="noopener noreferrer"
        icon={<SocialIcon name="youtube" />}
      >
        {`Subscribe on YouTube ${youtubeHandle}`}
      </ControlLink>
    </div>
  )
}
