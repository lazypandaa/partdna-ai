/** DNA helix inside a gear ring. Same artwork as public/favicon.svg. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} role="img" aria-label="PartDNA AI">
      <defs>
        <linearGradient id="partdna-mark" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="var(--primary)" />
          <stop offset="1" stopColor="var(--cyan)" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="14" fill="url(#partdna-mark)" />
      <circle
        cx="32"
        cy="32"
        r="21"
        fill="none"
        stroke="var(--primary-foreground)"
        strokeOpacity=".55"
        strokeWidth="6"
        strokeDasharray="6.6 4.4"
      />
      <g fill="none" stroke="var(--primary-foreground)" strokeWidth="3.6" strokeLinecap="round">
        <path d="M25 18c0 7 14 7 14 14s-14 7-14 14" />
        <path d="M39 18c0 7-14 7-14 14s14 7 14 14" />
      </g>
    </svg>
  );
}
