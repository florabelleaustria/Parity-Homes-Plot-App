import { cn } from '@/lib/utils'

interface LogoProps {
  size?: number
  className?: string
  /** Wordmark next to the mark; false shows the mark alone. */
  showText?: boolean
  /** The small 'Site Survey' label after the wordmark (off in tight headers). */
  sub?: boolean
  /** 'light' flips the ink to cream for charcoal backgrounds. */
  tone?: 'dark' | 'light'
}

/**
 * Parity Site Survey — the PARITY wordmark (display face, wide tracking) with a
 * small "Site Survey" product label. Without text it falls back to the mark: a
 * forest tile holding a cream rowhouse elevation (cornice line over two windows
 * and a door). `tone="light"` is for charcoal surfaces.
 */
export function Logo({ size = 32, className, showText = true, sub = true, tone = 'dark' }: LogoProps) {
  const ink = tone === 'light' ? '#F2EBE3' : '#333333'
  const subInk = tone === 'light' ? '#9EAA8A' : '#4D5641'
  if (!showText) return <LogoMark size={size} className={className} />
  return (
    <div className={cn('flex items-baseline gap-2.5 select-none whitespace-nowrap', className)} style={{ lineHeight: 1 }}>
      <span style={{ fontFamily: 'var(--font-display)', fontWeight: 600, fontSize: size * 0.78, letterSpacing: '0.14em', color: ink }}>
        PARITY
      </span>
      {sub && <span style={{ fontFamily: 'var(--font-display)', fontWeight: 500, fontSize: Math.max(size * 0.36, 9.5), letterSpacing: '0.16em', color: subInk, textTransform: 'uppercase' }}>
        Site Survey
      </span>}
    </div>
  )
}

/** The square app mark — also used for the favicon and home-screen icon. */
export function LogoMark({ size = 32, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={className} aria-hidden>
      <rect width="32" height="32" rx="8" fill="#4D5641" />
      {/* Rowhouse elevation: cornice line, facade, door + two windows */}
      <path d="M8 11.5 H24" stroke="#F2EBE3" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M9.5 11.5 V24.5 H22.5 V11.5" stroke="#F2EBE3" strokeWidth="1.8" strokeLinejoin="round" />
      <rect x="11.6" y="14" width="3" height="3.4" rx="0.4" fill="#9EAA8A" />
      <rect x="17.4" y="14" width="3" height="3.4" rx="0.4" fill="#9EAA8A" />
      <path d="M14 24.5 V20.3 H18 V24.5" stroke="#E99F23" strokeWidth="1.6" strokeLinejoin="round" />
    </svg>
  )
}
