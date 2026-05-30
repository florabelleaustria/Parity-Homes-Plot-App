import { useState, useCallback, useRef } from 'react'
import { useSurveyStore } from '@/store/useSurveyStore'
import { FloorPlanSVG } from '@/components/FloorPlanSVG'
import type { PlanCtx } from '@/components/FloorPlanSVG'
import { FtInInput } from '@/components/FtInInput'
import { ftInToInches, inchesToFtIn, ftInLabel } from '@/types/survey'
import type { FtIn, StaircaseData, StaircaseType } from '@/types/survey'
import { Trash2, ChevronRight, ChevronLeft, Plus } from 'lucide-react'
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
const WALLS = [
  { key: 'left'  as const, label: 'Left'  },
  { key: 'right' as const, label: 'Right' },
  { key: 'rear'  as const, label: 'Rear'  },
  { key: 'front' as const, label: 'Front' },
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

function halfExtents(s: { width: FtIn; length: FtIn; rotation: number }) {
  const hw = ftInToInches(s.width)/2, hl = ftInToInches(s.length)/2
  const v = s.rotation === 0 || s.rotation === 180
  return { halfX: v ? hw : hl, halfY: v ? hl : hw }
}

function distFromWall(wall: string, sc: StaircaseData, W: number, H: number) {
  const { halfX, halfY } = halfExtents(sc)
  const cx = sc.xPct * W, cy = sc.yPct * H
  if (wall === 'left')  return cx - halfX
  if (wall === 'right') return W - cx - halfX
  if (wall === 'rear')  return cy - halfY
  return H - cy - halfY
}

function applyWallDist(wall: string, distIn: number, sc: StaircaseData, W: number, H: number): Partial<StaircaseData> {
  const { halfX, halfY } = halfExtents(sc)
  if (wall === 'left')  return { xPct: Math.max(0.05, Math.min(0.95, (distIn+halfX)/W)) }
  if (wall === 'right') return { xPct: Math.max(0.05, Math.min(0.95, (W-distIn-halfX)/W)) }
  if (wall === 'rear')  return { yPct: Math.max(0.05, Math.min(0.95, (distIn+halfY)/H)) }
  return { yPct: Math.max(0.05, Math.min(0.95, (H-distIn-halfY)/H)) }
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

// ── Component ────────────────────────────────────────────────────────

export function Step9Staircase({ onSkip }: { onSkip?: () => void }) {
  const { activeFloorData, setNoStaircases, addStaircase, updateStaircase, removeStaircase } = useSurveyStore()
  const fd = activeFloorData()

  // phase: 'question' = yes/no, 'list' = overview, 'place' = placing, 'measure' = measurements
  const [phase, setPhase] = useState<'question'|'list'|'place'|'measure'>(() => {
    const feat = fd?.interiorFeatures
    const stairs = feat?.staircases ?? []
    // Skip question if already answered (noStaircases set) or stairs already placed
    return (feat?.noStaircases !== undefined || stairs.length > 0) ? 'list' : 'question'
  })
  const [formType,    setFormType]    = useState<StaircaseType>('straight')
  const [formRot,     setFormRot]     = useState<0|90|180|270>(0)
  const [formFlipped, setFormFlipped] = useState(false)
  // ID of the staircase being placed/measured (null while dragging, set on confirm)
  const [activeId,    setActiveId]    = useState<string|null>(null)
  // Phase 2 measurement state
  const [measWidth,   setMeasWidth]   = useState<FtIn>(inchesToFtIn(36))
  const [measLength,  setMeasLength]  = useState<FtIn>(inchesToFtIn(120))
  const [refWall,     setRefWall]     = useState<'left'|'right'|'rear'|'front'>('left')
  const [wallDist,    setWallDist]    = useState<FtIn>({ ft: 0, in: 0 })
  // Temporary staircase being dragged before confirm (not in store yet)
  const [pending, setPending] = useState<Omit<StaircaseData,'id'>|null>(null)

  const planDimsRef = useRef<{ W: number; H: number }|null>(null)

  if (!fd) return null
  const staircases = fd.interiorFeatures.staircases ?? []

  // ── Helpers ──────────────────────────────────────────────────────

  const handlePlanClick = (xSvg: number, ySvg: number, W: number, H: number) => {
    planDimsRef.current = { W, H }
    const d = TYPE_DEFAULTS[formType]
    setPending({
      type: formType, rotation: formRot, flipped: formFlipped,
      xPct: Math.max(0.1, Math.min(0.9, xSvg/W)),
      yPct: Math.max(0.1, Math.min(0.9, ySvg/H)),
      width: inchesToFtIn(d.w), length: inchesToFtIn(d.l),
    })
  }

  const confirmPlacement = () => {
    if (!pending || !planDimsRef.current) return
    const { W, H } = planDimsRef.current
    // Commit to store and get the generated ID
    addStaircase(pending)
    // Find the just-added staircase (last one in the list after next render)
    // Use a temp approach: store pending and resolve in the measure phase
    const d = TYPE_DEFAULTS[pending.type]
    setMeasWidth(inchesToFtIn(d.w))
    setMeasLength(inchesToFtIn(d.l))
    // Pre-fill nearest wall
    const { halfX, halfY } = halfExtents(pending)
    const cx = pending.xPct*W, cy = pending.yPct*H
    const dists = [
      { wall: 'left'  as const, d: cx-halfX },
      { wall: 'right' as const, d: W-cx-halfX },
      { wall: 'rear'  as const, d: cy-halfY },
      { wall: 'front' as const, d: H-cy-halfY },
    ]
    const nearest = dists.reduce((a,b) => a.d<b.d?a:b)
    setRefWall(nearest.wall)
    setWallDist(inchesToFtIn(Math.max(0, Math.round(nearest.d))))
    setPending(null)
    setPhase('measure')
    // activeId will be set to the last staircase after store update
    setActiveId('__last__')
  }

  // Resolve __last__ activeId to the actual last staircase id
  const resolvedId = activeId === '__last__'
    ? staircases[staircases.length - 1]?.id ?? null
    : activeId

  const activeStair = staircases.find(s => s.id === resolvedId) ?? null

  const applyMeasurements = () => {
    if (!activeStair || !planDimsRef.current) return
    const { W, H } = planDimsRef.current
    const updated = {
      width:  measWidth,
      length: measLength,
      ...applyWallDist(refWall, ftInToInches(wallDist),
        { ...activeStair, width: measWidth, length: measLength }, W, H),
    }
    updateStaircase(activeStair.id, updated)
    setActiveId(null)
    setPhase('list')
  }

  const startEditMeasure = (sc: StaircaseData) => {
    if (!planDimsRef.current) return
    const { W, H } = planDimsRef.current
    setActiveId(sc.id)
    setMeasWidth(sc.width)
    setMeasLength(sc.length)
    const dists = [
      { wall: 'left'  as const, d: distFromWall('left', sc, W, H) },
      { wall: 'right' as const, d: distFromWall('right', sc, W, H) },
      { wall: 'rear'  as const, d: distFromWall('rear', sc, W, H) },
      { wall: 'front' as const, d: distFromWall('front', sc, W, H) },
    ]
    const nearest = dists.reduce((a,b) => a.d<b.d?a:b)
    setRefWall(nearest.wall)
    setWallDist(inchesToFtIn(Math.max(0, Math.round(nearest.d))))
    setPhase('measure')
  }

  // ── Drag ──────────────────────────────────────────────────────────
  const startDragPending = useCallback((e: React.MouseEvent|React.TouchEvent, ctx: PlanCtx) => {
    if (!pending) return
    e.stopPropagation()
    const svgEl = ctx.svgRef.current; const W=ctx.W, H=ctx.H
    planDimsRef.current = {W, H}
    const getP = (ev: MouseEvent|TouchEvent) => {
      const cl = 'touches' in ev ? ev.touches[0] : ev
      return svgPointOf(svgEl, cl.clientX, cl.clientY)
    }
    const sp0 = getP('touches' in e.nativeEvent ? e.nativeEvent : e.nativeEvent as MouseEvent)
    if (!sp0) return
    const dx = sp0.x - pending.xPct*W, dy = sp0.y - pending.yPct*H
    const onMove = (ev: MouseEvent|TouchEvent) => {
      const sp = getP(ev); if (!sp) return
      setPending(p => p ? { ...p,
        xPct: Math.max(0.05, Math.min(0.95, (sp.x-dx)/W)),
        yPct: Math.max(0.05, Math.min(0.95, (sp.y-dy)/H)),
      } : null)
    }
    const onUp = () => {
      window.removeEventListener('mousemove', onMove); window.removeEventListener('mouseup', onUp)
      window.removeEventListener('touchmove', onMove); window.removeEventListener('touchend', onUp)
    }
    window.addEventListener('mousemove', onMove); window.addEventListener('mouseup', onUp)
    window.addEventListener('touchmove', onMove, {passive:false}); window.addEventListener('touchend', onUp)
  }, [pending])

  const startDragStored = useCallback((e: React.MouseEvent|React.TouchEvent, ctx: PlanCtx, sc: StaircaseData) => {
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
            Is there an existing staircase on this floor?
          </p>
        </div>
        <div className="flex gap-3">
          {(['Yes', 'No'] as const).map(opt => (
            <button key={opt}
              onClick={() => {
                if (opt === 'Yes') {
                  setNoStaircases(false)
                  setPhase('place')
                } else {
                  setNoStaircases(true)
                  onSkip?.()           // skip directly to next step
                }
              }}
              className="flex-1 py-4 rounded-2xl text-base font-semibold border-2 border-neutral-200 bg-white text-neutral-700 hover:border-plot-400 hover:bg-plot-50 hover:text-plot-700 transition-all">
              {opt}
            </button>
          ))}
        </div>
      </div>
    )
  }

  // ── PHASE: LIST (overview) ────────────────────────────────────────
  if (phase === 'list') {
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
        {/* Change answer back to question */}
        <button onClick={() => setPhase('question')}
          className="self-start text-xs text-neutral-400 underline -mt-3">
          Change answer
        </button>

        {/* Plan — read-only overview */}
        <FloorPlanSVG fd={fd}>
          {(ctx) => {
            planDimsRef.current = { W: ctx.W, H: ctx.H }
            return (
              <>
                {staircases.map(sc => {
                  const { halfX, halfY } = halfExtents(sc)
                  return (
                    <g key={sc.id} transform={`translate(${sc.xPct*ctx.W} ${sc.yPct*ctx.H})`}>
                      <StairShape sc={sc} wallW={ctx.wallW} />
                      {/* Dim chips */}
                      {(() => {
                        const fs = ctx.scale*0.03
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
                      })()}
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
                  <button onClick={() => startEditMeasure(sc)}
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

        <button onClick={() => { setFormType('straight'); setFormRot(0); setFormFlipped(false); setPending(null); setPhase('place') }}
          className="flex items-center justify-center gap-2 w-full py-2.5 border-2 border-dashed border-plot-300 text-plot-600 rounded-xl text-sm font-semibold hover:bg-plot-50 transition-colors">
          <Plus size={15} /> Add Staircase
        </button>
      </div>
    )
  }

  // ── PHASE: PLACE ─────────────────────────────────────────────────
  if (phase === 'place') {
    return (
      <div className="flex flex-col gap-5">
        <div>
          <h2 className="text-lg font-semibold text-neutral-900">Place Staircase</h2>
          <p className="text-sm text-neutral-500 mt-0.5">
            {pending ? 'Drag to reposition, then confirm.' : 'Choose type and direction, then tap the plan to place.'}
          </p>
        </div>

        {/* Type */}
        <div className="flex gap-2">
          {TYPES.map(({ key, label, desc }) => (
            <button key={key} onClick={() => setFormType(key)}
              className={cn('flex-1 py-2.5 px-1 flex flex-col items-center gap-0.5 rounded-xl text-sm font-semibold border-2 transition-all',
                formType === key ? 'border-plot-500 bg-plot-50 text-plot-700' : 'border-neutral-200 bg-white text-neutral-500 hover:border-plot-300')}>
              <span>{label}</span><span className="text-xs font-normal opacity-70">{desc}</span>
            </button>
          ))}
        </div>

        {/* Direction + Flip — update both form state AND pending if already placed */}
        <div className="flex gap-2">
          {DIRECTIONS.map(d => {
            const active = (pending?.rotation ?? formRot) === d.rotation
            return (
              <button key={d.rotation} onClick={() => {
                setFormRot(d.rotation)
                setPending(p => p ? { ...p, rotation: d.rotation } : null)
              }}
                className={cn('flex-1 py-2 text-base rounded-xl border-2 font-semibold transition-all',
                  active ? 'border-plot-500 bg-plot-50 text-plot-700' : 'border-neutral-200 bg-white text-neutral-500 hover:border-plot-300')}>
                {d.label}
              </button>
            )
          })}
          <button onClick={() => {
            setFormFlipped(f => !f)
            setPending(p => p ? { ...p, flipped: !p.flipped } : null)
          }}
            className={cn('px-3 py-2 rounded-xl border-2 text-sm font-semibold transition-all',
              (pending?.flipped ?? formFlipped) ? 'border-plot-500 bg-plot-50 text-plot-700' : 'border-neutral-200 bg-white text-neutral-500 hover:border-plot-300')}>
            ⇄
          </button>
        </div>

        {/* Floor plan */}
        <FloorPlanSVG fd={fd} onPlanClick={handlePlanClick}
          hint={!pending ? 'Tap inside the plan to place the staircase' : undefined}>
          {(ctx) => {
            planDimsRef.current = { W: ctx.W, H: ctx.H }
            return (
              <>
                {/* Already-placed staircases (grey out) */}
                {staircases.map(sc => (
                  <g key={sc.id} transform={`translate(${sc.xPct*ctx.W} ${sc.yPct*ctx.H})`} opacity={0.4}>
                    <StairShape sc={sc} wallW={ctx.wallW} />
                  </g>
                ))}
                {/* Pending staircase being placed */}
                {pending && (() => {
                  const { halfX, halfY } = halfExtents({ ...pending, rotation: pending.rotation })
                  return (
                    <g transform={`translate(${pending.xPct*ctx.W} ${pending.yPct*ctx.H})`}>
                      <StairShape sc={{ id:'pending', ...pending }} wallW={ctx.wallW} />
                      <rect x={-halfX} y={-halfY} width={halfX*2} height={halfY*2}
                        fill="transparent" style={{ cursor:'grab' }}
                        onMouseDown={e => startDragPending(e, ctx)}
                        onTouchStart={e => startDragPending(e, ctx)}
                        onClick={e => e.stopPropagation()} />
                      <g transform={`translate(${-halfX+ctx.scale*.035},${-halfY+ctx.scale*.035})`}
                        style={{ pointerEvents:'none' }} opacity={0.4}>
                        <circle cx={0} cy={0} r={ctx.scale*.027} fill={STAIR_C} />
                        <text x={0} y={0} textAnchor="middle" dominantBaseline="central" fontSize={ctx.scale*.024} fill="white">✥</text>
                      </g>
                    </g>
                  )
                })()}
              </>
            )
          }}
        </FloorPlanSVG>

        {/* Actions */}
        <div className="flex gap-2">
          <button onClick={() => { setPending(null); setPhase('list') }}
            className="flex items-center gap-1.5 px-4 py-2.5 text-sm text-neutral-600 border border-neutral-200 rounded-xl hover:bg-neutral-50 transition-colors">
            <ChevronLeft size={14} /> Back
          </button>
          {pending ? (
            <button onClick={confirmPlacement}
              className="flex-1 flex items-center justify-center gap-1.5 py-2.5 bg-plot-500 hover:bg-plot-600 text-white rounded-xl text-sm font-semibold transition-colors">
              Confirm Placement <ChevronRight size={15} />
            </button>
          ) : (
            <div className="flex-1 py-2.5 bg-neutral-100 text-neutral-400 rounded-xl text-sm font-semibold text-center">
              Tap the plan to place
            </div>
          )}
        </div>
      </div>
    )
  }

  // ── PHASE: MEASURE ────────────────────────────────────────────────
  const planDims = planDimsRef.current

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h2 className="text-lg font-semibold text-neutral-900">Staircase Measurements</h2>
        <p className="text-sm text-neutral-500 mt-0.5">Enter exact dimensions and distance from wall.</p>
      </div>

      {/* Plan preview with distance annotation */}
      <FloorPlanSVG fd={fd}>
        {(ctx) => {
          planDimsRef.current = { W: ctx.W, H: ctx.H }
          const { W, H, wallW, scale } = ctx
          const fs = scale * 0.032
          return (
            <>
              {/* All staircases */}
              {staircases.map(sc => {
                const isActive = sc.id === resolvedId
                const { halfX, halfY } = halfExtents(sc)
                const sx = sc.xPct*W, sy = sc.yPct*H

                // Distance annotation for the active staircase
                let annotation = null
                if (isActive && planDims) {
                  const wallDistIn = distFromWall(refWall, sc, W, H)
                  const distLabel = ftInLabel(inchesToFtIn(Math.max(0, Math.round(wallDistIn))))
                  const isH = refWall === 'left' || refWall === 'right'
                  const x1 = refWall==='left' ? 0 : refWall==='right' ? W : sx-halfX
                  const x2 = refWall==='left' ? sx-halfX : refWall==='right' ? sx+halfX : sx+halfX
                  const y1 = refWall==='rear' ? 0 : refWall==='front' ? H : sy
                  const y2 = refWall==='rear' ? sy-halfY : refWall==='front' ? sy+halfY : sy
                  annotation = isH ? (
                    <>
                      <line x1={x1} y1={sy} x2={x2} y2={sy} stroke="#F59E0B" strokeWidth={Math.max(wallW*.35,1.5)} strokeDasharray="4 3" />
                      <rect x={(x1+x2)/2-fs*1.5} y={sy-fs*1.1} width={fs*3} height={fs*1.5} rx={fs*.4} fill="#FEF3C7" stroke="#F59E0B" strokeWidth={0.8} />
                      <text x={(x1+x2)/2} y={sy-fs*.3} textAnchor="middle" dominantBaseline="central" fontSize={fs*.82} fontWeight="700" fill="#92400E" fontFamily="system-ui,sans-serif">{distLabel}</text>
                    </>
                  ) : (
                    <>
                      <line x1={sx} y1={y1} x2={sx} y2={y2} stroke="#F59E0B" strokeWidth={Math.max(wallW*.35,1.5)} strokeDasharray="4 3" />
                      <rect x={sx-fs*1.5} y={(y1+y2)/2-fs*.75} width={fs*3} height={fs*1.5} rx={fs*.4} fill="#FEF3C7" stroke="#F59E0B" strokeWidth={0.8} />
                      <text x={sx} y={(y1+y2)/2} textAnchor="middle" dominantBaseline="central" fontSize={fs*.82} fontWeight="700" fill="#92400E" fontFamily="system-ui,sans-serif">{distLabel}</text>
                    </>
                  )
                }
                return (
                  <g key={sc.id} opacity={isActive ? 1 : 0.35}>
                    <g transform={`translate(${sx} ${sy})`}>
                      <StairShape sc={isActive ? { ...sc, width: measWidth, length: measLength } : sc} wallW={wallW} />
                      {isActive && (
                        <>
                          <rect x={-halfX} y={-halfY} width={halfX*2} height={halfY*2}
                            fill="transparent" style={{ cursor:'grab' }}
                            onMouseDown={e => startDragStored(e, ctx, sc)}
                            onTouchStart={e => startDragStored(e, ctx, sc)}
                            onClick={e => e.stopPropagation()} />
                          {/* Dim chips */}
                          {(() => {
                            const wl = ftInLabel(measWidth), ll = ftInLabel(measLength)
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
                          })()}
                        </>
                      )}
                    </g>
                    {annotation}
                  </g>
                )
              })}
            </>
          )
        }}
      </FloorPlanSVG>

      {/* Dimensions */}
      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-semibold text-neutral-700">Dimensions</h3>
        <div className="grid grid-cols-2 gap-2">
          <FtInInput compact label="Width" value={measWidth}
            onChange={v => { setMeasWidth(v); if (activeStair) updateStaircase(activeStair.id, { width: v }) }} />
          <FtInInput compact label="Length" value={measLength}
            onChange={v => { setMeasLength(v); if (activeStair) updateStaircase(activeStair.id, { length: v }) }} />
        </div>
      </div>

      {/* Wall distance */}
      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-semibold text-neutral-700">Distance from wall</h3>
        <div className="grid grid-cols-4 gap-1.5">
          {WALLS.map(w => (
            <button key={w.key} onClick={() => {
              setRefWall(w.key)
              if (planDims && activeStair) setWallDist(inchesToFtIn(Math.max(0, Math.round(distFromWall(w.key, activeStair, planDims.W, planDims.H)))))
            }}
              className={cn('py-2 rounded-xl text-xs font-semibold border-2 transition-all',
                refWall === w.key ? 'border-plot-500 bg-plot-50 text-plot-700' : 'border-neutral-200 bg-white text-neutral-500 hover:border-plot-300')}>
              {w.label}
            </button>
          ))}
        </div>
        <FtInInput
          label={`Distance from ${refWall} wall`}
          value={wallDist}
          onChange={v => {
            setWallDist(v)
            if (activeStair && planDims) {
              updateStaircase(activeStair.id, applyWallDist(refWall, ftInToInches(v), activeStair, planDims.W, planDims.H))
            }
          }}
        />
      </div>

      {/* Navigation */}
      <div className="flex gap-2">
        <button onClick={() => { setActiveId(null); setPhase('list') }}
          className="flex items-center gap-1.5 px-4 py-2.5 text-sm text-neutral-600 border border-neutral-200 rounded-xl hover:bg-neutral-50 transition-colors">
          <ChevronLeft size={14} /> Back
        </button>
        <button onClick={applyMeasurements}
          className="flex-1 py-2.5 bg-plot-500 hover:bg-plot-600 text-white rounded-xl text-sm font-semibold transition-colors">
          Done
        </button>
      </div>
    </div>
  )
}
