import { useEffect, useRef } from 'react'
import { Check } from 'lucide-react'
import { cn } from '@/lib/utils'

export interface NavItem {
  key: string
  label: string
  active: boolean
  /** Marked complete/saved (e.g. the 1st floor after "Finish 1st Floor"). */
  done?: boolean
}

interface FloorNavProps {
  items: NavItem[]
  onSelect: (key: string) => void
}

/**
 * Top section tabs — General Info · 1st Floor · Basement · 2nd Floor · 3rd Floor
 * · CHAP · Final (whatever the survey has). Scrolls sideways on narrow phones,
 * keeping the active tab in view.
 */
export function FloorNav({ items, onSelect }: FloorNavProps) {
  const activeRef = useRef<HTMLButtonElement>(null)
  const activeKey = items.find(it => it.active)?.key
  useEffect(() => {
    activeRef.current?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' })
  }, [activeKey])

  return (
    <div className="flex bg-neutral-100 rounded-xl p-1 gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {items.map(it => (
        <button
          key={it.key}
          ref={it.active ? activeRef : undefined}
          onClick={() => onSelect(it.key)}
          className={cn(
            'flex-1 shrink-0 py-1.5 px-2.5 rounded-lg text-sm font-semibold transition-all whitespace-nowrap flex items-center justify-center gap-1',
            it.active ? 'bg-white text-plot-600 shadow-card' : 'text-neutral-500 hover:text-neutral-700',
          )}
        >
          {it.label}
          {it.done && (
            <Check size={11} strokeWidth={3} className={it.active ? 'text-plot-500' : 'text-emerald-500'} />
          )}
        </button>
      ))}
    </div>
  )
}
