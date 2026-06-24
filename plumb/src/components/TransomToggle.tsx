import { cn } from '@/lib/utils'

/** A compact Yes/No question row — used for the transom-window questions. */
export function TransomToggle({ label, value, onChange }: {
  label: string
  value: boolean
  onChange: (v: boolean) => void
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-sm text-neutral-700 flex-1">{label}</span>
      <div className="flex gap-1.5 shrink-0">
        {([['Yes', true], ['No', false]] as const).map(([lbl, val]) => (
          <button
            key={lbl}
            onClick={() => onChange(val)}
            className={cn('px-4 py-1.5 rounded-lg text-sm font-semibold border-2 transition-all',
              value === val
                ? 'border-plot-500 bg-plot-50 text-plot-700'
                : 'border-neutral-200 bg-white text-neutral-500 hover:border-plot-300')}
          >
            {lbl}
          </button>
        ))}
      </div>
    </div>
  )
}
