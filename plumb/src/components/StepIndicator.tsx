import { cn } from '@/lib/utils'
import type { Layout } from '@/types/survey'

const STEP_LABELS = ['Layout', 'Orient', 'Outline', 'Front Door', 'Rear Door', 'Side', 'Chimney', 'Staircase', 'Walls', 'Final']

interface StepIndicatorProps {
  currentStep: number
  layout: Layout
  onStepClick?: (step: number) => void
  completedUpTo?: number
  minStep?: number
}

export function StepIndicator({ currentStep, layout, onStepClick, completedUpTo = 0, minStep = 1 }: StepIndicatorProps) {
  return (
    <div className="flex items-center gap-1 w-full">
      {STEP_LABELS.map((label, i) => {
        const step = i + 1
        const skip = ((step === 2 || step === 6) && layout === 'flatback') || step < minStep
        const done = !skip && step < currentStep
        const active = step === currentStep && !skip
        const clickable = !skip && onStepClick && (done || step <= completedUpTo + 1)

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
                ) : skip ? '–' : step}
              </div>
              <span className={cn(
                'text-xs hidden sm:block',
                active ? 'text-plot-600 font-medium' : 'text-neutral-400',
                skip && 'text-neutral-300',
              )}>
                {label}
              </span>
            </button>
            {i < STEP_LABELS.length - 1 && (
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
