import { useState, useCallback, useRef } from 'react'
import { useSurveyStore } from '@/store/useSurveyStore'
import { FloorPlanSVG } from '@/components/FloorPlanSVG'
import type { PlanCtx } from '@/components/FloorPlanSVG'
import { FtInInput } from '@/components/FtInInput'
import { ftInToInches, inchesToFtIn, ftInLabel } from '@/types/survey'
import type { StaircaseData, StaircaseType } from '@/types/survey'
import { Trash2, ChevronLeft, Plus } from 'lucide-react'
import { cn } from '@/lib/utils'

const STAIR_C = '#3A5FA3'

const TYPES: { key: StaircaseType; label: string; desc: string }[] = [
  { key: 'straight', label: 'Straight', desc: 'Single run' },
  { key: 'l-shaped', label: 'L-Shape',  desc: '90° turn'  },
  { key: 'u-shaped', label: 'U-Shape',  desc: 'U-turn'    },
]
const DIRECTIONS = [
  { label: '↑', rotation: 0   as const },
  { label: '→', rotation: 90  as const },
  { label: '↓', rotation: 180 as const },
  { label: '←', rotation: 270 as const },
]
const TYPE_DEFAULTS: Record<StaircaseType, { w: number; l: number }> = {
  'straight': { w: 36, l: 120 },
  'l-shaped': { w: 60, l: 72  },
  'u-shaped': { w: 84, l: 96  },
}

// ── Geometry ────────────────────────────────────────────────────────

function buildStaircase(type: StaircaseType, hw: number, hl: number) {
  const treads: string[] = []
  const numT  = Math.max(3, Math.round((hl * 2) / Math.max(hl * 0.15, 8)))
  const tStep = (hl * 2) / numT

  if (type === 'straight') {
    for (let i = 1; i < numT; i++) treads.push(`M ${-hw},${-hl + i * tStep} L ${hw},${-hl + i * tStep}`)
    return {
      outer: `M ${-hw},${-hl} L ${hw},${-hl} L ${hw},${hl} L ${-hw},${hl} Z`,
      treads,
      arrow: [{ x: 0, y: hl * 0.7 }, { x: 0, y: -hl * 0.7 }],
    }
  }
  if (type === 'l-shaped') {
    const lx = -hw, rx = hw, ty = -hl, by = hl
    const run = Math.min(hw, hl) * 0.9
    const ix = rx - run, iy = by - run
    const outer = [`M ${ix},${ty}`,`L ${rx},${ty}`,`L ${rx},${by}`,`L ${lx},${by}`,`L ${lx},${iy}`,`L ${ix},${iy}`,'Z'].join(' ')
    const vn = Math.max(2, Math.round((iy - ty) / tStep))
    for (let i = 1; i < vn; i++) treads.push(`M ${ix},${ty+i*(iy-ty)/vn} L ${rx},${ty+i*(iy-ty)/vn}`)
    const hn = Math.max(2, Math.round((ix - lx) / tStep))
    for (let i = 1; i < hn; i++) treads.push(`M ${lx+i*(ix-lx)/hn},${iy} L ${lx+i*(ix-lx)/hn},${by}`)
    for (let k = 1; k <= 3; k++) {
      const angle = (Math.PI / 2) * (k / 4)
      const reach = Math.hypot(rx - ix, by - iy)
      treads.push(`M ${ix},${iy} L ${Math.min(ix+Math.cos(angle)*reach,rx)},${Math.min(iy+Math.sin(angle)*reach,by)}`)
    }
    const cx2 = (ix+rx)/2, cy2 = (iy+by)/2
    return { outer, treads, arrow: [{x:lx+tStep*.6,y:cy2},{x:cx2,y:cy2},{x:cx2,y:ty+tStep*.6}] }
  }
  // u-shaped
  const aw = hw*0.42, bot = hl*0.24, aty = -hl, aby = hl-bot
  const outer = [
    `M ${-hw},${aty} L ${-hw+aw},${aty} L ${-hw+aw},${aby} L ${-hw},${aby} Z`,
    `M ${hw-aw},${aty} L ${hw},${aty} L ${hw},${aby} L ${hw-aw},${aby} Z`,
    `M ${-hw},${aby} L ${hw},${aby} L ${hw},${hl} L ${-hw},${hl} Z`,
  ].join(' ')
  const vn2 = Math.max(2, Math.round((aby-aty)/tStep))
  for (let i = 1; i < vn2; i++) {
    const y = aty+i*(aby-aty)/vn2
    treads.push(`M ${-hw},${y} L ${-hw+aw},${y}`, `M ${hw-aw},${y} L ${hw},${y}`)
  }
  const ty2 = (aby+hl)/2
  return {
    outer, treads,
    arrow: [{x:hw-aw/2,y:aty+tStep*.8},{x:hw-aw/2,y:ty2},{x:-(hw-aw/2),y:ty2},{x:-(hw-aw/2),y:aty+tStep*.8}],
  }
}

