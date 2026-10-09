import { useState, useCallback, useRef } from 'react'
import { useSurveyStore } from '@/store/useSurveyStore'
import { FloorPlanSVG } from '@/components/FloorPlanSVG'
import type { PlanCtx } from '@/components/FloorPlanSVG'
import { VestibuleLayer } from '@/components/VestibuleLayer'
import { FtInInput } from '@/components/FtInInput'
import { PhotoStrip } from '@/components/PhotoStrip'
import { frontDoorWidthIn } from '@/lib/openingPresets'
import { ftInToInches, inchesToFtIn, ftInLabel, defaultOpeningDims, photoList } from '@/types/survey'
import type { FtIn, PartitionData } from '@/types/survey'
import { Trash2, Plus } from 'lucide-react'
import { cn } from '@/lib/utils'

const PART_C = '#5175A9'   // teal interior partition
const GRID = 6             // snap step (inches)
const SNAP = 10            // snap-to-wall tolerance (inches)
const snapG = (v: number) => Math.round(v / GRID) * GRID

type Pt = { x: number; y: number }

function svgPointOf(svg: SVGSVGElement | null, cx: number, cy: number) {
  if (!svg) return null
  const pt = svg.createSVGPoint(); pt.x = cx; pt.y = cy
  const ctm = svg.getScreenCTM(); if (!ctm) return null
  return pt.matrixTransform(ctm.inverse())
}

// Interior span of the footprint along a wall's axis, at a given cross-position.
// For 'h' we scan the vertical edges that cross y=cross; for 'v', the horizontal
// edges that cross x=cross. Inset by the wall thickness so ends meet the inner face.
function spanAt(points: Pt[], orientation: 'h' | 'v', cross: number, inset: number): [number, number] | null {
  const hits: number[] = []
  for (let i = 0; i < points.length; i++) {
    const a = points[i], b = points[(i + 1) % points.length]
    if (orientation === 'h') {
      if (Math.abs(a.x - b.x) < 0.5) {                      // vertical edge
        const lo = Math.min(a.y, b.y), hi = Math.max(a.y, b.y)
        if (cross >= lo - 0.5 && cross <= hi + 0.5) hits.push(a.x)
      }
    } else if (Math.abs(a.y - b.y) < 0.5) {                 // horizontal edge
      const lo = Math.min(a.x, b.x), hi = Math.max(a.x, b.x)
      if (cross >= lo - 0.5 && cross <= hi + 0.5) hits.push(a.y)
    }
  }
  if (hits.length < 2) return null
  const lo = Math.min(...hits) + inset, hi = Math.max(...hits) - inset
  return hi > lo ? [lo, hi] : null
}

// Snap a dragged/tapped centre to the grid + the footprint, anchoring an end to
// a wall when it's near, and fitting wall-to-wall once it reaches both faces.
function snapWall(p: PartitionData, rcx: number, rcy: number, W: number, H: number, points: Pt[], inset: number)
  : { cx: number; cy: number; length: FtIn } {
  const L = ftInToInches(p.length)
  if (p.orientation === 'h') {
    const cy = Math.max(GRID, Math.min(H - GRID, snapG(rcy)))
    let cx = snapG(rcx), length = p.length
    const span = spanAt(points, 'h', cy, inset)
    if (span) {
      const [lo, hi] = span, full = hi - lo, half = L / 2
      if (L >= full - 1) { cx = (lo + hi) / 2; length = inchesToFtIn(Math.round(full)) }
      else {
        if (Math.abs((cx - half) - lo) < SNAP) cx = lo + half
        else if (Math.abs((cx + half) - hi) < SNAP) cx = hi - half
        cx = Math.max(lo + half, Math.min(hi - half, cx))
      }
    }
    return { cx, cy, length }
  }
  const cx = Math.max(GRID, Math.min(W - GRID, snapG(rcx)))
  let cy = snapG(rcy), length = p.length
  const span = spanAt(points, 'v', cx, inset)
  if (span) {
    const [lo, hi] = span, full = hi - lo, half = L / 2
    if (L >= full - 1) { cy = (lo + hi) / 2; length = inchesToFtIn(Math.round(full)) }
    else {
      if (Math.abs((cy - half) - lo) < SNAP) cy = lo + half
      else if (Math.abs((cy + half) - hi) < SNAP) cy = hi - half
      cy = Math.max(lo + half, Math.min(hi - half, cy))
    }
  }
  return { cx, cy, length }
}

