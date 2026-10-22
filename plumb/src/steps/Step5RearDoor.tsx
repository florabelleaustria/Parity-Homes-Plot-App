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
import { wallName } from '@/lib/area'

const REBUILD = '#C25B2C'

export function Step5RearDoor() {
  const { activeSurvey, activeFloorData, setRearDoorSide, setTransom, setTransomDim, setRearWallStable, toggleRebuildWall } = useSurveyStore()
  const survey = activeSurvey()
  const floor = activeFloorData()

  // Genuinely unset until tapped — no side is pre-checked.
  const current = survey?.rearDoorSet ? (survey.rearOpeningConfig as OpeningSide) : undefined

  if (!survey || !floor) return null

  const dims = survey.openingDims ?? defaultOpeningDims()
  const rebuild = survey.rebuildWalls ?? []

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
        <h2 className="text-lg font-semibold text-neutral-900">Rear Wall</h2>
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
        {survey?.layout === 'flatback' ? 'Rear door + 2 windows'
          : survey?.layout === 'p-wall' ? 'Rear door + 2 windows + indent windows'
          : 'Rear door + window + indent window'} · shown on the 1st floor plan
      </p>

      {/* Rear wall condition — stable as is, or tap the walls to be rebuilt */}
      <div className="rounded-2xl border border-neutral-200 bg-white p-4 flex flex-col gap-3">
        <div>
          <h3 className="text-sm font-semibold text-neutral-900">Rear wall condition</h3>
          <p className="text-sm text-neutral-700 mt-1">
            Is the rear wall structurally stable, with no need to rebuild?
          </p>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {([['Stable as is', true], ['Needs rebuild', false]] as const).map(([lbl, val]) => (
            <button
              key={lbl}
              onClick={() => setRearWallStable(val)}
              className={cn('py-2.5 rounded-xl text-sm font-semibold border-2 transition-all',
                survey.rearWallStable === val
                  ? val ? 'border-plot-500 bg-plot-50 text-plot-700' : 'border-red-500 bg-red-50 text-red-700'
                  : 'border-neutral-200 bg-white text-neutral-500 hover:border-plot-300')}
            >
              {lbl}
            </button>
          ))}
        </div>
        {survey.rearWallStable === false && (
          <div className="flex flex-col gap-2">
            <p className="text-xs text-neutral-500">
              Tap each wall that will be rebuilt. Tap it again to unmark it.
            </p>
            <FloorPlanSVG
              fd={floor}
              fit
              onWallClick={w => toggleRebuildWall(w.side)}
            >
              {({ wallList, wallW, scale }) => wallList
                .filter(w => rebuild.includes(w.side))
                .map(w => {
                  const mx = (w.x1 + w.x2) / 2, my = (w.y1 + w.y2) / 2
                  const fs = scale * 0.026
                  const label = 'REBUILD'
                  const tw = label.length * fs * 0.68 + fs
                  const th = fs * 1.6
                  const d = wallW / 2 + th / 2 + scale * 0.01
                  const cx = mx + w.nx * d, cy = my + w.ny * d
                  return (
                    <g key={`rb-${w.side}`} pointerEvents="none">
                      <line x1={w.x1} y1={w.y1} x2={w.x2} y2={w.y2}
                        stroke={REBUILD} strokeOpacity={0.85} strokeWidth={wallW * 1.8} />
                      <rect x={cx - tw / 2} y={cy - th / 2} width={tw} height={th} rx={th / 2} fill={REBUILD} />
                      <text x={cx} y={cy} textAnchor="middle" dominantBaseline="central"
                        fontSize={fs} fontWeight="700" fontFamily="system-ui,sans-serif" fill="white">
                        {label}
                      </text>
                    </g>
                  )
                })}
            </FloorPlanSVG>
            <p className="text-xs font-medium text-neutral-600">
              {rebuild.length
                ? <>To rebuild: <span className="text-red-700">{rebuild.map(wallName).join(', ')}</span></>
                : 'No walls marked yet'}
            </p>
          </div>
        )}
      </div>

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
            <div className="flex flex-wrap items-end gap-x-4 gap-y-2">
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
            {survey?.layout !== 'l-wall'
              ? 'Tap a chip to record two gaps: door to W1, and W1 to W2.'
              : 'Tap the chip to record the gap from the door to the window.'}
          </p>
          <OpeningGapPlan
            fd={floor}
            openings={floor.openings.filter(o => o.wall === 'rear')}
            cropWall="rear"
            includeDoorGaps
            cornerGaps={false}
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