function halfExtents(s: { width: { ft: number; in: number }; length: { ft: number; in: number }; rotation: number }) {
  const hw = ftInToInches(s.width)/2, hl = ftInToInches(s.length)/2
  const v = s.rotation === 0 || s.rotation === 180
  return { halfX: v ? hw : hl, halfY: v ? hl : hw }
}

function svgPointOf(svg: SVGSVGElement|null, cx: number, cy: number) {
  if (!svg) return null
  const pt = svg.createSVGPoint(); pt.x = cx; pt.y = cy
  const ctm = svg.getScreenCTM(); if (!ctm) return null
  return pt.matrixTransform(ctm.inverse())
}

// Renders the stair shape centred at origin (caller applies translate)
function StairShape({ sc, wallW }: { sc: StaircaseData; wallW: number }) {
  const hw = ftInToInches(sc.width)/2, hl = ftInToInches(sc.length)/2
  const { outer, treads, arrow } = buildStaircase(sc.type, hw, hl)
  const sz = Math.max(hw,hl)*0.11
  const tip = arrow[arrow.length-1], prev = arrow[arrow.length-2]
  const len2 = Math.hypot(tip.x-prev.x,tip.y-prev.y)||1
  const ux=(tip.x-prev.x)/len2, uy=(tip.y-prev.y)/len2, px=-uy, py=ux
  return (
    <g transform={`rotate(${sc.rotation})${sc.flipped?' scale(-1,1)':''}`}>
      <path d={outer} fill={STAIR_C} fillRule="evenodd" opacity={0.13}
        stroke={STAIR_C} strokeWidth={Math.max(wallW*0.55,1.2)} strokeLinejoin="miter" />
      {treads.map((d,i) => <path key={i} d={d} fill="none" stroke={STAIR_C} strokeWidth={Math.max(wallW*0.28,0.8)} opacity={0.75} />)}
      <polyline points={arrow.map(p=>`${p.x},${p.y}`).join(' ')}
        fill="none" stroke={STAIR_C} strokeWidth={Math.max(wallW*0.28,1)}
        strokeLinejoin="round" strokeLinecap="round" opacity={0.9} />
      <path d={`M ${tip.x},${tip.y} L ${tip.x-ux*sz+px*sz*.5},${tip.y-uy*sz+py*sz*.5} L ${tip.x-ux*sz-px*sz*.5},${tip.y-uy*sz-py*sz*.5} Z`}
        fill={STAIR_C} opacity={0.9} />
    </g>
  )
}

// Dimension chips beside a staircase (width on the right, length below)
function DimChips({ sc, halfX, halfY, fs }: { sc: StaircaseData; halfX: number; halfY: number; fs: number }) {
  const wl = ftInLabel(sc.width), ll = ftInLabel(sc.length)
  const tw = (l: string) => l.length*fs*0.58+fs*0.8
  const th = fs*1.4
  return (
    <>
      <rect x={halfX+fs*.6-tw(wl)/2} y={-th/2} width={tw(wl)} height={th} rx={th/2} fill={STAIR_C} />
      <text x={halfX+fs*.6} y={0} textAnchor="middle" dominantBaseline="central"
        fontSize={fs} fontWeight="600" fill="white" fontFamily="system-ui,sans-serif">{wl}</text>
      <rect x={-tw(ll)/2} y={halfY+fs*.5} width={tw(ll)} height={th} rx={th/2} fill={STAIR_C} />
      <text x={0} y={halfY+fs*.5+th/2} textAnchor="middle" dominantBaseline="central"
        fontSize={fs} fontWeight="600" fill="white" fontFamily="system-ui,sans-serif">{ll}</text>
    </>
  )
}

