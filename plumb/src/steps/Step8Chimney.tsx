import { useState, useCallback, useRef } from 'react'
import { useSurveyStore } from '@/store/useSurveyStore'
import { FloorPlanSVG } from '@/components/FloorPlanSVG'
import type { PlanCtx } from '@/components/FloorPlanSVG'
import { FtInInput } from '@/components/FtInInput'
import { PhotoStrip } from '@/components/PhotoStrip'
import { ftInToInches, inchesToFtIn, ftInLabel, photoList, chimneyGapNames as gapNames } from '@/types/survey'
import type { FtIn } from '@/types/survey'
import { X, Plus, RotateCcw, RotateCw, Trash2 } from 'lucide-react'
import { fitBox, spineWall, boxFits, wallHit } from '@/lib/planFit'
import type { Pt } from '@/lib/planFit'
import type { ChimneyData } from '@/types/survey'

/** On-plan half extents of a chimney (a quarter turn swaps them). */
function chimneyExtents(ch: Pick<ChimneyData, 'length' | 'thickness' | 'rotation'>) {
  const hw = ftInToInches(ch.thickness) / 2, hl = ftInToInches(ch.length) / 2
  const vert = (ch.rotation ?? 0) === 0 || ch.rotation === 180
  return { halfX: vert ? hw : hl, halfY: vert ? hl : hw }
}

const CHIMNEY_C = '#9A6440'
const DIM_C     = '#A69C90'
const ACCENT    = '#5175A9'
const DEMO_C    = '#C25B2C'   // chimney to be demolished (dashed on the plan)

function svgPt(svg: SVGSVGElement | null, cx: number, cy: number) {
  if (!svg) return null
  const pt = svg.createSVGPoint(); pt.x = cx; pt.y = cy
  const ctm = svg.getScreenCTM(); if (!ctm) return null
  return pt.matrixTransform(ctm.inverse())
}

