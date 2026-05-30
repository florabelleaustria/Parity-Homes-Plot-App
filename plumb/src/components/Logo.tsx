import { cn } from '@/lib/utils'

interface LogoProps {
  size?: number
  className?: string
  showText?: boolean
}

/**
 * Plot — surveyor's mark logo.
 * Square corner brackets (a crop / plot mark) with an amber centre dot.
 */
export function Logo({ size = 32, className, showText = true }: LogoProps) {
  return (
    <div className={cn('flex items-center gap-2', className)}>
      <svg width={size} height={size} viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
        {/* Top-left bracket */}
        <path d="M5 10 L5 5 L10 5" stroke="#2C3E50" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        {/* Top-right bracket */}
        <path d="M22 5 L27 5 L27 10" stroke="#2C3E50" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        {/* Bottom-left bracket */}
        <path d="M5 22 L5 27 L10 27" stroke="#2C3E50" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        {/* Bottom-right bracket */}
        <path d="M22 27 L27 27 L27 22" stroke="#2C3E50" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        {/* Centre target — amber dot */}
        <circle cx="16" cy="16" r="3" fill="#D4953A" />
        {/* Crosshair lines */}
        <line x1="16" y1="11" x2="16" y2="13" stroke="#2C3E50" strokeWidth="1.5" strokeLinecap="round" />
        <line x1="16" y1="19" x2="16" y2="21" stroke="#2C3E50" strokeWidth="1.5" strokeLinecap="round" />
        <line x1="11" y1="16" x2="13" y2="16" stroke="#2C3E50" strokeWidth="1.5" strokeLinecap="round" />
        <line x1="19" y1="16" x2="21" y2="16" stroke="#2C3E50" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
      {showText && (
        <span style={{ fontWeight: 700, fontSize: size * 0.62, letterSpacing: '-0.02em', color: '#1E293B' }}>
          Plot
        </span>
      )}
    </div>
  )
}
