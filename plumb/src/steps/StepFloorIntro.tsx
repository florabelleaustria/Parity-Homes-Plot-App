import { Layers, Check } from 'lucide-react'
import { useSurveyStore } from '@/store/useSurveyStore'
import { FloorPlanSVG, WALL_C } from '@/components/FloorPlanSVG'
import { TransomToggle } from '@/components/TransomToggle'
import { FLOOR_LABEL, emptyInteriorFeatures } from '@/types/survey'
import type { FloorData } from '@/types/survey'
import { buildAllFloorOpenings, openingDimsOf } from '@/lib/openingPresets'
import { rearBumpoutRegion, pointsToPath } from '@/lib/geometry'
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

  // Preview footprints for the two option cards — WITH their window openings.
  const baseFeat = emptyInteriorFeatures()
  const dims = openingDimsOf(survey)
  // Both option cards share the SAME p-wall footprint — identical outline and
  // depth, so the two drawings sit level (pantay). The only difference is that
  // the "bump-out ends at 2nd" card fades the rear wing to a faint roof while
  // the full-width front block stays solid floor.
  const sameOpenings = showFootprint ? buildAllFloorOpenings({ ...survey, thirdFloorFootprint: 'same' }, dims).f3 : []
  const sameFd: FloorData = {
    layout: survey.layout, mirrored: survey.mirrored, outline: survey.outline,
    frontOpeningSide: survey.frontOpeningSide, rearOpeningConfig: survey.rearOpeningConfig,
    openings: sameOpenings, interiorFeatures: baseFeat,
  }
  const bumpout = showFootprint ? rearBumpoutRegion(survey.layout, survey.mirrored, survey.outline) : null
  const roofPath = bumpout ? pointsToPath(bumpout) : ''
  const roofCenter = bumpout
    ? { x: bumpout.reduce((s, p) => s + p.x, 0) / bumpout.length, y: bumpout.reduce((s, p) => s + p.y, 0) / bumpout.length }
    : { x: 0, y: 0 }
  // Depth of the roof/floor junction — the last bump-out point sits on the
  // front block's rear edge (dFull). The 3rd floor gets a REAL wall here (the
  // bump-out behind it is only roof), so the flat card draws it solid.
  const roofWallY = bumpout ? bumpout[bumpout.length - 1].y : 0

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
          <div className="grid grid-cols-2 gap-3">
            {([['same', 'Same as 2nd floor'], ['flat', 'Bump-out ends at 2nd']] as const).map(([val, cardLabel]) => {
              const selected = footprint === val
              const isFlatCard = val === 'flat'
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
                    <FloorPlanSVG fd={sameFd} fit>
                      {isFlatCard && roofPath
                        ? (ctx) => (
                            <g style={{ pointerEvents: 'none' }}>
                              {/* Erase the solid floor + walls + windows under the bump-out, then
                                  redraw it faint (high transparency) = the roof left behind. */}
                              <path d={roofPath} fill="white" />
                              <path d={roofPath} fill="#94A3B8" opacity={0.16} />
                              <path d={roofPath} fill="none" stroke="#94A3B8" strokeWidth={ctx.wallW * 0.7}
                                strokeDasharray={`${ctx.scale * 0.02} ${ctx.scale * 0.014}`} strokeLinejoin="miter" opacity={0.85} />
                              {/* Solid rear wall of the 3rd floor at the roof/floor junction —
                                  the erase above wiped the base outline here, and the cut floor
                                  needs a real full-width wall where the bump-out used to connect. */}
                              <line x1={0} y1={roofWallY} x2={ctx.W} y2={roofWallY}
                                stroke={WALL_C} strokeWidth={ctx.wallW} strokeLinecap="butt" />
                              <text x={roofCenter.x} y={roofCenter.y} textAnchor="middle" dominantBaseline="central"
                                fontSize={ctx.scale * 0.03} fill="#64748B" letterSpacing="0.08em" fontFamily="system-ui,sans-serif">ROOF</text>
                            </g>
                          )
                        : undefined}
                    </FloorPlanSVG>
                  </div>
                  <span className={cn('mt-2 text-center text-sm font-semibold', selected ? 'text-plot-700' : 'text-neutral-700')}>{cardLabel}</span>
                </button>
              )
            })}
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

      {/* The 2nd floor shows the plan here; the 3rd floor uses the option cards above. */}
      {!showFootprint && <FloorPlanSVG fd={fd} fit />}

      <p className="text-xs text-neutral-400 text-center">
        Openings are carried up from the 1st floor · tap Next for the chimney, staircase &amp; partitions.
      </p>
    </div>
  )
}
