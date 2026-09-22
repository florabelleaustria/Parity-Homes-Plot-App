import { Check } from 'lucide-react'
import { useSurveyStore } from '@/store/useSurveyStore'
import { FloorPlanSVG } from '@/components/FloorPlanSVG'
import { VestibuleLayer } from '@/components/VestibuleLayer'
import { OpeningDetails } from '@/components/OpeningDetails'
import { OpeningGapPlan } from '@/components/OpeningGapPlan'
import { FtInInput } from '@/components/FtInInput'
import { frontDoorWidthIn, frontOpenings, frontVestibule, planWidthIn } from '@/lib/openingPresets'
import { defaultOpeningDims, defaultTransomDim, ftInToInches } from '@/types/survey'
import type { FloorData, OpeningSide, FtIn } from '@/types/survey'
import { cn } from '@/lib/utils'

export function Step4FrontDoor() {
  const { activeSurvey, activeFloorData, setFrontDoorSide, setTransom, setTransomDim } = useSurveyStore()
  const survey = activeSurvey()
  const floor = activeFloorData()

  // Genuinely unset until the surveyor taps a card — neither side is
  // pre-checked, and nothing is written to the plan until they choose.
  const current = survey?.frontDoorSet ? survey.frontOpeningSide : undefined

  if (!survey || !floor) return null

  const W = planWidthIn(survey)
  const dims = survey.openingDims ?? defaultOpeningDims()

  // Build a preview FloorData for each side without touching the store. Only the
  // FRONT wall is shown here — the rear is asked on the next step, so we never
  // draw rear/side openings on this screen even if they already exist.
  const variant = (side: OpeningSide): FloorData => {
    const vestibule = frontVestibule(side, floor.interiorFeatures.vestibule)
    const vestW = ftInToInches(vestibule.width)
    return {
      ...floor,
      openings: frontOpenings(W, side, true, dims, vestW),
      interiorFeatures: { ...floor.interiorFeatures, vestibule },
    }
  }

  // Front-only floor for the gap crop, so the cropped plan never hints at the rear.
  const frontOnly: FloorData = { ...floor, openings: floor.openings.filter(o => o.wall === 'front') }

  // The front door always has a transom — no Yes/No, just its size (height first).
  const transom = survey.transomDims?.frontDoor ?? defaultTransomDim()
  const setT = (field: 'width' | 'height', v: FtIn) => {
    if (!survey.transoms?.frontDoor) setTransom({ frontDoor: true })
    setTransomDim('frontDoor', { ...transom, [field]: v })
  }
  const transomRow = (
    <div className="flex flex-col gap-2 py-2.5">
      <span className="text-sm font-semibold text-neutral-700">Transom <span className="font-normal text-neutral-400">(over the front door)</span></span>
      <div className="flex flex-wrap items-end gap-x-4 gap-y-2">
        <FtInInput compact label="Height" value={transom.height} onChange={v => setT('height', v)} />
        <FtInInput compact label="Width" value={transom.width} onChange={v => setT('width', v)} />
      </div>
    </div>
  )

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h2 className="text-lg font-semibold text-neutral-900">Front Door Location</h2>
        <p className="text-sm text-neutral-500 mt-0.5">
          Tap the picture that matches the building. The vestibule follows the door.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3">
        {(['left', 'right'] as OpeningSide[]).map(side => {
          const fd = variant(side)
          const selected = current === side
          return (
            <button
              key={side}
              onClick={() => setFrontDoorSide(side)}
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
        Entry door + 2 front windows + vestibule · shown on the 1st floor plan
      </p>

      <OpeningDetails which="front" afterDoor={transomRow} interlude={
        <div className="pt-2 border-t border-neutral-100">
          <h3 className="text-sm font-semibold text-neutral-900">Window gaps</h3>
          <p className="text-xs text-neutral-500 mt-0.5 mb-3">
            Tap a chip to record just two gaps: between the two windows, and between the door and its nearest window.
          </p>
          <OpeningGapPlan
            fd={frontOnly}
            openings={frontOnly.openings}
            cropWall="front"
            includeDoorGaps
            skipCornerGaps
            labelOpenings
            underlay={({ W, H, wallW, scale }) =>
              frontOnly.interiorFeatures.vestibule ? (
                <VestibuleLayer
                  vestibule={frontOnly.interiorFeatures.vestibule}
                  W={W} H={H} wallW={wallW} scale={scale}
                  showLabel={false}
                  showDoor
                  doorWidthIn={frontDoorWidthIn(dims, ftInToInches(frontOnly.interiorFeatures.vestibule.width))}
                />
              ) : null
            }
          />
        </div>
      } />
    </div>
  )
}
