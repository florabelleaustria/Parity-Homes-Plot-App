import { cn } from '@/lib/utils'
import type { FtIn } from '@/types/survey'

interface FtInInputProps {
  label?: string
  value: FtIn
  onChange: (v: FtIn) => void
  className?: string
  compact?: boolean
}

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
            className={cn(
              'outline-none bg-transparent text-right text-neutral-900 font-medium',
              compact ? 'w-10 text-sm px-1.5 py-1' : 'w-14 text-sm px-2 py-2'
            )}
          />
          <span className={cn('text-neutral-400 pr-2 font-medium', compact ? 'text-xs' : 'text-sm')}>ft</span>
        </div>
        <div className="flex items-center border border-neutral-300 rounded-lg overflow-hidden bg-white focus-within:ring-2 focus-within:ring-plot-300 focus-within:border-plot-400 transition-all">
          <input
            type="number"
            min={0}
            max={11}
            value={value.in === 0 ? '' : value.in}
            placeholder="0"
            onChange={e => onChange({ ...value, in: Math.min(11, Math.max(0, Number(e.target.value) || 0)) })}
            className={cn(
              'outline-none bg-transparent text-right text-neutral-900 font-medium',
              compact ? 'w-10 text-sm px-1.5 py-1' : 'w-14 text-sm px-2 py-2'
            )}
          />
          <span className={cn('text-neutral-400 pr-2 font-medium', compact ? 'text-xs' : 'text-sm')}>in</span>
        </div>
      </div>
    </div>
  )
}
