import { Layers } from 'lucide-react'
import { useSurveyStore } from '@/store/useSurveyStore'
import { FloorPlanSVG } from '@/components/FloorPlanSVG'
import { FLOOR_LABEL } from '@/types/survey'

/**
 * Overview shown when you first land on an upper floor (2nd / 3rd), before the
 * chimney/staircase/partition steps. It draws the floor's plan WITH its openings
 * so the surveyor sees it shares the 1st-floor footprint — the first-floor doors
 * carry up as windows, aligned in elevation — then taps Next to add this floor's
 * interior features.
 */
export function StepFloorIntro() {
  const { activeFloorData, activeFloor } = useSurveyStore()
  const fd = activeFloorData()
  if (!fd) return null
  const label = FLOOR_LABEL[activeFloor]

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h2 className="text-lg font-semibold text-neutral-900">{label} Plan</h2>
        <p className="text-sm text-neutral-500 mt-0.5">
          Review the plan, then add this floor's interior features.
        </p>
      </div>

      <div className="flex items-start gap-2.5 rounded-2xl border border-plot-200 bg-plot-50 px-4 py-3">
        <Layers size={16} className="text-plot-600 mt-0.5 shrink-0" />
        <p className="text-xs text-plot-700 leading-relaxed">
          The <span className="font-semibold">{label}</span> shares the same footprint as the
          1st floor. The first-floor doors carry up here as windows, spaced evenly across each wall.
        </p>
      </div>

      <FloorPlanSVG fd={fd} fit />

      <p className="text-xs text-neutral-400 text-center">
        Openings are carried up from the 1st floor · tap Next for the chimney, staircase &amp; partitions.
      </p>
    </div>
  )
}