// ── Component ────────────────────────────────────────────────────────

export function Step9Staircase({ onSkip }: { onSkip?: () => void }) {
  const { activeFloorData, setNoStaircases, addStaircase, updateStaircase, removeStaircase } = useSurveyStore()
  const fd = activeFloorData()

  // phase: 'question' = yes/no · 'list' = overview · 'edit' = position + dimensions
  const [phase, setPhase] = useState<'question'|'list'|'edit'>(() => {
    const feat = fd?.interiorFeatures
    const stairs = feat?.staircases ?? []
    return (feat?.noStaircases !== undefined || stairs.length > 0) ? 'list' : 'question'
  })
  const [activeId, setActiveId] = useState<string|null>(null)
  const planDimsRef = useRef<{ W: number; H: number }|null>(null)

  if (!fd) return null
  const staircases = fd.interiorFeatures.staircases ?? []
  // addStaircase generates the id internally; resolve '__last__' to the newest one.
  const resolvedId = activeId === '__last__' ? staircases[staircases.length-1]?.id ?? null : activeId
  const active = staircases.find(s => s.id === resolvedId) ?? null

  // Drop a default staircase at plan centre and jump straight into editing it.
  const addAndEdit = (type: StaircaseType = 'straight') => {
    const d = TYPE_DEFAULTS[type]
    addStaircase({ type, rotation: 0, flipped: false, xPct: 0.5, yPct: 0.5, width: inchesToFtIn(d.w), length: inchesToFtIn(d.l) })
    setActiveId('__last__')
    setPhase('edit')
  }
  const patch = (p: Partial<Omit<StaircaseData,'id'>>) => { if (active) updateStaircase(active.id, p) }

  // Tap the plan to move the active staircase there.
  const handlePlanClick = (xSvg: number, ySvg: number, W: number, H: number) => {
    planDimsRef.current = { W, H }
    if (active) updateStaircase(active.id, {
      xPct: Math.max(0.06, Math.min(0.94, xSvg/W)),
      yPct: Math.max(0.06, Math.min(0.94, ySvg/H)),
    })
  }

  // Drag the active staircase.
  const startDrag = useCallback((e: React.MouseEvent|React.TouchEvent, ctx: PlanCtx, sc: StaircaseData) => {
    e.stopPropagation()
    const svgEl = ctx.svgRef.current; const W=ctx.W, H=ctx.H
    planDimsRef.current = {W,H}
    const getP = (ev: MouseEvent|TouchEvent) => {
      const cl = 'touches' in ev ? ev.touches[0] : ev
      return svgPointOf(svgEl, cl.clientX, cl.clientY)
    }
    const sp0 = getP('touches' in e.nativeEvent ? e.nativeEvent : e.nativeEvent as MouseEvent)
    if (!sp0) return
    const dx = sp0.x - sc.xPct*W, dy = sp0.y - sc.yPct*H
    const onMove = (ev: MouseEvent|TouchEvent) => {
      const sp = getP(ev); if (!sp) return
      updateStaircase(sc.id, {
        xPct: Math.max(0.05, Math.min(0.95, (sp.x-dx)/W)),
        yPct: Math.max(0.05, Math.min(0.95, (sp.y-dy)/H)),
      })
    }
    const onUp = () => {
      window.removeEventListener('mousemove', onMove); window.removeEventListener('mouseup', onUp)
      window.removeEventListener('touchmove', onMove); window.removeEventListener('touchend', onUp)
    }
    window.addEventListener('mousemove', onMove); window.addEventListener('mouseup', onUp)
    window.addEventListener('touchmove', onMove, {passive:false}); window.addEventListener('touchend', onUp)
  }, [updateStaircase])

  // ── PHASE: QUESTION ───────────────────────────────────────────────
  if (phase === 'question') {
    return (
      <div className="flex flex-col gap-5">
        <div>
          <h2 className="text-lg font-semibold text-neutral-900">Staircase</h2>
          <p className="text-sm text-neutral-500 mt-0.5">
            Is there a staircase we need to keep on this floor?
          </p>
        </div>
        <div className="flex gap-3">
          <button
            onClick={() => { setNoStaircases(false); addAndEdit() }}
            className="flex-1 py-4 rounded-2xl text-base font-semibold border-2 border-neutral-200 bg-white text-neutral-700 hover:border-plot-400 hover:bg-plot-50 hover:text-plot-700 transition-all">
            Yes
          </button>
          <button
            onClick={() => { setNoStaircases(true); onSkip?.() }}
            className="flex-1 py-4 rounded-2xl text-base font-semibold border-2 border-neutral-200 bg-white text-neutral-700 hover:border-plot-400 hover:bg-plot-50 hover:text-plot-700 transition-all">
            No
          </button>
        </div>
      </div>
    )
  }

  // ── PHASE: EDIT (type + place + dimensions) ───────────────────────
  if (phase === 'edit' && active) {
    return (
      <div className="flex flex-col gap-5">
        <div>
          <h2 className="text-lg font-semibold text-neutral-900">Place the staircase</h2>
          <p className="text-sm text-neutral-500 mt-0.5">
            Pick the type, drag it into place (or tap the plan), then set its size.
          </p>
        </div>

        {/* Type — switching resets to that type's typical size */}
        <div className="flex gap-2">
          {TYPES.map(({ key, label, desc }) => (
            <button key={key} onClick={() => patch({ type: key, width: inchesToFtIn(TYPE_DEFAULTS[key].w), length: inchesToFtIn(TYPE_DEFAULTS[key].l) })}
              className={cn('flex-1 py-2.5 px-1 flex flex-col items-center gap-0.5 rounded-xl text-sm font-semibold border-2 transition-all',
                active.type === key ? 'border-plot-500 bg-plot-50 text-plot-700' : 'border-neutral-200 bg-white text-neutral-500 hover:border-plot-300')}>
              <span>{label}</span><span className="text-xs font-normal opacity-70">{desc}</span>
            </button>
          ))}
        </div>

        {/* Direction + flip */}
        <div className="flex gap-2">
          {DIRECTIONS.map(d => (
            <button key={d.rotation} onClick={() => patch({ rotation: d.rotation })}
              className={cn('flex-1 py-2 text-base rounded-xl border-2 font-semibold transition-all',
                active.rotation === d.rotation ? 'border-plot-500 bg-plot-50 text-plot-700' : 'border-neutral-200 bg-white text-neutral-500 hover:border-plot-300')}>
              {d.label}
            </button>
          ))}
          <button onClick={() => patch({ flipped: !active.flipped })}
            className={cn('px-3 py-2 rounded-xl border-2 text-sm font-semibold transition-all',
              active.flipped ? 'border-plot-500 bg-plot-50 text-plot-700' : 'border-neutral-200 bg-white text-neutral-500 hover:border-plot-300')}>
            ⇄
          </button>
        </div>

        {/* Floor plan — drag or tap to position */}
        <FloorPlanSVG fd={fd} onPlanClick={handlePlanClick} hint="Drag the staircase or tap the plan to position it">
          {(ctx) => {
            planDimsRef.current = { W: ctx.W, H: ctx.H }
            const fs = ctx.scale*0.03
            return (
              <>
                {staircases.map(sc => {
                  const isActive = sc.id === resolvedId
                  const { halfX, halfY } = halfExtents(sc)
                  return (
                    <g key={sc.id} opacity={isActive ? 1 : 0.35} transform={`translate(${sc.xPct*ctx.W} ${sc.yPct*ctx.H})`}>
                      <StairShape sc={sc} wallW={ctx.wallW} />
                      {isActive && (
                        <>
                          <rect x={-halfX} y={-halfY} width={halfX*2} height={halfY*2}
                            fill="transparent" style={{ cursor:'grab' }}
                            onMouseDown={e => startDrag(e, ctx, sc)}
                            onTouchStart={e => startDrag(e, ctx, sc)}
                            onClick={e => e.stopPropagation()} />
                          <DimChips sc={sc} halfX={halfX} halfY={halfY} fs={fs} />
                        </>
                      )}
                    </g>
                  )
                })}
              </>
            )
          }}
        </FloorPlanSVG>

        {/* Dimensions */}
        <div className="flex flex-col gap-2">
          <h3 className="text-sm font-semibold text-neutral-700">Size</h3>
          <div className="grid grid-cols-2 gap-2">
            <FtInInput compact label="Width" value={active.width}
              onChange={v => patch({ width: v })} />
            <FtInInput compact label="Length" value={active.length}
              onChange={v => patch({ length: v })} />
          </div>
        </div>

        {/* Navigation */}
        <div className="flex gap-2">
          <button onClick={() => { setActiveId(null); setPhase('list') }}
            className="flex items-center gap-1.5 px-4 py-2.5 text-sm text-neutral-600 border border-neutral-200 rounded-xl hover:bg-neutral-50 transition-colors">
            <ChevronLeft size={14} /> Back
          </button>
          <button onClick={() => { setActiveId(null); setPhase('list') }}
            className="flex-1 py-2.5 bg-plot-500 hover:bg-plot-600 text-white rounded-xl text-sm font-semibold transition-colors">
            Done
          </button>
        </div>
      </div>
    )
  }

  // ── PHASE: LIST (overview) ────────────────────────────────────────
  return (
    <div className="flex flex-col gap-5">
      <div>
        <h2 className="text-lg font-semibold text-neutral-900">Staircase</h2>
        <p className="text-sm text-neutral-500 mt-0.5">
          {fd.interiorFeatures.noStaircases && staircases.length === 0
            ? 'No staircase on this floor.'
            : staircases.length === 0
            ? 'Add a staircase to get started.'
            : `${staircases.length} staircase${staircases.length > 1 ? 's' : ''} placed.`}
        </p>
      </div>
      <button onClick={() => setPhase('question')}
        className="self-start text-xs text-neutral-400 underline -mt-3">
        Change answer
      </button>

      {/* Plan — read-only overview */}
      <FloorPlanSVG fd={fd}>
        {(ctx) => {
          planDimsRef.current = { W: ctx.W, H: ctx.H }
          const fs = ctx.scale*0.03
          return (
            <>
              {staircases.map(sc => {
                const { halfX, halfY } = halfExtents(sc)
                return (
                  <g key={sc.id} transform={`translate(${sc.xPct*ctx.W} ${sc.yPct*ctx.H})`}>
                    <StairShape sc={sc} wallW={ctx.wallW} />
                    <DimChips sc={sc} halfX={halfX} halfY={halfY} fs={fs} />
                  </g>
                )
              })}
            </>
          )
        }}
      </FloorPlanSVG>

      {/* Placed staircase list */}
      {staircases.length > 0 && (
        <div className="flex flex-col gap-2">
          {staircases.map((sc, i) => (
            <div key={sc.id} className="flex items-center justify-between bg-white border border-neutral-200 rounded-xl px-4 py-2.5">
              <div>
                <span className="text-sm font-semibold text-neutral-800 capitalize">
                  Staircase #{i + 1} — {sc.type.replace('-', ' ')}
                </span>
                <p className="text-xs text-neutral-400 mt-0.5">
                  {ftInLabel(sc.width)} wide · {ftInLabel(sc.length)} long
                </p>
              </div>
              <div className="flex gap-1">
                <button onClick={() => { setActiveId(sc.id); setPhase('edit') }}
                  className="px-3 py-1.5 text-xs text-plot-600 border border-plot-200 rounded-lg hover:bg-plot-50 transition-colors font-medium">
                  Edit
                </button>
                <button onClick={() => removeStaircase(sc.id)}
                  className="p-1.5 text-red-400 hover:text-red-600 transition-colors">
                  <Trash2 size={13} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <button onClick={() => addAndEdit()}
        className="flex items-center justify-center gap-2 w-full py-2.5 border-2 border-dashed border-plot-300 text-plot-600 rounded-xl text-sm font-semibold hover:bg-plot-50 transition-colors">
        <Plus size={15} /> Add Staircase
      </button>
    </div>
  )
}
