interface IconProps {
  className?: string
}

function StrokeIcon({ className = 'icon', children }: IconProps & { children: React.ReactNode }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children}
    </svg>
  )
}

export function IconCopy({ className }: IconProps) {
  return (
    <StrokeIcon className={className}>
      <rect x="9" y="9" width="11" height="11" rx="2" />
      <path d="M5 15V6.5A1.5 1.5 0 0 1 6.5 5H15" />
    </StrokeIcon>
  )
}

export function IconCheck({ className }: IconProps) {
  return (
    <StrokeIcon className={className}>
      <path d="M5 12.5 9.2 17 19 7" />
    </StrokeIcon>
  )
}

export function IconClose({ className }: IconProps) {
  return (
    <StrokeIcon className={className}>
      <path d="M7 7l10 10M17 7 7 17" />
    </StrokeIcon>
  )
}

export function IconLink({ className }: IconProps) {
  return (
    <StrokeIcon className={className}>
      <path d="M10 13a5 5 0 0 0 7.1.1l2-2a5 5 0 0 0-7.1-7.1l-1.2 1.2" />
      <path d="M14 11a5 5 0 0 0-7.1-.1l-2 2a5 5 0 0 0 7.1 7.1l1.2-1.2" />
    </StrokeIcon>
  )
}

export function IconChevron({ className }: IconProps) {
  return (
    <StrokeIcon className={className}>
      <path d="M6 9l6 6 6-6" />
    </StrokeIcon>
  )
}

export function IconPause({ className }: IconProps) {
  return (
    <StrokeIcon className={className}>
      <path d="M9 6v12M15 6v12" />
    </StrokeIcon>
  )
}

export function IconPlay({ className }: IconProps) {
  return (
    <StrokeIcon className={className}>
      <path d="M8.5 6.2v11.6a.6.6 0 0 0 .9.5l9.2-5.8a.6.6 0 0 0 0-1L9.4 5.7a.6.6 0 0 0-.9.5Z" />
    </StrokeIcon>
  )
}

export function IconSearch({ className }: IconProps) {
  return (
    <StrokeIcon className={className}>
      <circle cx="10.5" cy="10.5" r="6" />
      <path d="m15 15 5 5" />
    </StrokeIcon>
  )
}

export function IconSun({ className }: IconProps) {
  return (
    <StrokeIcon className={className}>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2.5v2.5M12 19v2.5M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M2.5 12H5M19 12h2.5M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8" />
    </StrokeIcon>
  )
}

export function IconMoon({ className }: IconProps) {
  return (
    <StrokeIcon className={className}>
      <path d="M20 14.5A8 8 0 0 1 9.5 4 7.5 7.5 0 1 0 20 14.5Z" />
    </StrokeIcon>
  )
}

export function IconArrowDown({ className }: IconProps) {
  return (
    <StrokeIcon className={className}>
      <path d="M12 5v14M6 13l6 6 6-6" />
    </StrokeIcon>
  )
}

export function IconArrowOut({ className }: IconProps) {
  return (
    <StrokeIcon className={className}>
      <path d="M7 17 17 7M8.5 7H17v8.5" />
    </StrokeIcon>
  )
}
