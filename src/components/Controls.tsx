import {
  type ButtonHTMLAttributes,
  type CSSProperties,
  type InputHTMLAttributes,
  type MouseEvent,
  type ReactNode,
} from 'react'

/*
  The reader's controls: native elements drawn as glass in App.css
  (`.control`, `.email-field`). Each is 40px tall; App.css widens its
  pointer target to 44px without touching its height.
*/

type Size = 'lg'

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  icon?: ReactNode
  variant?: 'glass' | 'filled'
  tint?: string
  loading?: boolean
}

export function ControlButton({
  icon,
  variant = 'glass',
  tint,
  loading = false,
  className,
  children,
  type = 'button',
  onClick,
  ...props
}: ButtonProps) {
  const classes = `control${className ? ` ${className}` : ''}`
  const size: Size = 'lg'
  return (
    <button
      {...props}
      type={type}
      className={classes}
      data-size={size}
      data-icon={icon == null ? undefined : children == null ? 'only' : ''}
      data-variant={variant === 'glass' ? undefined : variant}
      data-tint={tint ? '' : undefined}
      style={tint ? ({ ...props.style, '--control-tint': tint } as CSSProperties) : props.style}
      data-loading={loading ? '' : undefined}
      aria-busy={loading || undefined}
      aria-disabled={loading || undefined}
      // Busy, it keeps its focus and takes no presses.
      onClick={loading ? (event) => event.preventDefault() : onClick}
    >
      {icon}
      {children}
    </button>
  )
}

interface InputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'defaultValue' | 'onChange' | 'size'> {
  value: string
  onValueChange: (value: string) => void
}

export function ControlInput({ value, onValueChange, className, ...props }: InputProps) {
  const classes = `email-field${className ? ` ${className}` : ''}`
  // A press on the field's edge, or its widened pointer target, is a press
  // on the field.
  function focusField(event: MouseEvent<HTMLDivElement>) {
    if (event.target instanceof HTMLInputElement) return
    event.preventDefault()
    event.currentTarget.querySelector('input')?.focus()
  }
  return (
    <div className={classes} data-size="lg" onMouseDown={focusField}>
      <input {...props} value={value} onChange={(event) => onValueChange(event.target.value)} />
    </div>
  )
}
