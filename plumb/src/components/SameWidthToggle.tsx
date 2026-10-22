import { Check } from 'lucide-react'
import { ftInLabel } from '@/types/survey'
import type { FtIn } from '@/types/survey'
import { cn } from '@/lib/utils'

/**
 * "Same width as the 1st floor" switch for a row of windows. On (the usual
 * case) the width just follows the 1st floor, so only the height is typed;
 * off reveals the width field.
 */
export function SameWidthToggle({ same, width, onChange }: { same: boolean; width: FtIn; onChange: (same: boolean) => void }) {
  return (
    <button type="button" onClick={() => onChange(!same)}
      className="self-start flex items-center gap-2 text-left text-xs font-medium text-neutral-600">
      <span className={cn('w-[18px] h-[18px] rounded-md border-2 flex items-center justify-center transition-colors',
        same ? 'border-plot-500 bg-plot-500 text-white' : 'border-neutral-300 bg-white')}>
        {same && <Check size={12} strokeWidth={3.5} />}
      </span>
      Same width as the 1st floor <span className="text-neutral-400">({ftInLabel(width)})</span>
    </button>
  )
}
