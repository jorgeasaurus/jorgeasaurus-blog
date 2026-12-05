import { useId, useRef, useState, type FormEvent } from 'react'
import { useGlisseControls } from '../lib/glisse'
import { ControlButton, ControlInput } from './Controls'

type NewsletterSurface = 'panel' | 'inline'
type SubmitStatus = 'idle' | 'submitting' | 'success' | 'error'

interface NewsletterSignupProps {
  surface?: NewsletterSurface
  onSuccess?: () => void
}

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export default function NewsletterSignup({
  surface = 'panel',
  onSuccess,
}: NewsletterSignupProps) {
  const emailId = useId()
  const messageId = useId()
  const honeypotId = useId()
  const [email, setEmail] = useState('')
  const [status, setStatus] = useState<SubmitStatus>('idle')
  const [message, setMessage] = useState('')
  const isSubmitting = status === 'submitting'
  const isPanel = surface === 'panel'
  const formRef = useRef<HTMLFormElement>(null)
  const glisse = useGlisseControls(formRef)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (isSubmitting) return

    const formData = new FormData(event.currentTarget)
    const website = String(formData.get('website') ?? '').trim()
    const normalizedEmail = email.trim().toLowerCase()

    if (!emailPattern.test(normalizedEmail)) {
      setStatus('error')
      setMessage('Enter a valid email address.')
      return
    }

    setStatus('submitting')
    setMessage('Joining the list...')

    try {
      const response = await fetch('/api/subscribe', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          email: normalizedEmail,
          website,
        }),
      })
      const result = await response.json().catch(() => null)
      const responseMessage =
        typeof result?.message === 'string'
          ? result.message
          : response.ok
            ? "You're on the list."
            : 'Newsletter signup failed. Try again in a bit.'

      if (!response.ok) {
        throw new Error(responseMessage)
      }

      setEmail('')
      setStatus('success')
      setMessage(responseMessage)
      onSuccess?.()
    } catch (error) {
      setStatus('error')
      setMessage(
        error instanceof Error
          ? error.message
          : 'Newsletter signup failed. Try again in a bit.'
      )
    }
  }

  return (
    <section
      className={`newsletter-signup newsletter-signup--${surface}${isPanel ? ' glass-panel liquid-glass-surface' : ''}`}
      aria-labelledby={`${emailId}-heading`}
    >
      <div className="newsletter-signup__content">
        <h2 id={`${emailId}-heading`}>Get new field notes</h2>
      </div>
      <form ref={formRef} className="newsletter-signup__form" data-theme="dark" data-glisse-refraction="off" onSubmit={handleSubmit}>
        <div className="newsletter-signup__field">
          <label htmlFor={emailId}>Email address</label>
          <div className="newsletter-signup__controls">
            <ControlInput
              glisse={glisse}
              id={emailId}
              name="email"
              type="email"
              value={email}
              onValueChange={setEmail}
              placeholder="you@example.com"
              autoComplete="email"
              aria-describedby={messageId}
              readOnly={isSubmitting}
              required
            />
            <ControlButton
              glisse={glisse}
              className="newsletter-signup__submit"
              type="submit"
              variant="filled"
              loading={isSubmitting}
            >
              {isSubmitting ? 'Joining...' : 'Notify me'}
            </ControlButton>
          </div>
        </div>
        <label className="newsletter-signup__trap" htmlFor={honeypotId}>
          Website
        </label>
        <input
          className="newsletter-signup__trap"
          id={honeypotId}
          name="website"
          type="text"
          tabIndex={-1}
          autoComplete="off"
        />
        <p
          id={messageId}
          className={`newsletter-signup__message newsletter-signup__message--${status}${message ? '' : ' visually-hidden'}`}
          role="status"
          aria-live="polite"
        >
          {message}
        </p>
      </form>
    </section>
  )
}
