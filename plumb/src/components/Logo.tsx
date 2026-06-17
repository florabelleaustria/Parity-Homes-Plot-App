import { cn } from '@/lib/utils'

interface LogoProps {
  size?: number
  className?: string
  showText?: boolean
  /** 'light' flips the ink to white for dark-teal backgrounds. */
  tone?: 'dark' | 'light'
}

/**
 * Plot — surveyor's mark logo.
 * Square corner brackets (a crop / plot mark) with a cyan centre dot.
 * `tone="light"` flips the ink to white for use on dark-teal surfaces.
 */
export function Logo({ size = 32, className, showText = true, tone = 'dark' }: LogoProps) {
  const ink = tone === 'light' ? '#FFFFFF' : '#103A38'
  const dot = tone === 'light' ? '#64C8C2' : '#0E8C87'
  const text = tone === 'light' ? '#FFFFFF' : '#103A38'
  return (
    <div className={cn('flex items-center gap-2', className)}>
      <svg width={size} height={size} viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
        {/* Top-left bracket */}
        <path d="M5 10 L5 5 L10 5" stroke={ink} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        {/* Top-right bracket */}
        <path d="M22 5 L27 5 L27 10" stroke={ink} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        {/* Bottom-left bracket */}
        <path d="M5 22 L5 27 L10 27" stroke={ink} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        {/* Bottom-right bracket */}
        <path d="M22 27 L27 27 L27 22" stroke={ink} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        {/* Centre target — cyan dot */}
        <circle cx="16" cy="16" r="3" fill={dot} />
        {/* Crosshair lines */}
        <line x1="16" y1="11" x2="16" y2="13" stroke={ink} strokeWidth="1.5" strokeLinecap="round" />
        <line x1="16" y1="19" x2="16" y2="21" stroke={ink} strokeWidth="1.5" strokeLinecap="round" />
        <line x1="11" y1="16" x2="13" y2="16" stroke={ink} strokeWidth="1.5" strokeLinecap="round" />
        <line x1="19" y1="16" x2="21" y2="16" stroke={ink} strokeWidth="1.5" strokeLinecap="round" />
      </svg>
      {showText && (
        <span style={{ fontWeight: 700, fontSize: size * 0.62, letterSpacing: '-0.02em', color: text }}>
          Plot
        </span>
      )}
    </div>
  )
}
