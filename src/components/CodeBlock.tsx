import { Children, isValidElement, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useOverflowsX } from '../lib/useOverflowsX'
import { IconCheck, IconCopy } from './Icons'
import { copyText } from '../lib/copyText'

const languageLabels: Record<string, string> = {
  powershell: 'PowerShell',
  ps1: 'PowerShell',
  pwsh: 'PowerShell',
  json: 'JSON',
  bash: 'Bash',
  sh: 'Bash',
  shell: 'Bash',
  zsh: 'Bash',
  typescript: 'TypeScript',
  ts: 'TypeScript',
  tsx: 'TypeScript',
  javascript: 'JavaScript',
  js: 'JavaScript',
  jsx: 'JavaScript',
  kql: 'KQL',
  kusto: 'KQL',
  xml: 'XML',
  html: 'XML',
  css: 'CSS',
  text: 'Text',
  plaintext: 'Text',
  txt: 'Text',
}

function languageFromChildren(children: React.ReactNode) {
  for (const node of Children.toArray(children)) {
    if (!isValidElement<{ className?: string }>(node)) continue
    const match = /(?:^|\s)language-([\w-]+)/.exec(node.props.className ?? '')
    if (!match) continue
    const key = match[1].toLowerCase()
    return languageLabels[key] ?? 'Code'
  }
  return 'Code'
}

export default function CodeBlock({ children }: { children?: React.ReactNode }) {
  const preRef = useRef<HTMLPreElement>(null)
  const bodyRef = useRef<HTMLDivElement>(null)
  const [copied, setCopied] = useState(false)
  const timer = useRef(0)
  const language = languageFromChildren(children)

  // A block wider than its well scrolls sideways; it takes focus then, so a
  // keyboard can scroll it too.
  const scrollable = useOverflowsX(preRef)

  useLayoutEffect(() => {
    const pre = preRef.current
    const body = bodyRef.current
    if (!pre || !body) return
    let active = true
    const sync = () => {
      if (!active) return
      const overflows = pre.scrollWidth > pre.clientWidth + 1
      body.toggleAttribute('data-overflow-left', overflows && pre.scrollLeft > 1)
      body.toggleAttribute('data-overflow-right', overflows && pre.scrollLeft + pre.clientWidth < pre.scrollWidth - 1)
    }
    sync()
    pre.addEventListener('scroll', sync, { passive: true })
    const fonts = document.fonts
    fonts?.addEventListener?.('loadingdone', sync)
    void fonts?.ready.then(sync)
    const observer = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(sync)
    observer?.observe(pre)
    return () => {
      active = false
      pre.removeEventListener('scroll', sync)
      fonts?.removeEventListener?.('loadingdone', sync)
      observer?.disconnect()
    }
  }, [scrollable])

  useEffect(() => () => window.clearTimeout(timer.current), [])

  async function copyCode() {
    const value = preRef.current?.innerText ?? ''
    if (!value || !(await copyText(value))) return
    setCopied(true)
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div className="code-block" data-scrollable={scrollable ? '' : undefined}>
      <div className="code-block__header">
        <span className="code-block__language">{language}</span>
        <button
          className="code-block__copy"
          type="button"
          aria-label="Copy code to clipboard"
          onClick={() => { void copyCode() }}
        >
          {copied ? <IconCheck /> : <IconCopy />}
          <span>{copied ? 'Copied' : 'Copy'}</span>
        </button>
      </div>
      <div className="code-block__body" ref={bodyRef}>
        <pre
          ref={preRef}
          tabIndex={scrollable ? 0 : undefined}
          role={scrollable ? 'region' : undefined}
          aria-label={scrollable ? (language === 'Code' ? 'Code sample' : `${language} code sample`) : undefined}
        >
          {children}
        </pre>
      </div>
      <span className="visually-hidden" aria-live="polite">{copied ? 'Copied' : ''}</span>
    </div>
  )
}
