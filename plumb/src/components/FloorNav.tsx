import { cn } from '@/lib/utils'

export interface NavItem {
  key: string
  label: string
  active: boolean
}

interface FloorNavProps {
  items: NavItem[]
  onSelect: (key: string) => void
}

/** Top section tabs — General · 1st · Basement · 2nd · 3rd (whatever the survey has). */
export function FloorNav({ items, onSelect }: FloorNavProps) {
  return (
    <div className="flex bg-neutral-100 rounded-xl p-1 gap-1">
      {items.map(it => (
        <button
          key={it.key}
          onClick={() => onSelect(it.key)}
          className={cn(
            'flex-1 py-1.5 px-2 rounded-lg text-sm font-semibold transition-all whitespace-nowrap',
            it.active ? 'bg-white text-plot-600 shadow-card' : 'text-neutral-500 hover:text-neutral-700',
          )}
        >
          {it.label}
        </button>
      ))}
    </div>
  )
}
