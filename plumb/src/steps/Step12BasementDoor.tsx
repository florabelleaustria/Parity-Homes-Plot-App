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

// Front door always sits in the middle; back door goes left or right.
const POSITIONS = [
  { wall: 'front' as const, side: 'mid'   as const, label: 'Front (middle)' },
  { wall: 'rear'  as const, side: 'left'  as const, label: 'Back left'      },
  { wall: 'rear'  as const, side: 'right' as const, label: 'Back right'     },
]

/**
 * Basement step (no chimney/staircase/partitions). First asks about rear
 * windows, then about a door. The door can sit front/back × left/right and is
 * auto-placed clear of the front windows; it can then be dragged along its wall.
 */
export function Step12BasementDoor({ onSkip }: { onSkip?: () => void }) {
  const {
    activeFloorData, activeSurvey, activeFloor, activeStep,
    setBasementRearWindows, setBasementDoor, setStepNote,
  } = useSurveyStore()
  const fd = activeFloorData()
  const survey = activeSurvey()

  const [phase, setPhase] = useState<'rear' | 'q1' | 'q2' | 'place'>(
    survey?.basementDoor ? 'place' : survey?.basementRearWindows !== undefined ? 'q1' : 'rear')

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

  // Place a door of width wIn on `wall`, in the left/right-most gap that clears
  // the existing windows on that wall.
  const clearOffset = (wall: 'front' | 'rear', side: 'left' | 'right', wIn: number): number => {
    const len = wallLen(wall)
    const wins = fd.openings
      .filter(o => o.wall === wall && o.type === 'window')
      .map(o => ({ s: ftInToInches(o.offsetFromEdge), e: ftInToInches(o.offsetFromEdge) + ftInToInches(o.width) }))
      .sort((a, b) => a.s - b.s)
    const segs: [number, number][] = []
    let cur = 0
    for (const { s, e } of wins) { if (s - cur >= wIn) segs.push([cur, s]); cur = Math.max(cur, e) }
    if (len - cur >= wIn) segs.push([cur, len])
    if (!segs.length) return Math.max(0, Math.round((len - wIn) / 2))
    const seg = side === 'left' ? segs[0] : segs[segs.length - 1]
    const off = side === 'left' ? seg[0] : seg[1] - wIn
    return Math.max(0, Math.min(len - wIn, Math.round(off)))
  }

  const placeAt = (wall: 'front' | 'rear', side: 'mid' | 'left' | 'right') => {
    const width = survey.basementDoor?.width ?? { ft: 3, in: 0 }
    // Front door is centred (handled in the opening generator); rear left/right.
    const off = wall === 'front' ? 0 : clearOffset(wall, side === 'right' ? 'right' : 'left', ftInToInches(width))
    setBasementDoor({ wall, width, offset: inchesToFtIn(off) })
  }

  const bd = survey.basementDoor
  const activePos = (wall: 'front' | 'rear', side: 'mid' | 'left' | 'right') => {
    if (!bd || bd.wall !== wall) return false
    if (wall === 'front') return side === 'mid'
    const center = ftInToInches(bd.offset) + ftInToInches(bd.width) / 2
    return (center < wallLen(wall) / 2 ? 'left' : 'right') === side
  }

  const YesNo = ({ onYes, onNo }: { onYes: () => void; onNo: () => void }) => (
    <div className="flex gap-3">
      <button onClick={onYes}
        className="flex-1 py-4 rounded-2xl text-base font-semibold border-2 border-neutral-200 bg-white text-neutral-700 hover:border-plot-400 hover:bg-plot-50 hover:text-plot-700 transition-all">Yes</button>
      <button onClick={onNo}
        className="flex-1 py-4 rounded-2xl text-base font-semibold border-2 border-neutral-200 bg-white text-neutral-700 hover:border-plot-400 hover:bg-plot-50 hover:text-plot-700 transition-all">No</button>
    </div>
  )

  // ── REAR WINDOWS QUESTION ─────────────────────────────────────────
  if (phase === 'rear') {
    return (
      <div className="flex flex-col gap-5">
        <div>
          <h2 className="text-lg font-semibold text-neutral-900">Basement</h2>
          <p className="text-sm text-neutral-500 mt-0.5">
            Are there any window openings at the back of the basement?
            <span className="block text-xs text-neutral-400 mt-1">If yes, two windows aligned to the 1st floor are added.</span>
          </p>
        </div>
        <YesNo
          onYes={() => { setBasementRearWindows(true); setPhase('q1') }}
          onNo={() => { setBasementRearWindows(false); setPhase('q1') }}
        />
      </div>
    )
  }

  // ── DOOR Q1 ───────────────────────────────────────────────────────
  if (phase === 'q1') {
    return (
      <div className="flex flex-col gap-5">
        <div>
          <h2 className="text-lg font-semibold text-neutral-900">Basement Door</h2>
          <p className="text-sm text-neutral-500 mt-0.5">Is there an existing door in the basement?</p>
          <button onClick={() => setPhase('rear')} className="self-start text-xs text-neutral-400 underline mt-0.5">Back</button>
        </div>
        <YesNo onYes={() => setPhase('q2')} onNo={() => { setBasementDoor(undefined); onSkip?.() }} />
      </div>
    )
  }

  // ── DOOR Q2 ───────────────────────────────────────────────────────
  if (phase === 'q2') {
    return (
      <div className="flex flex-col gap-5">
        <div>
          <h2 className="text-lg font-semibold text-neutral-900">Basement Door</h2>
          <p className="text-sm text-neutral-500 mt-0.5">Are we going to keep the existing door?</p>
          <button onClick={() => setPhase('q1')} className="self-start text-xs text-neutral-400 underline mt-0.5">Back</button>
        </div>
        <YesNo onYes={() => { placeAt('front', 'mid'); setPhase('place') }} onNo={() => { setBasementDoor(undefined); onSkip?.() }} />
      </div>
    )
  }

  // ── PLACE ─────────────────────────────────────────────────────────
  if (!bd) return null

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h2 className="text-lg font-semibold text-neutral-900">Basement Door</h2>
        <p className="text-sm text-neutral-500 mt-0.5">
          A front door sits in the middle (between the windows); a back door goes
          left or right and can be dragged to fine-tune.
        </p>
        <button onClick={() => setPhase('q1')} className="self-start text-xs text-neutral-400 underline mt-0.5">Change answer</button>
      </div>

      {/* Position + width */}
      <div className="flex flex-col gap-3 rounded-2xl border border-neutral-200 bg-white p-4">
        <div className="grid grid-cols-3 gap-2">
          {POSITIONS.map(({ wall, side, label }) => (
            <button key={label} onClick={() => placeAt(wall, side)}
              className={cn('py-2.5 rounded-xl text-sm font-semibold border-2 transition-all',
                activePos(wall, side) ? 'border-plot-500 bg-plot-50 text-plot-700' : 'border-neutral-200 bg-white text-neutral-500 hover:border-plot-300')}>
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

      {/* Plan — the rear door can be dragged along its wall (front door is centred) */}
      <FloorPlanSVG fd={fd} hint={bd.wall === 'rear' ? 'Drag the door along the wall to position it' : undefined}>
        {(ctx) => {
          planDimsRef.current = { W: ctx.W, H: ctx.H }
          if (bd.wall !== 'rear') return null
          const wall = ctx.wallList.find(w => w.side === bd.wall)
          if (!wall) return null
          const wIn = ftInToInches(bd.width)
          const offIn = ftInToInches(bd.offset)
          const cx = wall.x1 + wall.ux * (offIn + wIn / 2)
          const cy = wall.y1 + wall.uy * (offIn + wIn / 2)
          const hh = Math.max(ctx.scale * 0.05, 16)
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
          placeholder="Anything else worth recording about the basement…"
          rows={3}
          className="w-full mt-2 border border-neutral-300 rounded-xl px-3 py-2.5 text-sm text-neutral-900 placeholder-neutral-400 focus:outline-none focus:ring-2 focus:ring-plot-300 focus:border-plot-400 transition-all bg-white resize-none"
        />
      </div>
    </div>
  )
}
