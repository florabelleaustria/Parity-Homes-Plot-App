import { useEffect } from 'react'
import { Check } from 'lucide-react'
import { useSurveyStore } from '@/store/useSurveyStore'
import { FloorPlanSVG } from '@/components/FloorPlanSVG'
import { VestibuleLayer } from '@/components/VestibuleLayer'
import { OpeningDetails } from '@/components/OpeningDetails'
import { OpeningGapPlan } from '@/components/OpeningGapPlan'
import { TransomToggle } from '@/components/TransomToggle'
import { FtInInput } from '@/components/FtInInput'
import { frontDoorWidthIn, rearOpenings } from '@/lib/openingPresets'
import { defaultOpeningDims, defaultTransomDim, ftInToInches } from '@/types/survey'
import type { FloorData, OpeningSide, FtIn } from '@/types/survey'
import { cn } from '@/lib/utils'

export function Step5RearDoor() {
  const { activeSurvey, activeFloorData, setFrontDoorSide, setRearDoorSide, setTransom, setTransomDim } = useSurveyStore()
  const survey = activeSurvey()
  const floor = activeFloorData()

  const current = (survey?.rearOpeningConfig ?? 'left') as OpeningSide

  // On first visit, ensure front openings + vestibule exist (in case Step 4 was
  // skipped via the dot indicator), then commit the default rear opening.
  useEffect(() => {
    if (!survey) return
    const hasFront = (survey.openings.f1 ?? []).some(o => o.wall === 'front')
    if (!hasFront) setFrontDoorSide((survey.frontOpeningSide ?? 'left') as OpeningSide)
    const hasRear = (survey.openings.f1 ?? []).some(o => o.wall === 'rear')
    if (!hasRear) setRearDoorSide(current)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (!survey || !floor) return null

  const dims = survey.openingDims ?? defaultOpeningDims()

  // Preview FloorData per side. Carry the front openings over; rebuild rear +
  // indent windows for the chosen side. The vestibule (set in Step 4) is
  // still shown here for context, via the underlay below.
  const variant = (side: OpeningSide): FloorData => {
    const front = floor.openings.filter(o => o.wall === 'front')
    return {
      ...floor,
      openings: [...front, ...rearOpenings(floor, side, true, dims)],
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h2 className="text-lg font-semibold text-neutral-900">Rear Door Location</h2>
        <p className="text-sm text-neutral-500 mt-0.5">
          Tap the picture that matches the rear of the building.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3">
        {(['left', 'right'] as OpeningSide[]).map(side => {
          const fd = variant(side)
          const selected = current === side
          return (
            <button
              key={side}
              onClick={() => setRearDoorSide(side)}
              className={cn(
                'group relative flex flex-col rounded-2xl border-2 p-2 pb-2.5 transition-all active:scale-[0.99] text-left',
                selected
                  ? 'border-plot-500 bg-plot-50 shadow-sm'
                  : 'border-neutral-200 bg-white hover:border-plot-300 hover:bg-plot-50/40',
              )}
            >
              {selected && (
                <span className="absolute top-3 right-3 z-10 flex h-6 w-6 items-center justify-center rounded-full bg-plot-500 text-white shadow">
                  <Check size={14} strokeWidth={3} />
                </span>
              )}

              <div className="rounded-xl overflow-hidden ring-1 ring-black/[0.04]">
                <FloorPlanSVG
                  fd={fd}
                  mini
                  showDims
                  underlay={({ W, H, wallW, scale }) =>
                    fd.interiorFeatures.vestibule ? (
                      <VestibuleLayer
                        vestibule={fd.interiorFeatures.vestibule}
                        W={W} H={H} wallW={wallW} scale={scale}
                        showLabel={false}
                        showDoor
                        doorWidthIn={frontDoorWidthIn(dims, ftInToInches(fd.interiorFeatures.vestibule.width))}
                      />
                    ) : null
                  }
                />
              </div>

              <span
                className={cn(
                  'mt-2 text-center text-sm font-semibold',
                  selected ? 'text-plot-700' : 'text-neutral-700',
                )}
              >
                Door on the {side}
              </span>
            </button>
          )
        })}
      </div>

      <p className="text-xs text-neutral-400 text-center -mt-1">
        Rear door + window + indent window · shown on the 1st floor plan
      </p>

      {/* Transom window over the rear door */}
      <div className="rounded-2xl border border-neutral-200 bg-white p-4 flex flex-col gap-3">
        <h3 className="text-sm font-semibold text-neutral-900">Transom window</h3>
        <TransomToggle
          label="Is there a transom window on the rear door?"
          value={!!survey.transoms?.rearDoor}
          onChange={v => setTransom({ rearDoor: v })}
        />
        {survey.transoms?.rearDoor && (() => {
          const dim = survey.transomDims?.rearDoor ?? defaultTransomDim()
          const set = (field: 'width' | 'height', v: FtIn) => setTransomDim('rearDoor', { ...dim, [field]: v })
          return (
            <div className="grid grid-cols-2 gap-2">
              <FtInInput compact label="Transom width" value={dim.width} onChange={v => set('width', v)} />
              <FtInInput compact label="Transom height" value={dim.height} onChange={v => set('height', v)} />
            </div>
          )
        })()}
      </div>

      <OpeningDetails which="rear" interlude={
        <div className="pt-2 border-t border-neutral-100">
          <h3 className="text-sm font-semibold text-neutral-900">Door &amp; window gaps</h3>
          <p className="text-xs text-neutral-500 mt-0.5 mb-3">
            Tap a chip to record the gap from the door to the window and out to the corner.
          </p>
          <OpeningGapPlan
            fd={floor}
            openings={floor.openings.filter(o => o.wall === 'rear')}
            cropWall="rear"
            includeDoorGaps
            underlay={({ W, H, wallW, scale }) =>
              floor.interiorFeatures.vestibule ? (
                <VestibuleLayer
                  vestibule={floor.interiorFeatures.vestibule}
                  W={W} H={H} wallW={wallW} scale={scale}
                  showLabel={false}
                  showDoor
                  doorWidthIn={frontDoorWidthIn(dims, ftInToInches(floor.interiorFeatures.vestibule.width))}
                />
              ) : null
            }
          />
        </div>
      } />
    </div>
  )
}
