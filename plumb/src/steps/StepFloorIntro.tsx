import { Layers, Check, Ruler } from 'lucide-react'
import { FtInInput } from '@/components/FtInInput'
import { SameWidthToggle } from '@/components/SameWidthToggle'
import { useSurveyStore } from '@/store/useSurveyStore'
import { FloorPlanSVG } from '@/components/FloorPlanSVG'
import { FLOOR_LABEL, emptyInteriorFeatures, thirdFloorFlatOutline, flatRoofGhost, inchesToFtIn } from '@/types/survey'
import type { FloorData, FtIn } from '@/types/survey'
import { buildAllFloorOpenings, openingDimsOf, upperWindowDimsFor } from '@/lib/openingPresets'
import { cn } from '@/lib/utils'

/**
 * Overview shown when you first land on an upper floor (2nd / 3rd), before the
 * chimney/staircase/partition steps. It draws the floor's plan WITH its openings
 * so the surveyor sees it shares the 1st-floor footprint. The 3rd floor can
 * instead be set to a flat (rectangular) footprint.
 */
export function StepFloorIntro() {
  const { activeFloorData, activeFloor, activeSurvey, setThirdFloorFootprint, setUpperWindowDim, setUpperSameWidth } = useSurveyStore()
  const fd = activeFloorData()
  const survey = activeSurvey()
  if (!fd || !survey) return null
  const label = FLOOR_LABEL[activeFloor]

  // The footprint choice only matters on the 3rd floor of a building that has a
  // rear bump-out (l-/p-wall) — a flatback is already a plain rectangle.
  const showFootprint = activeFloor === 'f3' && survey.layout !== 'flatback'
  // Genuinely unset until tapped — neither card is pre-checked.
  const footprint = survey.thirdFloorFootprint
  const isFlat = footprint === 'flat'

  // Preview footprints for the two option cards — built the exact same way the
  // real f3 FloorData is (see types/survey.ts `floorData`), so the cards are
  // pixel-for-pixel what the surveyor will actually get:
  //  · "Same as 2nd floor" — the real p-/l-wall outline + its openings.
  //  · "Bump-out ends at 2nd" — a plain rectangle sized to the front-block
  //    depth, with aligned front+rear windows, and the bump-out ghosted in
  //    behind it as a faint "ROOF" (FloorPlanSVG's built-in ghost renderer).
  const baseFeat = emptyInteriorFeatures()
  const dims = openingDimsOf(survey)
  const sameOpenings = showFootprint ? buildAllFloorOpenings({ ...survey, thirdFloorFootprint: 'same' }, dims).f3 : []
  const flatOpenings = showFootprint ? buildAllFloorOpenings({ ...survey, thirdFloorFootprint: 'flat' }, dims).f3 : []
  const sameFd: FloorData = {
    layout: survey.layout, mirrored: survey.mirrored, outline: survey.outline,
    frontOpeningSide: survey.frontOpeningSide, rearOpeningConfig: survey.rearOpeningConfig,
    openings: sameOpenings, interiorFeatures: baseFeat,
  }
  const flatOutline = showFootprint ? thirdFloorFlatOutline(survey) : null
  const flatFd: FloorData | null = flatOutline ? {
    layout: 'flatback', mirrored: false, outline: flatOutline,
    frontOpeningSide: survey.frontOpeningSide, rearOpeningConfig: survey.rearOpeningConfig,
    openings: flatOpenings, interiorFeatures: baseFeat,
    // The cut-off bump-out drawn as a roof box behind the solid front block.
    ghost: flatRoofGhost(survey),
  } : null

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h2 className="text-lg font-semibold text-neutral-900">{label} Plan</h2>
        <p className="text-sm text-neutral-500 mt-0.5">
          Review the plan, then add this floor's interior features.
        </p>
      </div>

      {/* 3rd-floor footprint choice */}
      {showFootprint && flatFd && (
        <div className="rounded-2xl border border-neutral-200 bg-white p-4 flex flex-col gap-3">
          <div>
            <h3 className="text-sm font-semibold text-neutral-900">Does the 3rd floor share the 2nd-floor footprint?</h3>
            <p className="text-xs text-neutral-400 mt-0.5">
              Sometimes the rear bump-out runs all the way up to the 3rd floor; sometimes it
              stops at the 2nd, leaving the 3rd as just the front block.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            {([['same', 'Same as 2nd floor', sameFd], ['flat', 'Bump-out ends at 2nd', flatFd]] as const).map(([val, cardLabel, cardFd]) => {
              const selected = footprint === val
              return (
                <button key={val} onClick={() => setThirdFloorFootprint(val)}
                  className={cn('group relative flex flex-col rounded-2xl border-2 p-2 pb-2.5 transition-all active:scale-[0.99] text-left',
                    selected ? 'border-plot-500 bg-plot-50 shadow-sm' : 'border-neutral-200 bg-white hover:border-plot-300 hover:bg-plot-50/40')}>
                  {selected && (
                    <span className="absolute top-2 right-2 z-10 flex h-6 w-6 items-center justify-center rounded-full bg-plot-500 text-white shadow">
                      <Check size={14} strokeWidth={3} />
                    </span>
                  )}
                  <div className="rounded-xl overflow-hidden ring-1 ring-black/[0.04] bg-white">
                    <FloorPlanSVG fd={cardFd} fit />
                  </div>
                  <span className={cn('mt-2 text-center text-sm font-semibold', selected ? 'text-plot-700' : 'text-neutral-700')}>{cardLabel}</span>
                </button>
              )
            })}
          </div>
        </div>
      )}

      {footprint && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-plot-200 bg-plot-50 px-4 py-3">
          <Layers size={16} className="text-plot-600 mt-0.5 shrink-0" />
          <p className="text-xs text-plot-700 leading-relaxed">
            {isFlat ? (
              <>
                The <span className="font-semibold">{label}</span> is just the front block — the rear
                bump-out stops at the 2nd floor.
              </>
            ) : (
              <>
                The <span className="font-semibold">{label}</span> shares the same footprint as the
                1st floor. The first-floor doors carry up here as windows, spaced evenly across each wall.
              </>
            )}
          </p>
        </div>
      )}

      {/* The 2nd floor shows the plan here; the 3rd floor uses the option cards above. */}
      {!showFootprint && <FloorPlanSVG fd={fd} fit />}

      {/* This floor's own window sizes — they often differ from the 1st floor */}
      {(activeFloor === 'f2' || activeFloor === 'f3') && (!showFootprint || footprint) && (
        <div className="rounded-2xl border border-neutral-200 bg-white p-4">
          <div className="flex items-center gap-2 mb-0.5">
            <Ruler size={15} className="text-plot-500" />
            <h3 className="text-sm font-semibold text-neutral-900">Windows on the {label.toLowerCase()}</h3>
          </div>
          <p className="text-xs text-neutral-500">Filled in from the 1st floor — change any that are different here. Floor to window bottom = from the finished floor up to the bottom of the window.</p>
          <div className="divide-y divide-neutral-100">
            {(['front', 'rear'] as const).map(wall => {
              const d = upperWindowDimsFor(survey, activeFloor)[wall]
              const set = (field: 'width' | 'height' | 'sill') => (v: FtIn) => setUpperWindowDim(activeFloor, wall, field, v)
              const same = !survey.upperWindowDims?.[activeFloor]?.customWidth?.[wall]
              return (
                <div key={wall} className="flex flex-col gap-2 py-2.5">
                  <span className="text-sm font-semibold text-neutral-700">{wall === 'front' ? 'Front windows' : 'Rear windows'}</span>
                  <SameWidthToggle same={same} width={d.width} onChange={v => setUpperSameWidth(activeFloor, wall, v)} />
                  <div className="flex flex-wrap items-end gap-x-4 gap-y-2">
                    <FtInInput compact label="Height" value={d.height} onChange={set('height')} />
                    {!same && <FtInInput compact label="Width" value={d.width} onChange={set('width')} />}
                    <FtInInput compact label="Floor to window bottom" value={d.sill ?? inchesToFtIn(36)} onChange={set('sill')} />
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      <p className="text-xs text-neutral-400 text-center">
        Window positions follow the 1st floor · tap Next for side openings, chimney, staircase &amp; partitions.
      </p>
    </div>
  )
}
