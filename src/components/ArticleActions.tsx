import { useEffect, useRef, useState } from 'react'
import { IconCheck, IconLink, IconUp } from './Icons'
import { copyText } from '../lib/copyText'
import { ControlButton, ControlLink } from './Controls'
import SocialIcon from './SocialIcon'

interface ArticleActionsProps {
  showCopy?: boolean
  showBackToTop?: boolean
  // The post's walkthrough on YouTube, already tagged (CRO-2).
  watch?: string
}

export default function ArticleActions({ showCopy = true, showBackToTop = false, watch }: ArticleActionsProps) {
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

  function backToTop() {
    const heading = document.querySelector<HTMLElement>('.post__header h1')
    heading?.focus({ preventScroll: true })
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' })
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
      {showCopy && (
        <ControlButton
          className="article-action"
          aria-label="Copy link"
          icon={copied ? <IconCheck /> : <IconLink />}
          onClick={() => { void copyLink() }}
        >
          <span>{copied ? 'Copied' : 'Copy link'}</span>
        </ControlButton>
      )}
      {showBackToTop && (
        <ControlButton className="article-action" icon={<IconUp />} onClick={backToTop}>
          <span>Back to top</span>
        </ControlButton>
      )}
      <span className="visually-hidden" aria-live="polite">{copied ? 'Copied' : ''}</span>
    </div>
  )
}
