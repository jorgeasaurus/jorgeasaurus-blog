import {
  type ButtonHTMLAttributes,
  type CSSProperties,
  type InputHTMLAttributes,
  type MouseEvent,
  type ReactNode,
  type SelectHTMLAttributes,
} from 'react'
import type { GlisseModule } from '../lib/glisse'

/*
  The reader's controls: Glisse's Button, Select and Input once the library
  has loaded (see useGlisseControls in src/lib/glisse.ts), and until then, or
  if it never loads, the same native element drawn to Glisse's geometry in
  App.css (`.control`, `.keyword-select`, `.email-field`). Both carry the same
  classes, names, state and handlers, so the page reads, filters and submits
  the same either way, and nothing moves when one is traded for the other.
  Every control is Glisse's 40px `lg` size; App.css widens its pointer target
  to 44px without touching its height.
*/

type Size = 'lg'

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  glisse: GlisseModule | null
  icon?: ReactNode
  variant?: 'glass' | 'filled'
  tint?: string
  loading?: boolean
}

export function ControlButton({
  glisse,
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
  if (glisse) {
    const { Button } = glisse
    return (
      <Button
        {...props}
        type={type}
        className={classes}
        size={size}
        icon={icon}
        variant={variant}
        tint={tint}
        loading={loading}
        onClick={onClick}
      >
        {children}
      </Button>
    )
  }
  return (
    <button
      {...props}
      type={type}
      className={classes}
      data-size={size}
      data-icon={icon == null ? undefined : children == null ? 'only' : ''}
      data-variant={variant === 'glass' ? undefined : variant}
      data-tint={tint ? '' : undefined}
      style={tint ? ({ ...props.style, '--lg-tint': tint } as CSSProperties) : props.style}
      data-loading={loading ? '' : undefined}
      aria-busy={loading || undefined}
      aria-disabled={loading || undefined}
      // Busy, it keeps its focus and takes no presses, as Glisse's does.
      onClick={loading ? (event) => event.preventDefault() : onClick}
    >
      {icon}
      {children}
    </button>
  )
}

interface SelectItem {
  value: string
  label: string
}

interface SelectProps extends Omit<SelectHTMLAttributes<HTMLSelectElement>, 'value' | 'defaultValue' | 'onChange' | 'multiple' | 'size'> {
  glisse: GlisseModule | null
  items: SelectItem[]
  value: string
  onValueChange: (value: string) => void
}

/* Glisse's pop-up button chevron, drawn the same before it loads. */
function Chevron() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path d="m5 6.5 3-3 3 3M5 9.5l3 3 3-3" />
    </svg>
  )
}

export function ControlSelect({ glisse, items, value, onValueChange, className, ...props }: SelectProps) {
  const classes = `keyword-select${className ? ` ${className}` : ''}`
  if (glisse) {
    const { Select } = glisse
    return <Select {...props} className={classes} size="lg" items={items} value={value} onValueChange={onValueChange} />
  }
  return (
    <span className={classes} data-size="lg">
      <select {...props} value={value} onChange={(event) => onValueChange(event.target.value)}>
        {items.map((item) => (
          <option key={item.value} value={item.value}>{item.label}</option>
        ))}
      </select>
      <Chevron />
    </span>
  )
}

interface InputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'defaultValue' | 'onChange' | 'size'> {
  glisse: GlisseModule | null
  value: string
  onValueChange: (value: string) => void
}

export function ControlInput({ glisse, value, onValueChange, className, ...props }: InputProps) {
  const classes = `email-field${className ? ` ${className}` : ''}`
  if (glisse) {
    const { Input } = glisse
    return <Input {...props} className={classes} size="lg" value={value} onValueChange={onValueChange} />
  }
  // A press on the field's edge, or its widened pointer target, is a press
  // on the field, as on Glisse's.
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
