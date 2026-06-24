import { Layers } from 'lucide-react'
import { useSurveyStore } from '@/store/useSurveyStore'
import { FloorPlanSVG } from '@/components/FloorPlanSVG'
import { TransomToggle } from '@/components/TransomToggle'
import { FLOOR_LABEL } from '@/types/survey'
import { cn } from '@/lib/utils'

/**
 * Overview shown when you first land on an upper floor (2nd / 3rd), before the
 * chimney/staircase/partition steps. It draws the floor's plan WITH its openings
 * so the surveyor sees it shares the 1st-floor footprint. The 3rd floor can
 * instead be set to a flat (rectangular) footprint, with an optional rooftop
 * deck over the rear.
 */
export function StepFloorIntro() {
  const { activeFloorData, activeFloor, activeSurvey, setThirdFloorFootprint, setThirdFloorRoofDeck } = useSurveyStore()
  const fd = activeFloorData()
  const survey = activeSurvey()
  if (!fd || !survey) return null
  const label = FLOOR_LABEL[activeFloor]

  // The footprint choice only matters on the 3rd floor of a building that has a
  // rear bump-out (l-/p-wall) — a flatback is already a plain rectangle.
  const showFootprint = activeFloor === 'f3' && survey.layout !== 'flatback'
  const footprint = survey.thirdFloorFootprint ?? 'same'
  const isFlat = footprint === 'flat'

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h2 className="text-lg font-semibold text-neutral-900">{label} Plan</h2>
        <p className="text-sm text-neutral-500 mt-0.5">
          Review the plan, then add this floor's interior features.
        </p>
      </div>

      {/* 3rd-floor footprint choice */}
      {showFootprint && (
        <div className="rounded-2xl border border-neutral-200 bg-white p-4 flex flex-col gap-3">
          <div>
            <h3 className="text-sm font-semibold text-neutral-900">Does the 3rd floor share the 2nd-floor footprint?</h3>
            <p className="text-xs text-neutral-400 mt-0.5">
              Sometimes the rear bump-out runs all the way up to the 3rd floor; sometimes it
              stops at the 2nd, leaving the 3rd as just the front block.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={() => setThirdFloorFootprint('same')}
              className={cn('py-2.5 px-2 rounded-xl text-sm font-semibold border-2 transition-all',
                !isFlat ? 'border-plot-500 bg-plot-50 text-plot-700' : 'border-neutral-200 bg-white text-neutral-500 hover:border-plot-300')}
            >
              Same as 2nd floor
              <span className="block text-xs font-normal opacity-70">Bump-out continues up</span>
            </button>
            <button
              onClick={() => setThirdFloorFootprint('flat')}
              className={cn('py-2.5 px-2 rounded-xl text-sm font-semibold border-2 transition-all',
                isFlat ? 'border-plot-500 bg-plot-50 text-plot-700' : 'border-neutral-200 bg-white text-neutral-500 hover:border-plot-300')}
            >
              Bump-out ends at 2nd
              <span className="block text-xs font-normal opacity-70">3rd is front block</span>
            </button>
          </div>
          {isFlat && (
            <TransomToggle
              label="Is there a rooftop deck on the third floor?"
              value={!!survey.thirdFloorRoofDeck}
              onChange={v => setThirdFloorRoofDeck(v)}
            />
          )}
        </div>
      )}

      <div className="flex items-start gap-2.5 rounded-2xl border border-plot-200 bg-plot-50 px-4 py-3">
        <Layers size={16} className="text-plot-600 mt-0.5 shrink-0" />
        <p className="text-xs text-plot-700 leading-relaxed">
          {isFlat ? (
            <>
              The <span className="font-semibold">{label}</span> is just the front block — the rear
              bump-out stops at the 2nd floor{survey.thirdFloorRoofDeck ? ', with a rooftop deck over it' : ''}.
            </>
          ) : (
            <>
              The <span className="font-semibold">{label}</span> shares the same footprint as the
              1st floor. The first-floor doors carry up here as windows, spaced evenly across each wall.
            </>
          )}
        </p>
      </div>

      <FloorPlanSVG fd={fd} fit />

      <p className="text-xs text-neutral-400 text-center">
        Openings are carried up from the 1st floor · tap Next for the chimney, staircase &amp; partitions.
      </p>
    </div>
  )
}