export function Step8Chimney({ onAnsweredNo }: { onAnsweredNo?: () => void }) {
  const { activeFloorData, setNoChimneys, addChimney, updateChimney, removeChimney } = useSurveyStore()
  const fd = activeFloorData()


  const [addSheet, setAddSheet] = useState(false)
  const [newLength,    setNewLength]    = useState<FtIn>(inchesToFtIn(24))
  const [newThickness, setNewThickness] = useState<FtIn>(inchesToFtIn(12))
  // Quick-edit sheet — dimension chips on plan
  const [quickEdit, setQuickEdit] = useState<{ id: string; field: 'length' | 'thickness'; val: FtIn } | null>(null)
  // Gap annotation edit sheet — purely stores a label, never moves the chimney
  const [gapEdit, setGapEdit] = useState<{ id: string; field: 'gapAbove' | 'gapBelow'; val: FtIn } | null>(null)
  const draggedRef = useRef<Set<string>>(new Set())
  // Plan geometry from the last render — keeps chimneys inside the outline.
  const planRef = useRef<{ W: number; H: number; points: Pt[]; inset: number } | null>(null)

  // Hooks must run unconditionally on every render — compute this before
  // any early return so the question phase and the placement phase call
  // the exact same hooks in the same order.
  const chimneys = (fd?.interiorFeatures.chimneys ?? []).filter(c => typeof c.xPct === 'number')

  // ── drag ──────────────────────────────────────────────────────────
  const startDrag = useCallback((
    e: React.MouseEvent | React.TouchEvent, ctx: PlanCtx, chId: string,
  ) => {
    e.stopPropagation()
    const svgEl = ctx.svgRef.current
    const W = ctx.W, H = ctx.H
    const ch = chimneys.find(c => c.id === chId); if (!ch) return
    const getClient = (ev: MouseEvent | TouchEvent) =>
      'touches' in ev ? { x: ev.touches[0].clientX, y: ev.touches[0].clientY }
                      : { x: (ev as MouseEvent).clientX, y: (ev as MouseEvent).clientY }
    const p0 = svgPt(svgEl, getClient(e.nativeEvent).x, getClient(e.nativeEvent).y)
    if (!p0) return
    const dx = p0.x - ch.xPct * W, dy = p0.y - ch.yPct * H
    const points = ctx.shape.points as Pt[], inset = ctx.wallW / 2
    const { halfX, halfY } = chimneyExtents(ch)
    let moved = false
    const onMove = (ev: MouseEvent | TouchEvent) => {
      moved = true; draggedRef.current.add(chId)
      const c = getClient(ev)
      const sp = svgPt(svgEl, c.x, c.y); if (!sp) return
      const fit = fitBox(halfX, halfY, sp.x - dx, sp.y - dy, points, inset)
      updateChimney(chId, { xPct: fit.x / W, yPct: fit.y / H })
    }
    const onUp = () => {
      window.removeEventListener('mousemove', onMove); window.removeEventListener('mouseup', onUp)
      window.removeEventListener('touchmove', onMove); window.removeEventListener('touchend', onUp)
      if (moved) setTimeout(() => draggedRef.current.delete(chId), 50)
    }
    window.addEventListener('mousemove', onMove); window.addEventListener('mouseup', onUp)
    window.addEventListener('touchmove', onMove, { passive: false }); window.addEventListener('touchend', onUp)
  }, [chimneys, updateChimney])

  if (!fd) return null

  // ── Not answered yet — ask first, like the staircase ───────────────
  if (fd.interiorFeatures.noChimneys === undefined && chimneys.length === 0) {
    return (
      <div className="flex flex-col gap-5">
        <div>
          <h2 className="text-lg font-semibold text-neutral-900">Chimney</h2>
          <p className="text-sm text-neutral-500 mt-0.5">Is there an existing chimney on this floor?</p>
        </div>
        <div className="flex gap-3">
          <button onClick={() => setNoChimneys(false)}
            className="flex-1 py-4 rounded-2xl text-base font-semibold border-2 border-neutral-200 bg-white text-neutral-700 hover:border-plot-400 hover:bg-plot-50 hover:text-plot-700 transition-all">
            Yes
          </button>
          <button onClick={() => { setNoChimneys(true); onAnsweredNo?.() }}
            className="flex-1 py-4 rounded-2xl text-base font-semibold border-2 border-neutral-200 bg-white text-neutral-700 hover:border-plot-400 hover:bg-plot-50 hover:text-plot-700 transition-all">
            No
          </button>
        </div>
      </div>
    )
  }

  // ── Answered "No" — nothing more to place; just a confirmation + Next ─
  if (fd.interiorFeatures.noChimneys && chimneys.length === 0) {
    return (
      <div className="flex flex-col gap-5">
        <div>
          <h2 className="text-lg font-semibold text-neutral-900">Chimney</h2>
          <p className="text-sm text-neutral-500 mt-0.5">No chimney on this floor.</p>
          <button onClick={() => setNoChimneys(false)}
            className="mt-3 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border-2 border-plot-300 bg-plot-50 text-sm font-semibold text-plot-700 hover:bg-plot-100">
            <Plus size={15} /> There is a chimney — place it
          </button>
        </div>
      </div>
    )
  }

  // ── helpers ────────────────────────────────────────────────────────
  // Any change that turns or resizes a chimney re-fits it inside the outline.
  const updateFit = (id: string, patch: Partial<Omit<ChimneyData, 'id'>>) => {
    const ch = chimneys.find(c => c.id === id), g = planRef.current
    if (!ch || !g) { updateChimney(id, patch); return }
    const next = { ...ch, ...patch }
    const { halfX, halfY } = chimneyExtents(next)
    const c = fitBox(halfX, halfY, next.xPct * g.W, next.yPct * g.H, g.points, g.inset)
    updateChimney(id, { ...patch, xPct: c.x / g.W, yPct: c.y / g.H })
  }

  const rotateChimney = (id: string, dir: 1 | -1) => {
    const ch = chimneys.find(c => c.id === id); if (!ch) return
    const r = (((ch.rotation ?? 0) + dir * 90) % 360 + 360) % 360 as 0 | 90 | 180 | 270
    updateFit(id, { rotation: r })
  }

  // New chimneys line up along the full-depth side wall (where rowhouse
  // chimneys sit), at the first free spot down the house, inside the outline.
  const confirmAdd = () => {
    if (fd.interiorFeatures.noChimneys) setNoChimneys(false)
    const g = planRef.current
    let xPct = 0.5, yPct = 0.3
    if (g) {
      const { halfX, halfY } = chimneyExtents({ length: newLength, thickness: newThickness, rotation: 0 })
      const spine = spineWall(g.points)
      const x = spine.x + spine.inward * (halfX + g.inset)
      const clear = (cx: number, cy: number) => chimneys.every(o => {
        const e = chimneyExtents(o)
        return Math.abs(o.xPct * g.W - cx) >= e.halfX + halfX + 6 || Math.abs(o.yPct * g.H - cy) >= e.halfY + halfY + 12
      })
      const slots = [0.2, 0.4, 0.6, 0.8, 0.3, 0.5, 0.7, 0.1, 0.9].map(f => spine.y1 + (spine.y2 - spine.y1) * f)
      const spot = slots.map(y => fitBox(halfX, halfY, x, y, g.points, g.inset))
        .find(c => clear(c.x, c.y) && boxFits(g.points, c.x, c.y, halfX + g.inset, halfY + g.inset))
        ?? fitBox(halfX, halfY, g.W / 2, g.H / 2, g.points, g.inset)
      xPct = spot.x / g.W; yPct = spot.y / g.H
    }
    addChimney({ xPct, yPct, length: newLength, thickness: newThickness, rotation: 0 })
    setAddSheet(false)
  }

  return (
    <div className="flex flex-col gap-5">

      {/* ── SECTION 1: Chimney Placement ─────────────────────────── */}
      <div>
        <h2 className="text-lg font-semibold text-neutral-900">Existing Chimneys</h2>
        <p className="text-sm text-neutral-500 mt-0.5">
          Place every existing chimney on the plan — its location goes on the demolition plan.
          Then say whether each one is retained or demolished.
        </p>
        {chimneys.length === 0 && (
          <button onClick={() => { setNoChimneys(true); onAnsweredNo?.() }}
            className="mt-2 px-3 py-1.5 rounded-lg border border-neutral-200 bg-white text-xs font-semibold text-neutral-600 hover:border-neutral-300">
            No chimney on this floor
          </button>
        )}
      </div>

      <FloorPlanSVG fd={fd}
        hint={chimneys.length === 0 ? 'Tap "+ Add Chimney" to place a chimney' : 'Drag to reposition'}
      >
        {(ctx) => {
          const { W, H, scale } = ctx
          planRef.current = { W, H, points: ctx.shape.points as Pt[], inset: ctx.wallW / 2 }
          const fs = scale * 0.030

          /** Small tappable pill chip */
          const Chip = (label: string, cx: number, cy: number, dark: boolean, onClick: () => void) => {
            const tw = label.length * fs * 0.58 + fs * 0.8
            const th = fs * 1.45
            return (
              <g style={{ cursor: 'pointer' }} onClick={e => { e.stopPropagation(); onClick() }}>
                <rect x={cx-tw/2} y={cy-th/2} width={tw} height={th} rx={th/2}
                  fill={dark ? CHIMNEY_C : 'white'} stroke={dark ? CHIMNEY_C : DIM_C}
                  strokeWidth={scale*0.004} />
                <text x={cx} y={cy} textAnchor="middle" dominantBaseline="central"
                  fontSize={fs} fontWeight="600" fontFamily="system-ui,sans-serif"
                  fill={dark ? 'white' : ACCENT}>{label}</text>
              </g>
            )
          }

          return (
            <>
              {chimneys.map((ch) => {
                const rot = ch.rotation ?? 0
                const cx = ch.xPct * W, cy = ch.yPct * H
                const hw = ftInToInches(ch.thickness) / 2
                const hl = ftInToInches(ch.length) / 2
                const { halfX, halfY } = chimneyExtents(ch)
                const chipPad = fs * 1.3

                return (
                  <g key={ch.id}>
                    {/* Chimney body — plain rectangle (no label) */}
                    <g transform={`translate(${cx} ${cy}) rotate(${rot})`}>
                      {ch.action === 'demolish'
                        ? <rect x={-hw} y={-hl} width={hw*2} height={hl*2} fill={DEMO_C} fillOpacity={0.12}
                            stroke={DEMO_C} strokeWidth={scale*0.006} strokeDasharray={`${scale*0.012} ${scale*0.008}`} />
                        : <rect x={-hw} y={-hl} width={hw*2} height={hl*2} fill={CHIMNEY_C} opacity={0.9} />}
                    </g>

                    {/* Length runs along the chimney's long side, thickness across it — so
                        a quarter turn moves each chip to the side it now measures. */}
                    {(() => {
                      const vert = rot === 0 || rot === 180
                      // Side chips keep their near edge clear of the chimney, whatever the label width.
                      const sideX = (label: string) => cx + halfX + fs * 0.45 + (label.length * fs * 0.58 + fs * 0.8) / 2
                      const thick = Chip(ftInLabel(ch.thickness),
                        vert ? cx - halfX * 0.4 : sideX(ftInLabel(ch.thickness)),
                        vert ? cy - halfY - chipPad : cy,
                        true, () => setQuickEdit({ id: ch.id, field: 'thickness', val: ch.thickness }))
                      const len = Chip(ftInLabel(ch.length),
                        vert ? sideX(ftInLabel(ch.length)) : cx,
                        vert ? cy : cy + halfY + chipPad,
                        true, () => setQuickEdit({ id: ch.id, field: 'length', val: ch.length }))
                      return <>{thick}{len}</>
                    })()}

                    {/* Gaps, once measured: a dashed line from the chimney's end to the
                        wall it's measured to (tap to edit). Empty gaps draw nothing. */}
                    {(() => {
                      const vert = rot === 0 || rot === 180
                      const pts = ctx.shape.points as Pt[]
                      const ends: { field: 'gapAbove' | 'gapBelow'; from: number; dir: 'up' | 'down' | 'left' | 'right' }[] = vert
                        ? [{ field: 'gapAbove', from: cy - halfY, dir: 'up' }, { field: 'gapBelow', from: cy + halfY, dir: 'down' }]
                        : [{ field: 'gapAbove', from: cx - halfX, dir: 'left' }, { field: 'gapBelow', from: cx + halfX, dir: 'right' }]
                      return ends.map(({ field, from, dir }) => {
                        const v = ch[field]
                        if (!v || ftInToInches(v) <= 0) return null
                        const to = wallHit(pts, from, vert ? cx : cy, dir)
                        if (to == null) return null
                        const label = ftInLabel(v)
                        const tw = label.length * fs * 0.58 + fs * 0.8, th = fs * 1.4
                        const mid = (from + to) / 2
                        const [x1, y1, x2, y2] = vert ? [cx, from, cx, to] : [from, cy, to, cy]
                        const [lx, ly] = vert ? [cx, mid] : [mid, cy]
                        return (
                          <g key={field} style={{ cursor: 'pointer' }}
                            onClick={e => { e.stopPropagation(); setGapEdit({ id: ch.id, field, val: v }) }}>
                            <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={DIM_C} strokeWidth={scale * 0.004}
                              strokeDasharray={`${fs * 0.45} ${fs * 0.3}`} />
                            <rect x={lx - tw / 2} y={ly - th / 2} width={tw} height={th} rx={th / 2}
                              fill="white" stroke={DIM_C} strokeWidth={scale * 0.004} />
                            <text x={lx} y={ly} textAnchor="middle" dominantBaseline="central"
                              fontSize={fs * 0.88} fontWeight="600" fill="#7A736B" fontFamily="system-ui,sans-serif">{label}</text>
                          </g>
                        )
                      })
                    })()}

                    {/* Drag handle */}
                    <rect x={cx-halfX} y={cy-halfY} width={halfX*2} height={halfY*2}
                      fill="transparent" style={{ cursor: 'grab' }}
                      onMouseDown={e => startDrag(e, ctx, ch.id)}
                      onTouchStart={e => startDrag(e, ctx, ch.id)}
                      onClick={e => e.stopPropagation()} />

                    {/* ✥ move hint */}
                    <text x={cx-halfX+scale*0.04} y={cy-halfY+scale*0.05}
                      fontSize={scale*0.03} fill="white" opacity={0.5}
                      fontFamily="system-ui,sans-serif" style={{ pointerEvents: 'none' }}>✥</text>
                  </g>
                )
              })}
            </>
          )
        }}
      </FloorPlanSVG>

      <button onClick={() => { setNewLength(inchesToFtIn(24)); setNewThickness(inchesToFtIn(12)); setAddSheet(true) }}
        className="flex items-center justify-center gap-2 w-full py-2.5 border-2 border-dashed border-plot-300 text-plot-600 rounded-xl text-sm font-semibold hover:bg-plot-50 transition-colors">
        <Plus size={15} /> Add Chimney
      </button>

      {/* ── SECTION 2: Chimney Dimensions ────────────────────────── */}
      {chimneys.length > 0 && (
        <div className="flex flex-col gap-3 mt-1">
          <div className="border-t border-neutral-200 pt-4">
            <h3 className="text-base font-semibold text-neutral-900">Chimney Dimensions</h3>
            <p className="text-sm text-neutral-500 mt-0.5">Retain or demolish, then the measurements and gaps for each chimney.</p>
          </div>

          {chimneys.map((ch, idx) => {

            return (
              <div key={ch.id} className="bg-white border border-neutral-200 rounded-xl p-4 flex flex-col gap-3">
                {/* Header */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="w-3 h-3 rounded-sm flex-shrink-0" style={{ background: CHIMNEY_C }} />
                    <span className="text-sm font-semibold text-neutral-800">Chimney #{idx + 1}</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <button onClick={() => rotateChimney(ch.id, -1)}
                      className="p-1.5 text-neutral-400 hover:text-neutral-700 transition-colors">
                      <RotateCcw size={13} />
                    </button>
                    <span className="text-xs text-neutral-400 w-7 text-center">{ch.rotation ?? 0}°</span>
                    <button onClick={() => rotateChimney(ch.id, 1)}
                      className="p-1.5 text-neutral-400 hover:text-neutral-700 transition-colors">
                      <RotateCw size={13} />
                    </button>
                    <button onClick={() => removeChimney(ch.id)}
                      className="p-1.5 text-red-400 hover:text-red-600 transition-colors ml-1">
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>

                {/* Retain or demolish — required, feeds the demolition plan */}
                <div className="flex flex-col gap-1.5">
                  <p className="text-sm text-neutral-700">Are we going to retain or demolish this existing chimney?</p>
                  <div className="grid grid-cols-2 gap-2">
                    {([['retain', 'Retain'], ['demolish', 'Demolish']] as const).map(([val, lbl]) => (
                      <button key={val} onClick={() => updateChimney(ch.id, { action: val })}
                        className={'py-2 rounded-xl text-sm font-semibold border-2 transition-all ' + (ch.action === val
                          ? val === 'demolish' ? 'border-red-500 bg-red-50 text-red-700' : 'border-plot-500 bg-plot-50 text-plot-700'
                          : 'border-neutral-200 bg-white text-neutral-500 hover:border-plot-300')}>
                        {lbl}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Size */}
                <div className="flex flex-wrap items-end gap-x-4 gap-y-2">
                  <FtInInput compact label="Length" value={ch.length}
                    onChange={v => updateFit(ch.id, { length: v })} />
                  <FtInInput compact label="Thickness" value={ch.thickness}
                    onChange={v => updateFit(ch.id, { thickness: v })} />
                </div>

                {/* Gap annotations */}
                <p className="text-xs font-medium text-neutral-500 -mb-1">Gap measurements</p>
                <div className="flex flex-wrap items-end gap-x-4 gap-y-2">
                  <FtInInput compact label={gapNames(ch.rotation)[0]}
                    value={ch.gapAbove ?? { ft: 0, in: 0 }}
                    onChange={v => updateChimney(ch.id, { gapAbove: v })} />
                  <FtInInput compact label={gapNames(ch.rotation)[1]}
                    value={ch.gapBelow ?? { ft: 0, in: 0 }}
                    onChange={v => updateChimney(ch.id, { gapBelow: v })} />
                </div>

                {/* Chimney photos (any number) */}
                <PhotoStrip photos={photoList(ch)} label="Add chimney photo"
                  onChange={photos => updateChimney(ch.id, { photoUrls: photos, photoUrl: undefined })} />
              </div>
            )
          })}
        </div>
      )}

      {/* ── Gap annotation edit sheet ─────────────────────────────── */}
      {gapEdit && (
        <>
          <div className="fixed inset-0 z-30 bg-black/20" onClick={() => setGapEdit(null)} />
          <div className="fixed bottom-0 left-0 right-0 z-40">
            <div className="bg-white rounded-t-2xl shadow-2xl border-t border-neutral-200 p-4 max-w-2xl mx-auto">
              <div className="flex items-center justify-between mb-3">
                <span className="text-sm font-semibold text-neutral-900">
                  {gapNames(chimneys.find(c => c.id === gapEdit.id)?.rotation)[gapEdit.field === 'gapAbove' ? 0 : 1]}
                </span>
                <button onClick={() => setGapEdit(null)}><X size={16} className="text-neutral-400" /></button>
              </div>
              <FtInInput
                label={gapNames(chimneys.find(c => c.id === gapEdit.id)?.rotation)[gapEdit.field === 'gapAbove' ? 0 : 1]}
                value={gapEdit.val}
                onChange={v => setGapEdit(g => g ? { ...g, val: v } : null)}
              />
              <button
                onClick={() => {
                  // Purely stores annotation — never touches xPct/yPct
                  updateChimney(gapEdit.id, { [gapEdit.field]: gapEdit.val })
                  setGapEdit(null)
                }}
                className="mt-4 w-full bg-plot-500 hover:bg-plot-600 text-white py-2.5 rounded-xl text-sm font-semibold transition-colors">
                Done
              </button>
            </div>
          </div>
        </>
      )}

      {/* ── Quick edit sheet (from plan chips) ───────────────────── */}
      {quickEdit && (() => {
        const label = quickEdit.field === 'length' ? 'Chimney Length' : 'Chimney Thickness'
        return (
          <>
            <div className="fixed inset-0 z-30 bg-black/20" onClick={() => setQuickEdit(null)} />
            <div className="fixed bottom-0 left-0 right-0 z-40">
              <div className="bg-white rounded-t-2xl shadow-2xl border-t border-neutral-200 p-4 max-w-2xl mx-auto">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-sm font-semibold text-neutral-900">{label}</span>
                  <button onClick={() => setQuickEdit(null)}><X size={16} className="text-neutral-400" /></button>
                </div>
                <FtInInput label={label} value={quickEdit.val}
                  onChange={v => setQuickEdit(q => q ? { ...q, val: v } : null)} />
                <button
                  onClick={() => {
                    updateFit(quickEdit.id, { [quickEdit.field]: quickEdit.val })
                    setQuickEdit(null)
                  }}
                  className="mt-4 w-full bg-plot-500 hover:bg-plot-600 text-white py-2.5 rounded-xl text-sm font-semibold transition-colors">
                  Done
                </button>
              </div>
            </div>
          </>
        )
      })()}

      {/* ── Add chimney sheet ─────────────────────────────────────── */}
      {addSheet && (
        <>
          <div className="fixed inset-0 z-30 bg-black/20" onClick={() => setAddSheet(false)} />
          <div className="fixed bottom-0 left-0 right-0 z-40">
            <div className="bg-white rounded-t-2xl shadow-2xl border-t border-neutral-200 p-4 max-w-2xl mx-auto">
              <div className="flex items-center justify-between mb-4">
                <span className="text-sm font-semibold text-neutral-900">Add Chimney</span>
                <button onClick={() => setAddSheet(false)}><X size={16} className="text-neutral-400" /></button>
              </div>
              <p className="text-xs text-neutral-500 mb-2">Length = along its long side (usually along the wall). Thickness = its short side, out from the wall. Rotate it on the plan afterwards if it runs sideways.</p>
              <div className="flex flex-wrap items-end gap-x-4 gap-y-2 mb-4">
                <FtInInput compact label="Length" value={newLength} onChange={setNewLength} />
                <FtInInput compact label="Thickness" value={newThickness} onChange={setNewThickness} />
              </div>
              <button onClick={confirmAdd}
                className="w-full bg-plot-500 hover:bg-plot-600 text-white py-2.5 rounded-xl text-sm font-semibold transition-colors">
                Place on Plan
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
