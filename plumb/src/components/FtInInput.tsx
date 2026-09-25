import { cn } from '@/lib/utils'
import type { FtIn } from '@/types/survey'

interface FtInInputProps {
  label?: string
  value: FtIn
  onChange: (v: FtIn) => void
  className?: string
  compact?: boolean
}

// Wide enough for 2–3 digits, no browser spin arrows (they covered the
// number), and 16px text so phones don't zoom in on focus.
const INPUT = 'outline-none bg-transparent text-right text-neutral-900 font-medium text-base '
  + '[appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none'

export function FtInInput({ label, value, onChange, className, compact = false }: FtInInputProps) {
  return (
    <div className={cn('flex flex-col gap-1', className)}>
      {label && <label className="text-xs font-medium text-neutral-600">{label}</label>}
      <div className="flex items-center gap-1">
        <div className="flex items-center border border-neutral-300 rounded-lg overflow-hidden bg-white focus-within:ring-2 focus-within:ring-plot-300 focus-within:border-plot-400 transition-all">
          <input
            type="number"
            min={0}
            value={value.ft === 0 ? '' : value.ft}
            placeholder="0"
            onChange={e => onChange({ ...value, ft: Math.max(0, Number(e.target.value) || 0) })}
            inputMode="numeric"
            className={cn(INPUT, compact ? 'w-12 px-2 py-1.5' : 'w-16 px-2.5 py-2')}
          />
          <span className={cn('text-neutral-400 pr-2 font-medium', compact ? 'text-xs' : 'text-sm')}>ft</span>
        </div>
        <div className="flex items-center border border-neutral-300 rounded-lg overflow-hidden bg-white focus-within:ring-2 focus-within:ring-plot-300 focus-within:border-plot-400 transition-all">
          <input
            type="number"
            min={0}
            value={value.in === 0 ? '' : value.in}
            placeholder="0"
            onChange={e => onChange({ ...value, in: Math.max(0, Number(e.target.value) || 0) })}
            inputMode="numeric"
            className={cn(INPUT, compact ? 'w-12 px-2 py-1.5' : 'w-16 px-2.5 py-2')}
          />
          <span className={cn('text-neutral-400 pr-2 font-medium', compact ? 'text-xs' : 'text-sm')}>in</span>
        </div>
      </div>
    </div>
  )
}
