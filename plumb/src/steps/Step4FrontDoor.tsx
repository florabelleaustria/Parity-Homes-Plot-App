import { useEffect } from 'react'
import { useSurveyStore } from '@/store/useSurveyStore'
import { FloorPlanSVG } from '@/components/FloorPlanSVG'
import { VestibuleLayer } from '@/components/VestibuleLayer'
import { FLOOR_LABEL } from '@/types/survey'
import type { OpeningSide } from '@/types/survey'
import { cn } from '@/lib/utils'

export function Step4FrontDoor() {
  const { activeSurvey, activeFloorData, activeFloor, setFrontDoorSide } = useSurveyStore()
  const survey = activeSurvey()
  const floor = activeFloorData()

  const current = survey?.frontOpeningSide ?? 'left'

  // On first visit, generate the default front openings + vestibule so the plan
  // isn't empty. Runs once.
  useEffect(() => {
    if (!survey) return
    const hasFront = (survey.openings.f1 ?? []).some(o => o.wall === 'front')
    if (!hasFront) setFrontDoorSide(current)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (!survey || !floor) return null

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h2 className="text-lg font-semibold text-neutral-900">Front Door Location</h2>
        <p className="text-sm text-neutral-500 mt-0.5">
          Pick the side of the entry door (facing the building from the street).
          The vestibule follows the door.
        </p>
      </div>

      {/* Full plan — door, windows and vestibule shown live (static picture).
          Vestibule goes in the underlay so the entry door draws on top of it. */}
      <FloorPlanSVG
        fd={floor}
        staticView
        underlay={({ W, H, wallW, scale }) =>
          floor.interiorFeatures.vestibule ? (
            <VestibuleLayer
              vestibule={floor.interiorFeatures.vestibule}
              W={W} H={H} wallW={wallW} scale={scale}
            />
          ) : null
        }
      />

      <div className="text-xs text-neutral-400 text-center -mt-1">
        {FLOOR_LABEL[activeFloor]} · entry door + 2 front windows + vestibule
      </div>

      {/* Left / Right picker */}
      <div className="grid grid-cols-2 gap-3">
        {(['left', 'right'] as OpeningSide[]).map(side => (
          <button
            key={side}
            onClick={() => setFrontDoorSide(side)}
            className={cn(
              'py-3.5 rounded-xl border-2 text-sm font-semibold transition-all active:scale-[0.98]',
              current === side
                ? 'border-plot-500 bg-plot-50 text-plot-700 shadow-sm'
                : 'border-neutral-200 bg-white text-neutral-700 hover:border-plot-300 hover:bg-plot-50/40',
            )}
          >
            {side === 'left' ? '◧ ' : ''}Door on the {side}{side === 'right' ? ' ◨' : ''}
          </button>
        ))}
      </div>
    </div>
  )
}
