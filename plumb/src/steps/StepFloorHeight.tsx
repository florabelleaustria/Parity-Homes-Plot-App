import { useSurveyStore } from '@/store/useSurveyStore'
import { FtInInput } from '@/components/FtInInput'
import { FLOOR_LABEL, emptyFtIn } from '@/types/survey'
import type { FloorKey } from '@/types/survey'
import { ArrowUp } from 'lucide-react'

// Physical stack, bottom → top. Floor-to-floor height is measured from a floor's
// finish-floor line up to the finish-floor line of whatever sits directly above.
const STACK: FloorKey[] = ['basement', 'f1', 'f2', 'f3']

/**
 * Floor-to-floor height for one floor — its own dedicated interface (split out
 * of the partitions screen). Measured finish-floor line to finish-floor line of
 * the floor above (e.g. 1st-floor FFL → 2nd-floor FFL); the topmost floor is
 * measured up to the roof.
 */
export function StepFloorHeight() {
  const { activeFloor, activeSurvey, setCeilingHeight } = useSurveyStore()
  const survey = activeSurvey()
  if (!survey) return null

  // Only floors the survey actually has, in physical order.
  const present = STACK.filter(k => k === 'f1' || k === 'f2'
    || (k === 'basement' && survey.hasBasement)
    || (k === 'f3' && survey.floorCount === 3))
  const idx = present.indexOf(activeFloor)
  const above = idx >= 0 && idx < present.length - 1 ? present[idx + 1] : null
  const aboveLabel = above ? `${FLOOR_LABEL[above]} finish floor` : 'the roof'

  const value = survey.ceilingHeights?.[activeFloor] ?? emptyFtIn()

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h2 className="text-lg font-semibold text-neutral-900">Floor-to-Floor Height</h2>
        <p className="text-sm text-neutral-500 mt-0.5">
          Measure from this floor's finish-floor line up to the finish-floor line above.
        </p>
      </div>

      {/* Visual: which two lines are being measured */}
      <div className="rounded-2xl border border-plot-200 bg-plot-50 px-4 py-3 flex items-center gap-3">
        <ArrowUp size={18} className="text-plot-600 shrink-0" />
        <p className="text-sm text-plot-700 leading-relaxed">
          <span className="font-semibold">{FLOOR_LABEL[activeFloor]} finish floor</span>
          {' → '}
          <span className="font-semibold">{aboveLabel}</span>
        </p>
      </div>

      <div className="rounded-2xl border border-neutral-200 bg-white p-4">
        <h3 className="text-sm font-semibold text-neutral-900 mb-2">Height</h3>
        <FtInInput compact label="Floor-to-floor" value={value}
          onChange={v => setCeilingHeight(activeFloor, v)} />
        <p className="text-xs text-neutral-400 mt-2">Press Next below when you're done.</p>
      </div>
    </div>
  )
}