// A wall-to-wall partition at a cross position: 'h' at y=cross spans the
// building's width there, 'v' at x=cross spans its depth.
function fitFull(orientation: 'h' | 'v', cross: number, W: number, H: number, points: Pt[])
  : { cx: number; cy: number; length: FtIn } | null {
  const c = Math.max(0, Math.min(orientation === 'h' ? H : W, cross))
  // No inset: the outline is measured interior face to interior face, so a
  // wall-to-wall partition is exactly that measurement (16' 8" wide = 16' 8").
  const span = spanAt(points, orientation, c, 0)
  if (!span) return null
  const mid = (span[0] + span[1]) / 2
  const length = inchesToFtIn(Math.round(span[1] - span[0]))
  return orientation === 'h' ? { cx: mid, cy: c, length } : { cx: c, cy: mid, length }
}

// Endpoints of a wall in plan (inch) coords.
function ends(p: PartitionData, W: number, H: number) {
  const cx = p.xPct * W, cy = p.yPct * H
  const L = ftInToInches(p.length)
  return p.orientation === 'h'
    ? { x1: cx - L / 2, y1: cy, x2: cx + L / 2, y2: cy }
    : { x1: cx, y1: cy - L / 2, x2: cx, y2: cy + L / 2 }
}

/**
 * Interior partitions step. Yes/No first; then pick horizontal/vertical, enter
 * the length, and tap the plan to place it (snapped to the walls). Drag to
 * fine-tune; editing its length makes it a partial wall.
 */
