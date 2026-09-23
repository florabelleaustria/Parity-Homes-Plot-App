import { useSurveyStore } from '@/store/useSurveyStore'
import { FtInInput } from '@/components/FtInInput'
import { emptyFtIn, HEIGHT_MODE_LABEL } from '@/types/survey'
import type { FloorKey, HeightMode } from '@/types/survey'
import { cn } from '@/lib/utils'

const MODES: { mode: HeightMode; desc: string }[] = [
  { mode: 'floor-to-floor',   desc: 'Finish floor to the finish floor above' },
  { mode: 'floor-to-ceiling', desc: 'Finish floor to this floor’s ceiling' },
  { mode: 'no-flooring',      desc: 'No finished floor — from the joists / subfloor' },
]

/**
 * Asks HOW the height will be measured first (floor to floor, floor to
 * ceiling, or no flooring), then reveals the height input for that choice.
 * Shared by every floor's height step and the basement screen.
 */
export function HeightFields({ floor, aboveLabel }: { floor: FloorKey; aboveLabel: string }) {
  const { activeSurvey, setCeilingHeight, setHeightMode } = useSurveyStore()
  const survey = activeSurvey()
  if (!survey) return null
  const mode = survey.heightModes?.[floor]
  const value = survey.ceilingHeights?.[floor] ?? emptyFtIn()

  const toLabel = mode === 'floor-to-ceiling' ? 'the ceiling' : aboveLabel

  return (
    <div className="rounded-2xl border border-neutral-200 bg-white p-4 flex flex-col gap-3">
      <div>
        <h3 className="text-sm font-semibold text-neutral-900">Height</h3>
        <p className="text-sm text-neutral-700 mt-1">What height are you measuring?</p>
      </div>
      <div className="flex flex-col gap-2">
        {MODES.map(m => (
          <button key={m.mode} onClick={() => setHeightMode(floor, m.mode)}
            className={cn('flex flex-col items-start text-left px-3 py-2.5 rounded-xl border-2 transition-all',
              mode === m.mode ? 'border-plot-500 bg-plot-50' : 'border-neutral-200 bg-white hover:border-plot-300')}>
            <span className={cn('text-sm font-semibold', mode === m.mode ? 'text-plot-700' : 'text-neutral-700')}>
              {HEIGHT_MODE_LABEL[m.mode]}
            </span>
            <span className="text-xs text-neutral-500">{m.desc}</span>
          </button>
        ))}
      </div>
      {mode && (
        <div className="pt-1">
          <FtInInput compact label={HEIGHT_MODE_LABEL[mode]} value={value}
            onChange={v => setCeilingHeight(floor, v)} />
          <p className="text-xs text-neutral-400 mt-2">
            {mode === 'no-flooring' ? 'Joists / subfloor' : 'Finish floor'} → {toLabel}
          </p>
        </div>
      )}
    </div>
  )
}
