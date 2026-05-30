import { cn } from '@/lib/utils'
import type { FloorKey } from '@/types/survey'
import { FLOOR_LABEL } from '@/types/survey'

interface FloorNavProps {
  keys: FloorKey[]
  current: FloorKey
  onChange: (floor: FloorKey) => void
}

const SHORT: Record<FloorKey, string> = {
  basement: 'Basement',
  f1: '1st',
  f2: '2nd',
  f3: '3rd',
}

export function FloorNav({ keys, current, onChange }: FloorNavProps) {
  return (
    <div className="flex bg-neutral-100 rounded-xl p-1 gap-1">
      {keys.map(k => {
        const active = current === k
        return (
          <button
            key={k}
            onClick={() => onChange(k)}
            title={FLOOR_LABEL[k]}
            className={cn(
              'flex-1 py-1.5 px-2 rounded-lg text-sm font-semibold transition-all whitespace-nowrap',
              active ? 'bg-white text-plot-600 shadow-card' : 'text-neutral-500 hover:text-neutral-700',
            )}
          >
            {k === 'basement' ? 'Basement' : SHORT[k]}
          </button>
        )
      })}
    </div>
  )
}
