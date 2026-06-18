import { useState, useCallback, useRef } from 'react'
import { useSurveyStore } from '@/store/useSurveyStore'
import { FloorPlanSVG } from '@/components/FloorPlanSVG'
import type { PlanCtx } from '@/components/FloorPlanSVG'
import { FtInInput } from '@/components/FtInInput'
import { inchesToFtIn, ftInLabel } from '@/types/survey'
import { Trash2 } from 'lucide-react'

const PART_C = '#0E8C87'   // teal interior partition

const clamp = (v: number) => Math.max(0.02, Math.min(0.98, v))

function svgPointOf(svg: SVGSVGElement | null, cx: number, cy: number) {
  if (!svg) return null
  const pt = svg.createSVGPoint(); pt.x = cx; pt.y = cy
  const ctm = svg.getScreenCTM(); if (!ctm) return null
  return pt.matrixTransform(ctm.inverse())
}

/**
 * Interior partitions step. Yes/No first, then draw each wall by tapping its
 * start point and its end point on the plan. Endpoints can be dragged to nudge,
 * and each wall carries a measured length.
 */
export function Step10Partitions({ onSkip }: { onSkip?: () => void }) {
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
  // First tap of a new wall (SVG/inch coords); null = waiting for a start point.
  const [pendingStart, setPendingStart] = useState<{ x: number; y: number } | null>(null)
  const planDimsRef = useRef<{ W: number; H: number } | null>(null)

  // Drag one endpoint of an existing wall.
  const startDragEnd = useCallback((
    e: React.MouseEvent | React.TouchEvent, ctx: PlanCtx, id: string, which: 1 | 2,
  ) => {
    e.stopPropagation()
    const svgEl = ctx.svgRef.current; const W = ctx.W, H = ctx.H
    const getP = (ev: MouseEvent | TouchEvent) => {
      const cl = 'touches' in ev ? ev.touches[0] : ev
      return svgPointOf(svgEl, cl.clientX, cl.clientY)
    }
    const onMove = (ev: MouseEvent | TouchEvent) => {
      const sp = getP(ev); if (!sp) return
      const xPct = clamp(sp.x / W), yPct = clamp(sp.y / H)
      updatePartition(id, which === 1 ? { x1Pct: xPct, y1Pct: yPct } : { x2Pct: xPct, y2Pct: yPct })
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
  const note = activeSurvey()?.stepNotes?.[noteKey]?.note ?? ''

  // Tap to draw: first tap = start, second tap = end → commit the wall.
  const handlePlanClick = (x: number, y: number, W: number, H: number) => {
    planDimsRef.current = { W, H }
    if (!pendingStart) { setPendingStart({ x, y }); return }
    const lenIn = Math.hypot(x - pendingStart.x, y - pendingStart.y)
    if (lenIn < 12) { setPendingStart({ x, y }); return }   // too close — reset the start
    addPartition({
      x1Pct: clamp(pendingStart.x / W), y1Pct: clamp(pendingStart.y / H),
      x2Pct: clamp(x / W), y2Pct: clamp(y / H),
      length: inchesToFtIn(Math.round(lenIn)),
    })
    setPendingStart(null)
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
            onClick={() => { setNoPartitions(true); onSkip?.() }}
            className="flex-1 py-4 rounded-2xl text-base font-semibold border-2 border-neutral-200 bg-white text-neutral-700 hover:border-plot-400 hover:bg-plot-50 hover:text-plot-700 transition-all">
            No
          </button>
        </div>
      </div>
    )
  }

  // ── PHASE: PLACE ──────────────────────────────────────────────────
  return (
    <div className="flex flex-col gap-5">
      <div>
        <h2 className="text-lg font-semibold text-neutral-900">Interior Partitions</h2>
        <p className="text-sm text-neutral-500 mt-0.5">
          Tap where a wall starts, then tap where it ends. Drag an end dot to nudge it.
        </p>
        <button onClick={() => setPhase('question')}
          className="self-start text-xs text-neutral-400 underline mt-0.5">
          Change answer
        </button>
      </div>

      <FloorPlanSVG fd={fd} onPlanClick={handlePlanClick}
        hint={pendingStart ? 'Tap the wall’s end point' : 'Tap the wall’s start point'}>
        {(ctx) => {
          planDimsRef.current = { W: ctx.W, H: ctx.H }
          const { W, H, scale, wallW } = ctx
          const fs = scale * 0.03
          const r = scale * 0.013
          return (
            <>
              {partitions.map((p, i) => {
                const x1 = p.x1Pct * W, y1 = p.y1Pct * H
                const x2 = p.x2Pct * W, y2 = p.y2Pct * H
                const mx = (x1 + x2) / 2, my = (y1 + y2) / 2
                const label = ftInLabel(p.length ?? inchesToFtIn(Math.round(Math.hypot(x2 - x1, y2 - y1))))
                const tw = label.length * fs * 0.58 + fs * 0.8
                const th = fs * 1.4
                return (
                  <g key={p.id}>
                    <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={PART_C}
                      strokeWidth={Math.max(wallW * 0.8, 3)} strokeLinecap="round" />
                    {/* Length chip at the midpoint */}
                    <g style={{ pointerEvents: 'none' }}>
                      <rect x={mx - tw / 2} y={my - th / 2} width={tw} height={th} rx={th / 2}
                        fill="white" stroke={PART_C} strokeWidth={scale * 0.004} />
                      <text x={mx} y={my} textAnchor="middle" dominantBaseline="central"
                        fontSize={fs} fontWeight="600" fill={PART_C} fontFamily="system-ui,sans-serif">
                        {label}
                      </text>
                    </g>
                    {/* Draggable endpoints */}
                    {([[x1, y1, 1], [x2, y2, 2]] as const).map(([cx, cy, which]) => (
                      <circle key={which} cx={cx} cy={cy} r={r} fill="white" stroke={PART_C}
                        strokeWidth={scale * 0.006} style={{ cursor: 'grab' }}
                        onMouseDown={e => startDragEnd(e, ctx, p.id, which)}
                        onTouchStart={e => startDragEnd(e, ctx, p.id, which)}
                        onClick={e => e.stopPropagation()} />
                    ))}
                    {/* Number badge near the start */}
                    <text x={x1} y={y1 - r * 1.8} textAnchor="middle" fontSize={fs * 0.9}
                      fontWeight="700" fill={PART_C} fontFamily="system-ui,sans-serif"
                      style={{ pointerEvents: 'none' }}>{i + 1}</text>
                  </g>
                )
              })}

              {/* Pending start point */}
              {pendingStart && (
                <circle cx={pendingStart.x} cy={pendingStart.y} r={r * 1.1} fill={PART_C}
                  stroke="white" strokeWidth={scale * 0.005} style={{ pointerEvents: 'none' }} />
              )}
            </>
          )
        }}
      </FloorPlanSVG>

      {/* Wall list — measured lengths + delete */}
      {partitions.length > 0 && (
        <div className="flex flex-col gap-2">
          {partitions.map((p, i) => (
            <div key={p.id} className="flex items-center gap-3 bg-white border border-neutral-200 rounded-xl px-3 py-2">
              <span className="text-sm font-semibold text-neutral-700 w-14 flex-shrink-0">Wall {i + 1}</span>
              <div className="flex-1">
                <FtInInput compact label="Length"
                  value={p.length ?? { ft: 0, in: 0 }}
                  onChange={v => updatePartition(p.id, { length: v })} />
              </div>
              <button onClick={() => removePartition(p.id)}
                className="p-1.5 text-red-400 hover:text-red-600 transition-colors flex-shrink-0">
                <Trash2 size={14} />
              </button>
            </div>
          ))}
        </div>
      )}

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
