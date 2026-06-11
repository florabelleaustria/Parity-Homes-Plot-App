import { useEffect } from 'react'
import { useSurveyStore } from '@/store/useSurveyStore'
import { FloorPlanSVG } from '@/components/FloorPlanSVG'
import { FLOOR_LABEL } from '@/types/survey'
import type { OpeningSide } from '@/types/survey'
import { cn } from '@/lib/utils'

export function Step5RearDoor() {
  const { activeSurvey, activeFloorData, activeFloor, setRearDoorSide } = useSurveyStore()
  const survey = activeSurvey()
  const floor = activeFloorData()
  if (!survey || !floor) return null

  const current = (survey.rearOpeningConfig ?? 'left') as OpeningSide

  // Auto-generate default rear openings on first visit
  // eslint-disable-next-line react-hooks/rules-of-hooks
  useEffect(() => {
    const hasRear = (survey.openings.f1 ?? []).some(o => o.wall === 'rear')
    if (!hasRear) setRearDoorSide(current)
  // Only run on mount
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const choose = (side: OpeningSide) => {
    setRearDoorSide(side)
  }

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h2 className="text-lg font-semibold text-neutral-900">Rear Door Location</h2>
        <p className="text-sm text-neutral-500 mt-0.5">
          Which side is the rear entry door on when facing the building from the street?
        </p>
      </div>

      {/* Full plan — shows rear door live */}
      <FloorPlanSVG fd={floor} />

      <div className="text-xs text-neutral-400 text-center -mt-1">
        {FLOOR_LABEL[activeFloor]} · Rear door (D) shown on plan
      </div>

      {/* Left / Right toggle */}
      <div className="grid grid-cols-2 gap-3">
        {(['left', 'right'] as OpeningSide[]).map(side => (
          <button
            key={side}
            onClick={() => choose(side)}
            className={cn(
              'py-3.5 rounded-xl border-2 text-sm font-semibold transition-all active:scale-[0.98]',
              current === side
                ? 'border-plot-500 bg-plot-50 text-plot-700 shadow-sm'
                : 'border-neutral-200 bg-white text-neutral-700 hover:border-plot-300 hover:bg-plot-50/40',
            )}
          >
            {side === 'left' ? '← ' : ''}Door on the {side}{side === 'right' ? ' →' : ''}
          </button>
        ))}
      </div>
    </div>
  )
}
