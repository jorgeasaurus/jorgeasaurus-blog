import { useEffect, useRef, useState } from 'react'
import { IconCheck, IconLink, IconUp } from './Icons'
import { copyText } from '../lib/copyText'
import { useGlisseControls } from '../lib/glisse'
import { ControlButton } from './Controls'

interface ArticleActionsProps {
  showCopy?: boolean
  showBackToTop?: boolean
}

export default function ArticleActions({ showCopy = true, showBackToTop = false }: ArticleActionsProps) {
  const [copied, setCopied] = useState(false)
  const timer = useRef(0)
  const groupRef = useRef<HTMLDivElement>(null)
  const glisse = useGlisseControls(groupRef)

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
    <div ref={groupRef} className="article-actions" role="group" aria-label="Article actions" data-theme="dark" data-glisse-refraction="off">
      {showCopy && (
        <ControlButton
          glisse={glisse}
          className="article-action"
          aria-label="Copy link"
          icon={copied ? <IconCheck /> : <IconLink />}
          onClick={() => { void copyLink() }}
        >
          <span>{copied ? 'Copied' : 'Copy link'}</span>
        </ControlButton>
      )}
      {showBackToTop && (
        <ControlButton glisse={glisse} className="article-action" icon={<IconUp />} onClick={backToTop}>
          <span>Back to top</span>
        </ControlButton>
      )}
      <span className="visually-hidden" aria-live="polite">{copied ? 'Copied' : ''}</span>
    </div>
  )
}
