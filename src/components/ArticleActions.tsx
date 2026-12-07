import { useEffect, useRef, useState } from 'react'
import { IconCheck, IconLink } from './Icons'
import { copyText } from '../lib/copyText'
import { ControlButton, ControlLink } from './Controls'
import SocialIcon from './SocialIcon'

interface ArticleActionsProps {
  // The post's walkthrough on YouTube, already tagged (CRO-2).
  watch?: string
}

export default function ArticleActions({ watch }: ArticleActionsProps) {
  const [copied, setCopied] = useState(false)
  const timer = useRef(0)

  useEffect(() => () => window.clearTimeout(timer.current), [])

  async function copyLink() {
    const ok = await copyText(window.location.href)
    if (!ok) return
    setCopied(true)
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div className="article-actions" role="group" aria-label="Article actions">
      {watch && (
        <ControlLink
          className="article-action"
          href={watch}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Watch the walkthrough on YouTube"
          icon={<SocialIcon name="youtube" />}
        >
          <span>Watch</span>
        </ControlLink>
      )}
      <ControlButton
        className="article-action"
        aria-label="Copy link"
        icon={copied ? <IconCheck /> : <IconLink />}
        onClick={() => { void copyLink() }}
      >
        <span>{copied ? 'Copied' : 'Copy link'}</span>
      </ControlButton>
      <span className="visually-hidden" aria-live="polite">{copied ? 'Copied' : ''}</span>
    </div>
  )
}
