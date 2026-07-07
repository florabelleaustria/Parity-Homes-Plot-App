import { useEffect } from 'react'
import { Check } from 'lucide-react'
import { useSurveyStore } from '@/store/useSurveyStore'
import { FloorPlanSVG } from '@/components/FloorPlanSVG'
import { VestibuleLayer } from '@/components/VestibuleLayer'
import { OpeningDetails } from '@/components/OpeningDetails'
import { OpeningGapPlan } from '@/components/OpeningGapPlan'
import { TransomToggle } from '@/components/TransomToggle'
import { FtInInput } from '@/components/FtInInput'
import { frontDoorWidthIn, frontOpenings, frontVestibule, planWidthIn } from '@/lib/openingPresets'
import { defaultOpeningDims, defaultTransomDim, ftInToInches } from '@/types/survey'
import type { FloorData, OpeningSide, TransomKey, FtIn } from '@/types/survey'
import { cn } from '@/lib/utils'

export function Step4FrontDoor() {
  const { activeSurvey, activeFloorData, setFrontDoorSide, setTransom, setTransomDim } = useSurveyStore()
  const survey = activeSurvey()
  const floor = activeFloorData()

  const current = survey?.frontOpeningSide ?? 'left'

  // On first visit, commit the default front openings + vestibule so the plan
  // carries through to later steps even if the user doesn't re-tap.
  useEffect(() => {
    if (!survey) return
    const hasFront = (survey.openings.f1 ?? []).some(o => o.wall === 'front')
    if (!hasFront) setFrontDoorSide(current)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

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

  // Transom question + (when present) its measured size.
  const transomDimOf = (key: TransomKey) => survey.transomDims?.[key] ?? defaultTransomDim()
  const setTD = (key: TransomKey, field: 'width' | 'height', v: FtIn) =>
    setTransomDim(key, { ...transomDimOf(key), [field]: v })
  const transomBlock = (key: TransomKey, label: string) => (
    <div className="flex flex-col gap-2">
      <TransomToggle label={label} value={!!survey.transoms?.[key]} onChange={v => setTransom({ [key]: v } as Record<TransomKey, boolean>)} />
      {survey.transoms?.[key] && (
        <div className="grid grid-cols-2 gap-2">
          <FtInInput compact label="Transom width" value={transomDimOf(key).width} onChange={v => setTD(key, 'width', v)} />
          <FtInInput compact label="Transom height" value={transomDimOf(key).height} onChange={v => setTD(key, 'height', v)} />
        </div>
      )}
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

      {/* Transom windows over the doors */}
      <div className="rounded-2xl border border-neutral-200 bg-white p-4 flex flex-col gap-3">
        <h3 className="text-sm font-semibold text-neutral-900">Transom windows</h3>
        {transomBlock('frontDoor', 'Is there a transom window on the front door?')}
        {transomBlock('vestibuleDoor', 'Is there a transom window on the vestibule door?')}
      </div>

      <OpeningDetails which="front" interlude={
        <div className="pt-2 border-t border-neutral-100">
          <h3 className="text-sm font-semibold text-neutral-900">Window gaps</h3>
          <p className="text-xs text-neutral-500 mt-0.5 mb-3">
            Tap a chip to record the gap between the windows and out to the corner.
          </p>
          <OpeningGapPlan
            fd={frontOnly}
            openings={frontOnly.openings}
            cropWall="front"
            includeDoorGaps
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
