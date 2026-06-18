import { useState, useCallback, useRef } from 'react'
import { useSurveyStore } from '@/store/useSurveyStore'
import { FloorPlanSVG } from '@/components/FloorPlanSVG'
import type { PlanCtx } from '@/components/FloorPlanSVG'
import { FtInInput } from '@/components/FtInInput'
import { ftInToInches, inchesToFtIn } from '@/types/survey'
import { getShapePoints } from '@/lib/geometry'
import { buildWalls } from '@/lib/planUtils'
import { cn } from '@/lib/utils'

const GRID = 6
const snapG = (v: number) => Math.round(v / GRID) * GRID

function svgPointOf(svg: SVGSVGElement | null, cx: number, cy: number) {
  if (!svg) return null
  const pt = svg.createSVGPoint(); pt.x = cx; pt.y = cy
  const ctm = svg.getScreenCTM(); if (!ctm) return null
  return pt.matrixTransform(ctm.inverse())
}

/**
 * Basement door step (basement only — no chimney/staircase/partitions there).
 * Asks if there's an existing door and whether to keep it; if so, the door is
 * placed on the front or rear wall and can be dragged along it.
 */
export function Step12BasementDoor({ onSkip }: { onSkip?: () => void }) {
  const { activeFloorData, activeSurvey, activeFloor, activeStep, setBasementDoor, setStepNote } = useSurveyStore()
  const fd = activeFloorData()
  const survey = activeSurvey()

  const [phase, setPhase] = useState<'q1' | 'q2' | 'place'>(survey?.basementDoor ? 'place' : 'q1')

  const startDrag = useCallback((e: React.MouseEvent | React.TouchEvent, ctx: PlanCtx, wallSide: string, widthIn: number) => {
    e.stopPropagation()
    const svgEl = ctx.svgRef.current
    const wall = ctx.wallList.find(w => w.side === wallSide); if (!wall) return
    const getP = (ev: MouseEvent | TouchEvent) => {
      const cl = 'touches' in ev ? ev.touches[0] : ev
      return svgPointOf(svgEl, cl.clientX, cl.clientY)
    }
    const onMove = (ev: MouseEvent | TouchEvent) => {
      const sp = getP(ev); if (!sp) return
      const along = (sp.x - wall.x1) * wall.ux + (sp.y - wall.y1) * wall.uy
      const off = Math.max(0, Math.min(wall.len - widthIn, snapG(along - widthIn / 2)))
      useSurveyStore.getState().setBasementDoor({ wall: wallSide as 'front' | 'rear', offset: inchesToFtIn(Math.round(off)), width: inchesToFtIn(Math.round(widthIn)) })
    }
    const onUp = () => {
      window.removeEventListener('mousemove', onMove); window.removeEventListener('mouseup', onUp)
      window.removeEventListener('touchmove', onMove); window.removeEventListener('touchend', onUp)
    }
    window.addEventListener('mousemove', onMove); window.addEventListener('mouseup', onUp)
    window.addEventListener('touchmove', onMove, { passive: false }); window.addEventListener('touchend', onUp)
  }, [])

  const planDimsRef = useRef<{ W: number; H: number } | null>(null)
  if (!fd || !survey) return null

  const noteKey = `${activeFloor}-${activeStep}`
  const note = survey.stepNotes?.[noteKey]?.note ?? ''
  const walls = buildWalls(getShapePoints(fd.layout, fd.mirrored, fd.outline))
  const wallLen = (side: 'front' | 'rear') => walls.find(w => w.side === side)?.len ?? 0
  const centeredOffset = (side: 'front' | 'rear', wIn: number) =>
    inchesToFtIn(Math.max(0, Math.round((wallLen(side) - wIn) / 2)))

  const startPlacing = () => setBasementDoor({ wall: 'front', width: { ft: 3, in: 0 }, offset: centeredOffset('front', 36) })

  const YesNo = ({ onYes, onNo }: { onYes: () => void; onNo: () => void }) => (
    <div className="flex gap-3">
      <button onClick={onYes}
        className="flex-1 py-4 rounded-2xl text-base font-semibold border-2 border-neutral-200 bg-white text-neutral-700 hover:border-plot-400 hover:bg-plot-50 hover:text-plot-700 transition-all">Yes</button>
      <button onClick={onNo}
        className="flex-1 py-4 rounded-2xl text-base font-semibold border-2 border-neutral-200 bg-white text-neutral-700 hover:border-plot-400 hover:bg-plot-50 hover:text-plot-700 transition-all">No</button>
    </div>
  )

  // ── Q1 ────────────────────────────────────────────────────────────
  if (phase === 'q1') {
    return (
      <div className="flex flex-col gap-5">
        <div>
          <h2 className="text-lg font-semibold text-neutral-900">Basement Door</h2>
          <p className="text-sm text-neutral-500 mt-0.5">Is there an existing door in the basement?</p>
        </div>
        <YesNo onYes={() => setPhase('q2')} onNo={() => { setBasementDoor(undefined); onSkip?.() }} />
      </div>
    )
  }

  // ── Q2 ────────────────────────────────────────────────────────────
  if (phase === 'q2') {
    return (
      <div className="flex flex-col gap-5">
        <div>
          <h2 className="text-lg font-semibold text-neutral-900">Basement Door</h2>
          <p className="text-sm text-neutral-500 mt-0.5">Are we going to keep the existing door?</p>
          <button onClick={() => setPhase('q1')} className="self-start text-xs text-neutral-400 underline mt-0.5">Back</button>
        </div>
        <YesNo onYes={() => { startPlacing(); setPhase('place') }} onNo={() => { setBasementDoor(undefined); onSkip?.() }} />
      </div>
    )
  }

  // ── PLACE ─────────────────────────────────────────────────────────
  const bd = survey.basementDoor
  if (!bd) return null

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h2 className="text-lg font-semibold text-neutral-900">Basement Door</h2>
        <p className="text-sm text-neutral-500 mt-0.5">
          Choose the wall and width, then drag the door along it to position.
        </p>
        <button onClick={() => setPhase('q1')} className="self-start text-xs text-neutral-400 underline mt-0.5">Change answer</button>
      </div>

      {/* Wall + width */}
      <div className="flex flex-col gap-3 rounded-2xl border border-neutral-200 bg-white p-4">
        <div className="flex gap-2">
          {([['front', 'Front'], ['rear', 'Back']] as const).map(([key, label]) => (
            <button key={key}
              onClick={() => setBasementDoor({ wall: key, width: bd.width, offset: centeredOffset(key, ftInToInches(bd.width)) })}
              className={cn('flex-1 py-2.5 rounded-xl text-sm font-semibold border-2 transition-all',
                bd.wall === key ? 'border-plot-500 bg-plot-50 text-plot-700' : 'border-neutral-200 bg-white text-neutral-500 hover:border-plot-300')}>
              {label}
            </button>
          ))}
        </div>
        <FtInInput compact label="Door width" value={bd.width}
          onChange={v => {
            const wIn = ftInToInches(v)
            const off = Math.max(0, Math.min(ftInToInches(bd.offset), wallLen(bd.wall) - wIn))
            setBasementDoor({ wall: bd.wall, width: v, offset: inchesToFtIn(Math.round(off)) })
          }} />
      </div>

      {/* Plan — drag the door along its wall */}
      <FloorPlanSVG fd={fd} hint="Drag the door along the wall to position it">
        {(ctx) => {
          planDimsRef.current = { W: ctx.W, H: ctx.H }
          const wall = ctx.wallList.find(w => w.side === bd.wall)
          if (!wall) return null
          const wIn = ftInToInches(bd.width)
          const offIn = ftInToInches(bd.offset)
          const cx = wall.x1 + wall.ux * (offIn + wIn / 2)
          const cy = wall.y1 + wall.uy * (offIn + wIn / 2)
          const hh = Math.max(ctx.scale * 0.05, 16)   // grab thickness across the wall
          return (
            <rect x={cx - wIn / 2} y={cy - hh / 2} width={wIn} height={hh}
              fill="transparent" style={{ cursor: 'grab' }}
              onMouseDown={e => startDrag(e, ctx, bd.wall, wIn)}
              onTouchStart={e => startDrag(e, ctx, bd.wall, wIn)} />
          )
        }}
      </FloorPlanSVG>

      {/* Additional notes */}
      <div className="rounded-2xl border border-neutral-200 bg-white p-4">
        <label className="text-sm font-semibold text-neutral-700">Additional notes</label>
        <textarea
          value={note}
          onChange={e => setStepNote(noteKey, { note: e.target.value })}
          placeholder="Anything else worth recording about the basement door…"
          rows={3}
          className="w-full mt-2 border border-neutral-300 rounded-xl px-3 py-2.5 text-sm text-neutral-900 placeholder-neutral-400 focus:outline-none focus:ring-2 focus:ring-plot-300 focus:border-plot-400 transition-all bg-white resize-none"
        />
      </div>
    </div>
  )
}