export function Step10Partitions() {
  const {
    activeFloorData, activeFloor, activeStep, activeSurvey,
    setNoPartitions, addPartition, updatePartition, removePartition, setStepNote,
  } = useSurveyStore()
  const fd = activeFloorData()

  const [phase, setPhase] = useState<'question' | 'place'>(() => {
    const feat = fd?.interiorFeatures
    const parts = feat?.partitions ?? []
    return (feat?.noPartitions !== undefined || parts.length > 0) ? 'place' : 'question'
  })
  const [noSelected, setNoSelected] = useState(false)
  const [formOrient, setFormOrient] = useState<'h' | 'v'>('h')
  const [formLength, setFormLength] = useState<FtIn>({ ft: 0, in: 0 })
  // Geometry snapshot from the last render — used by drag + tap-to-place.
  const geomRef = useRef<{ W: number; H: number; points: Pt[]; inset: number } | null>(null)

  const startDrag = useCallback((
    e: React.MouseEvent | React.TouchEvent, ctx: PlanCtx, p: PartitionData,
  ) => {
    e.stopPropagation()
    const svgEl = ctx.svgRef.current; const W = ctx.W, H = ctx.H
    const points = ctx.shape.points as Pt[]; const inset = ctx.wallW * 0.5
    const getP = (ev: MouseEvent | TouchEvent) => {
      const cl = 'touches' in ev ? ev.touches[0] : ev
      return svgPointOf(svgEl, cl.clientX, cl.clientY)
    }
    const sp0 = getP('touches' in e.nativeEvent ? e.nativeEvent : e.nativeEvent as MouseEvent)
    if (!sp0) return
    const dx = sp0.x - p.xPct * W, dy = sp0.y - p.yPct * H
    const onMove = (ev: MouseEvent | TouchEvent) => {
      const sp = getP(ev); if (!sp) return
      const rx = sp.x - dx, ry = sp.y - dy
      const full = p.fullSpan ? fitFull(p.orientation, snapG(p.orientation === 'h' ? ry : rx), W, H, points) : null
      const { cx, cy, length } = full ?? snapWall(p, rx, ry, W, H, points, inset)
      updatePartition(p.id, { xPct: cx / W, yPct: cy / H, length })
    }
    const onUp = () => {
      window.removeEventListener('mousemove', onMove); window.removeEventListener('mouseup', onUp)
      window.removeEventListener('touchmove', onMove); window.removeEventListener('touchend', onUp)
    }
    window.addEventListener('mousemove', onMove); window.addEventListener('mouseup', onUp)
    window.addEventListener('touchmove', onMove, { passive: false }); window.addEventListener('touchend', onUp)
  }, [updatePartition])

  if (!fd) return null
  const partitions = fd.interiorFeatures.partitions ?? []
  const noteKey = `${activeFloor}-${activeStep}`
  const stepNote = activeSurvey()?.stepNotes?.[noteKey]
  const note = stepNote?.note ?? ''

  // Tap the plan where a wall is → a new wall-to-wall partition there.
  // Tap the plan → a wall of the entered length there, snapped to the grid and
  // walls (a length that fills the room becomes a wall-to-wall wall).
  const lengthSet = ftInToInches(formLength) > 0
  const handlePlanClick = (x: number, y: number, W: number, H: number) => {
    const g = geomRef.current; if (!g || !lengthSet) return
    const draft: PartitionData = { id: '', orientation: formOrient, length: formLength, xPct: x / W, yPct: y / H }
    const { cx, cy, length } = snapWall(draft, x, y, W, H, g.points, g.inset)
    const full = fitFull(formOrient, formOrient === 'h' ? cy : cx, W, H, g.points)
    const fills = !!full && ftInToInches(formLength) >= ftInToInches(full.length) - 1
    addPartition(fills && full
      ? { orientation: formOrient, length: full.length, xPct: full.cx / W, yPct: full.cy / H, fullSpan: true }
      : { orientation: formOrient, length, xPct: cx / W, yPct: cy / H })
  }

  const makeFull = (p: PartitionData) => {
    const g = geomRef.current; if (!g) return
    const full = fitFull(p.orientation, p.orientation === 'h' ? p.yPct * g.H : p.xPct * g.W, g.W, g.H, g.points)
    if (full) updatePartition(p.id, { xPct: full.cx / g.W, yPct: full.cy / g.H, length: full.length, fullSpan: true })
  }

  // ── PHASE: QUESTION ───────────────────────────────────────────────
  if (phase === 'question') {
    return (
      <div className="flex flex-col gap-5">
        <div>
          <h2 className="text-lg font-semibold text-neutral-900">Interior Partitions</h2>
          <p className="text-sm text-neutral-500 mt-0.5">
            Are there any interior partitions we need to keep on this floor?
          </p>
        </div>
        <div className="flex gap-3">
          <button
            onClick={() => { setNoPartitions(false); setPhase('place') }}
            className="flex-1 py-4 rounded-2xl text-base font-semibold border-2 border-neutral-200 bg-white text-neutral-700 hover:border-plot-400 hover:bg-plot-50 hover:text-plot-700 transition-all">
            Yes
          </button>
          <button
            onClick={() => { setNoPartitions(true); setNoSelected(true) }}
            className={`flex-1 py-4 rounded-2xl text-base font-semibold border-2 transition-all ${noSelected ? 'border-plot-500 bg-plot-50 text-plot-700' : 'border-neutral-200 bg-white text-neutral-700 hover:border-plot-400 hover:bg-plot-50 hover:text-plot-700'}`}>
            No
          </button>
        </div>
        {noSelected && (
          <p className="text-xs text-neutral-400">Press Next below when you're ready to continue.</p>
        )}
      </div>
    )
  }

  // ── PHASE: PLACE ──────────────────────────────────────────────────
  return (
    <div className="flex flex-col gap-5">
      <div>
        <h2 className="text-lg font-semibold text-neutral-900">Interior Partitions</h2>
        <p className="text-sm text-neutral-500 mt-0.5">
          Pick horizontal or vertical, enter the wall's length, then tap the plan to place it. Drag it to fine-tune.
        </p>
        <button onClick={() => setPhase('question')}
          className="self-start text-xs text-neutral-400 underline mt-0.5">
          Change answer
        </button>
      </div>

      {/* Next wall: 1) direction, 2) length, 3) tap the plan */}
      <div className="flex flex-col gap-3 rounded-2xl border border-neutral-200 bg-white p-4">
        <div className="flex gap-2">
          {([['h', 'Horizontal', 'side to side'], ['v', 'Vertical', 'front to back']] as const).map(([key, label, sub]) => (
            <button key={key} onClick={() => setFormOrient(key)}
              className={cn('flex-1 py-2 px-2 flex flex-col items-center rounded-xl text-sm font-semibold border-2 transition-all',
                formOrient === key ? 'border-plot-500 bg-plot-50 text-plot-700' : 'border-neutral-200 bg-white text-neutral-500 hover:border-plot-300')}>
              {label}<span className="text-xs font-normal opacity-70">{sub}</span>
            </button>
          ))}
        </div>
        <FtInInput compact label="Length" value={formLength} onChange={setFormLength} />
        <p className={cn('text-xs', lengthSet ? 'text-plot-700' : 'text-neutral-400')}>
          {lengthSet ? 'Now tap the plan where this wall is.' : 'Enter the length first, then tap the plan to place it.'}
        </p>
      </div>

      {/* Plan — tap to place the wall at that length; drag to fine-tune */}
      <FloorPlanSVG fd={fd} onPlanClick={handlePlanClick}
        hint={lengthSet ? 'Tap the plan to place the wall · drag a wall to move it' : 'Enter the length above first'}
        underlay={(ctx) => fd.interiorFeatures.vestibule ? (
          <VestibuleLayer
            vestibule={fd.interiorFeatures.vestibule}
            W={ctx.W} H={ctx.H} wallW={ctx.wallW} scale={ctx.scale}
            showLabel={false} showDoor
            doorWidthIn={frontDoorWidthIn(activeSurvey()?.openingDims ?? defaultOpeningDims(), ftInToInches(fd.interiorFeatures.vestibule.width))}
          />
        ) : null}>
        {(ctx) => {
          geomRef.current = { W: ctx.W, H: ctx.H, points: ctx.shape.points as Pt[], inset: ctx.wallW * 0.5 }
          const { W, H, scale, wallW } = ctx
          const fs = scale * 0.03
          return (
            <>
              {partitions.map((p, i) => {
                const { x1, y1, x2, y2 } = ends(p, W, H)
                const mx = (x1 + x2) / 2, my = (y1 + y2) / 2
                const label = ftInLabel(p.length)
                const tw = label.length * fs * 0.58 + fs * 0.8
                const th = fs * 1.4
                const lx = p.orientation === 'h' ? mx : mx + th
                const ly = p.orientation === 'h' ? my - th : my
                return (
                  <g key={p.id}>
                    <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={PART_C}
                      strokeWidth={Math.max(wallW * 0.8, 3)} strokeLinecap="round" />
                    {/* Fat transparent hit area for dragging */}
                    <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="transparent"
                      strokeWidth={Math.max(scale * 0.05, 16)} strokeLinecap="round"
                      style={{ cursor: 'grab' }}
                      onMouseDown={e => startDrag(e, ctx, p)}
                      onTouchStart={e => startDrag(e, ctx, p)}
                      onClick={e => e.stopPropagation()} />
                    {/* Length chip */}
                    <g style={{ pointerEvents: 'none' }}>
                      <rect x={lx - tw / 2} y={ly - th / 2} width={tw} height={th} rx={th / 2}
                        fill="white" stroke={PART_C} strokeWidth={scale * 0.004} />
                      <text x={lx} y={ly} textAnchor="middle" dominantBaseline="central"
                        fontSize={fs} fontWeight="600" fill={PART_C} fontFamily="system-ui,sans-serif">
                        {label}
                      </text>
                    </g>
                    <text x={x1} y={y1} dx={p.orientation === 'h' ? -fs : 0} dy={p.orientation === 'h' ? 0 : -fs}
                      textAnchor="middle" dominantBaseline="central" fontSize={fs * 0.9}
                      fontWeight="700" fill={PART_C} fontFamily="system-ui,sans-serif"
                      style={{ pointerEvents: 'none' }}>{i + 1}</text>
                  </g>
                )
              })}
            </>
          )
        }}
      </FloorPlanSVG>

      {/* Wall list */}
      {partitions.length > 0 && (
        <div className="flex flex-col gap-2">
          {partitions.map((p, i) => {
            return (
              <div key={p.id} className="flex flex-col gap-2 bg-white border border-neutral-200 rounded-xl px-3 py-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-neutral-700">
                    Wall {i + 1} <span className="font-normal text-neutral-400">· {p.orientation === 'h' ? 'Horizontal' : 'Vertical'}{p.fullSpan ? ' · wall to wall' : ''}</span>
                  </span>
                  <button onClick={() => removePartition(p.id)}
                    className="p-1.5 text-red-400 hover:text-red-600 transition-colors">
                    <Trash2 size={14} />
                  </button>
                </div>
                <div className="flex flex-wrap items-end gap-x-4 gap-y-2">
                  <FtInInput compact label="Length" value={p.length}
                    onChange={v => updatePartition(p.id, { length: v, fullSpan: false })} />
                </div>
                {!p.fullSpan && (
                  <button onClick={() => makeFull(p)}
                    className="self-start flex items-center gap-1 text-xs font-semibold text-plot-600 hover:text-plot-700">
                    <Plus size={12} /> Make wall to wall
                  </button>
                )}
              </div>
            )
          })}
        </div>
      )}

      {/* Photo */}
      <div className="rounded-2xl border border-neutral-200 bg-white p-4">
        <label className="text-sm font-semibold text-neutral-700 mb-2 block">Photos</label>
        <PhotoStrip photos={photoList(stepNote)} label="Add partitions photo"
          onChange={photos => setStepNote(noteKey, { photoUrls: photos, photoUrl: undefined })} />
      </div>

      {/* Additional notes */}
      <div className="rounded-2xl border border-neutral-200 bg-white p-4">
        <label className="text-sm font-semibold text-neutral-700">Additional notes</label>
        <textarea
          value={note}
          onChange={e => setStepNote(noteKey, { note: e.target.value })}
          placeholder="Anything else worth recording about the partitions…"
          rows={3}
          className="w-full mt-2 border border-neutral-300 rounded-xl px-3 py-2.5 text-sm text-neutral-900 placeholder-neutral-400 focus:outline-none focus:ring-2 focus:ring-plot-300 focus:border-plot-400 transition-all bg-white resize-none"
        />
      </div>
    </div>
  )
}
