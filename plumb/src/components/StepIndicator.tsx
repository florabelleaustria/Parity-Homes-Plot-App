import { cn } from '@/lib/utils'
import type { Layout } from '@/types/survey'

// The 1st-floor drawing steps only — the setup (name/address/layout) lives in the
// "General" tab, and Final is reached after the last floor. Steps 2..10.
const F1_STEPS: { step: number; label: string }[] = [
  { step: 2, label: 'Orient' },
  { step: 3, label: 'Outline' },
  { step: 4, label: 'Front Wall' },
  { step: 5, label: 'Rear Wall' },
  { step: 6, label: 'Side' },
  { step: 7, label: 'Chimney' },
  { step: 8, label: 'Staircase' },
  { step: 9, label: 'Walls' },
  { step: 10, label: 'Height' },
]

// 2nd / 3rd floor: plan overview (6) → Side Openings (13) → Chimney … Height.
const UPPER_STEPS: { step: number; label: string }[] = [
  { step: 6, label: 'Plan' },
  { step: 13, label: 'Side' },
  { step: 7, label: 'Chimney' },
  { step: 8, label: 'Staircase' },
  { step: 9, label: 'Walls' },
  { step: 10, label: 'Height' },
]

interface StepIndicatorProps {
  currentStep: number
  layout: Layout
  /** Upper floors (2nd / 3rd) show their own, shorter step list. */
  upper?: boolean
  onStepClick?: (step: number) => void
}

export function StepIndicator({ currentStep, layout, upper = false, onStepClick }: StepIndicatorProps) {
  const STEPS = upper ? UPPER_STEPS : F1_STEPS
  // Done = before the current step in the list (upper-floor step numbers aren't in order).
  const at = STEPS.findIndex(s => s.step === currentStep)
  return (
    <div className="flex items-center gap-1 w-full">
      {STEPS.map(({ step, label }, i) => {
        // Flatback has no orientation (2).
        const skip = !upper && step === 2 && layout === 'flatback'
        const done = !skip && i < at
        const active = step === currentStep && !skip
        // Any non-skipped step is reachable — the dots are a free jump-to.
        const clickable = !skip && !!onStepClick

        return (
          <div key={step} className="flex items-center flex-1">
            <button
              onClick={() => clickable && onStepClick?.(step)}
              disabled={!clickable}
              className={cn(
                'flex flex-col items-center gap-0.5 flex-1 py-1 transition-all',
                clickable ? 'cursor-pointer' : 'cursor-default'
              )}
            >
              <div className={cn(
                'w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold transition-all duration-200',
                active && 'bg-plot-500 text-white ring-4 ring-plot-100 scale-110 shadow-card',
                done && 'bg-plot-500 text-white',
                skip && 'bg-neutral-100 text-neutral-300',
                !active && !done && !skip && 'bg-white border border-neutral-300 text-neutral-500',
              )}>
                {done ? (
                  <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12" /></svg>
                ) : skip ? '–' : i + 1}
              </div>
              <span className={cn(
                'text-xs hidden sm:block',
                active ? 'text-plot-600 font-medium' : 'text-neutral-400',
                skip && 'text-neutral-300',
              )}>
                {label}
              </span>
            </button>
            {i < STEPS.length - 1 && (
              <div className={cn(
                'h-px flex-1 mx-1 transition-all',
                done ? 'bg-plot-400' : 'bg-neutral-200',
              )} />
            )}
          </div>
        )
      })}
    </div>
  )
}
