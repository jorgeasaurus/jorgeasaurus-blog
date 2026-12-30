interface BrandMarkProps {
  className?: string
}

/*
  Kinetic concentric stadium-ring emblem carrying the blog's `>` chevron.
  Drawn purely in currentColor so it renders cleanly on white paper and dark
  forest surfaces alike without opaque fills or bitmaps.
*/
export default function BrandMark({ className }: BrandMarkProps) {
  return (
    <svg
      className={className ? `brand-mark ${className}` : 'brand-mark'}
      viewBox="0 0 108 44"
      fill="none"
      aria-hidden="true"
    >
      <rect
        x="2"
        y="2"
        width="104"
        height="40"
        rx="20"
        stroke="currentColor"
        strokeWidth="3.5"
      />
      <path
        d="M 38 2 A 20 20 0 0 0 38 42"
        stroke="currentColor"
        strokeWidth="3.5"
      />
      <path
        d="M 70 2 A 20 20 0 0 1 70 42"
        stroke="currentColor"
        strokeWidth="3.5"
      />
      <circle
        cx="54"
        cy="22"
        r="20"
        stroke="currentColor"
        strokeWidth="3.5"
      />
      <path
        d="M 47.5 13 L 63.5 22 L 47.5 31 L 47.5 26.4 L 55.4 22 L 47.5 17.6 Z"
        fill="currentColor"
      />
    </svg>
  )
}
