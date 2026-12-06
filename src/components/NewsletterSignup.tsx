import { useId, useState, type FormEvent } from 'react'
import { ControlButton, ControlInput } from './Controls'

type NewsletterSurface = 'panel' | 'inline' | 'compact'
type SubmitStatus = 'idle' | 'submitting' | 'success' | 'error'

interface NewsletterSignupProps {
  surface?: NewsletterSurface
  onSuccess?: () => void
}

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

// What a subscriber gets (CRO-3), in the words this form used to say it.
const expectations = 'No spam. Just new posts when they ship.'

export default function NewsletterSignup({
  surface = 'panel',
  onSuccess,
}: NewsletterSignupProps) {
  const emailId = useId()
  const messageId = useId()
  const honeypotId = useId()
  const noteId = useId()
  const [email, setEmail] = useState('')
  const [status, setStatus] = useState<SubmitStatus>('idle')
  const [message, setMessage] = useState('')
  const isSubmitting = status === 'submitting'
  const isPanel = surface === 'panel'
  const isCompact = surface === 'compact'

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

  // The form is in the built page before its handler is. `dialog` makes a
  // submit without the handler do nothing, where the default would load the
  // page again with the address in its URL.
  const form = (
    <form className="newsletter-signup__form" method="dialog" onSubmit={handleSubmit}>
      <div className="newsletter-signup__field">
        <label htmlFor={emailId}>Email address</label>
        <div className="newsletter-signup__controls">
          <ControlInput
            id={emailId}
            name="email"
            type="email"
            value={email}
            onValueChange={setEmail}
            placeholder="you@example.com"
            autoComplete="email"
            aria-describedby={`${noteId} ${messageId}`}
            readOnly={isSubmitting}
            required
          />
          <ControlButton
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
  )

  // Near the top of a long post: one line and the form, with no heading of
  // its own, so it adds nothing to the article's outline.
  if (isCompact) {
    return (
      <div className="newsletter-signup newsletter-signup--compact">
        <p id={noteId} className="newsletter-signup__note">
          <strong>Get new field notes.</strong>{` ${expectations}`}
        </p>
        {form}
      </div>
    )
  }

  return (
    <section
      className={`newsletter-signup newsletter-signup--${surface}${isPanel ? ' glass-panel liquid-glass-surface' : ''}`}
      aria-labelledby={`${emailId}-heading`}
    >
      <div className="newsletter-signup__content">
        <h2 id={`${emailId}-heading`}>Get new field notes</h2>
        <p id={noteId} className="newsletter-signup__note">{expectations}</p>
      </div>
      {form}
    </section>
  )
}
