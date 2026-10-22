import { useState, useCallback, useRef } from 'react'
import { useSurveyStore } from '@/store/useSurveyStore'
import { FloorPlanSVG } from '@/components/FloorPlanSVG'
import type { PlanCtx } from '@/components/FloorPlanSVG'
import { FtInInput } from '@/components/FtInInput'
import { PhotoStrip } from '@/components/PhotoStrip'
import { TransomToggle } from '@/components/TransomToggle'
import { ftInToInches, inchesToFtIn, ftInLabel, photoList, floorData, FLOOR_LABEL } from '@/types/survey'
import { getShapePoints } from '@/lib/geometry'
import type { FtIn, StaircaseData, StaircaseType } from '@/types/survey'
import { Trash2, ChevronLeft, Plus, RotateCw, FlipHorizontal2, X } from 'lucide-react'
import { cn } from '@/lib/utils'

const STAIR_C = '#4D5641'

const TYPES: { key: StaircaseType; label: string; desc: string }[] = [
  { key: 'straight', label: 'Straight', desc: 'Single run' },
  { key: 'l-shaped', label: 'L-Shape',  desc: '90° turn'  },
  { key: 'u-shaped', label: 'U-Shape',  desc: 'U-turn'    },
]
const TYPE_DEFAULTS: Record<StaircaseType, { w: number; l: number; l2?: number }> = {
  'straight': { w: 36, l: 120 },
  'l-shaped': { w: 36, l: 108, l2: 84 },
  'u-shaped': { w: 84, l: 120 },
}

// ── Geometry (all dimensions in full inches, shape centred at origin) ──

function buildStaircase(type: StaircaseType, w: number, l1: number, l2: number) {
  const treads: string[] = []
  const tStep = 10   // ~a real tread depth, so the run reads like actual steps

  if (type === 'straight') {
    const hw = w/2, hl = l1/2
    const n = Math.max(3, Math.round(l1 / tStep))
    for (let i = 1; i < n; i++) { const y = -hl + i*l1/n; treads.push(`M ${-hw},${y} L ${hw},${y}`) }
    return {
      outer: `M ${-hw},${-hl} L ${hw},${-hl} L ${hw},${hl} L ${-hw},${hl} Z`,
      treads,
      arrow: [{ x: 0, y: hl*0.7 }, { x: 0, y: -hl*0.7 }],
    }
  }

  if (type === 'l-shaped') {
    // Vertical leg on the right (thickness w, height l1); horizontal leg along
    // the bottom (thickness w, length l2). Bounding box l2 × l1.
    const halfX = l2/2, halfY = l1/2
    const lx = -halfX, rx = halfX, ty = -halfY, by = halfY
    const ix = rx - w   // inner edge of the vertical leg
    const iy = by - w   // inner edge of the horizontal leg
    const outer = [`M ${ix},${ty}`,`L ${rx},${ty}`,`L ${rx},${by}`,`L ${lx},${by}`,`L ${lx},${iy}`,`L ${ix},${iy}`,'Z'].join(' ')
    const vn = Math.max(2, Math.round((iy - ty) / tStep))
    for (let i = 1; i < vn; i++) { const y = ty + i*(iy-ty)/vn; treads.push(`M ${ix},${y} L ${rx},${y}`) }
    const hn = Math.max(2, Math.round((ix - lx) / tStep))
    for (let i = 1; i < hn; i++) { const x = lx + i*(ix-lx)/hn; treads.push(`M ${x},${iy} L ${x},${by}`) }
    const arrow = [
      { x: lx + w*0.6, y: by - w/2 },
      { x: rx - w/2,   y: by - w/2 },
      { x: rx - w/2,   y: ty + w*0.6 },
    ]
    return { outer, treads, arrow }
  }

  // u-shaped — solid footprint, two flights split by a centre wall with a
  // bottom landing connecting them (no open well in the middle).
  const hw = w/2, hl = l1/2
  const landDepth = Math.min(l1 * 0.42, w)
  const landY = hl - landDepth
  const outer = `M ${-hw},${-hl} L ${hw},${-hl} L ${hw},${hl} L ${-hw},${hl} Z`
  treads.push(`M 0,${-hl} L 0,${landY}`)              // centre wall between flights
  treads.push(`M ${-hw},${landY} L ${hw},${landY}`)   // landing edge
  const vn = Math.max(2, Math.round((landY + hl) / tStep))
  for (let i = 1; i < vn; i++) {
    const y = -hl + i*(landY+hl)/vn
    treads.push(`M ${-hw},${y} L 0,${y}`, `M 0,${y} L ${hw},${y}`)
  }
  const midLand = (landY + hl) / 2
  const arrow = [
    { x: -hw*0.5, y: -hl + tStep*0.8 },
    { x: -hw*0.5, y: midLand },
    { x:  hw*0.5, y: midLand },
    { x:  hw*0.5, y: -hl + tStep*0.8 },
  ]
  return { outer, treads, arrow }
}

export function halfExtents(s: StaircaseData) {
  const w = ftInToInches(s.width), l1 = ftInToInches(s.length)
  const l2 = s.length2 ? ftInToInches(s.length2) : l1
  const baseX = s.type === 'l-shaped' ? l2/2 : w/2
  const baseY = l1/2
  const v = s.rotation === 0 || s.rotation === 180
  return { halfX: v ? baseX : baseY, halfY: v ? baseY : baseX }
}

// Rotates a pre-transform point the same way StairShape's `rotate(...) scale(-1,1)`
// transform does (flip first, then rotate), so a leader/label computed in the
// shape's own local frame lands at the correct on-screen position.
function rotatePt(x: number, y: number, rotation: number, flipped?: boolean): { x: number; y: number } {
  const fx = flipped ? -x : x
  const rad = (rotation * Math.PI) / 180
  const cos = Math.cos(rad), sin = Math.sin(rad)
  return { x: fx * cos - y * sin, y: fx * sin + y * cos }
}

function svgPointOf(svg: SVGSVGElement|null, cx: number, cy: number) {
  if (!svg) return null
  const pt = svg.createSVGPoint(); pt.x = cx; pt.y = cy
  const ctm = svg.getScreenCTM(); if (!ctm) return null
  return pt.matrixTransform(ctm.inverse())
}

// Renders the stair shape centred at origin (caller applies translate)
export function StairShape({ sc, wallW }: { sc: StaircaseData; wallW: number }) {
  const w = ftInToInches(sc.width), l1 = ftInToInches(sc.length)
  const l2 = sc.length2 ? ftInToInches(sc.length2) : l1
  const { outer, treads, arrow } = buildStaircase(sc.type, w, l1, l2)
  // Light, drafting-style symbol: thin outline + hairline treads, small arrowhead
  // sized off the tread width (not the overall run) so it never dominates.
  const sz = Math.min(w * 0.22, 9)
  const tip = arrow[arrow.length-1], prev = arrow[arrow.length-2]
  const len2 = Math.hypot(tip.x-prev.x,tip.y-prev.y)||1
  const ux=(tip.x-prev.x)/len2, uy=(tip.y-prev.y)/len2, px=-uy, py=ux
  return (
    <g transform={`rotate(${sc.rotation})${sc.flipped?' scale(-1,1)':''}`}>
      <path d={outer} fill={STAIR_C} fillRule="evenodd" opacity={0.07}
        stroke="none" />
      <path d={outer} fill="none"
        stroke={STAIR_C} strokeWidth={Math.max(wallW*0.3,0.9)} strokeLinejoin="miter" />
      {treads.map((d,i) => <path key={i} d={d} fill="none" stroke={STAIR_C} strokeWidth={Math.max(wallW*0.14,0.5)} opacity={0.55} />)}
      <polyline points={arrow.map(p=>`${p.x},${p.y}`).join(' ')}
        fill="none" stroke={STAIR_C} strokeWidth={Math.max(wallW*0.16,0.7)}
        strokeLinejoin="round" strokeLinecap="round" opacity={0.85} />
      <path d={`M ${tip.x},${tip.y} L ${tip.x-ux*sz+px*sz*.5},${tip.y-uy*sz+py*sz*.5} L ${tip.x-ux*sz-px*sz*.5},${tip.y-uy*sz-py*sz*.5} Z`}
        fill={STAIR_C} opacity={0.9} />
    </g>
  )
}

// ── Keeping the staircase inside the footprint ──
type Pt = { x: number; y: number }

function insidePoly(pts: Pt[], x: number, y: number): boolean {
  let inside = false
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i], b = pts[j]
    if ((a.y > y) !== (b.y > y) && x < (b.x - a.x) * (y - a.y) / (b.y - a.y) + a.x) inside = !inside
  }
  return inside
}

// The box (centre ± half extents) lies wholly inside the footprint: its corners
// are inside and no footprint corner (an L/P notch) pokes into it.
function boxFits(pts: Pt[], cx: number, cy: number, hx: number, hy: number): boolean {
  const e = 0.5
  for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]])
    if (!insidePoly(pts, cx + sx * (hx - e), cy + sy * (hy - e))) return false
  return !pts.some(p => p.x > cx - hx + e && p.x < cx + hx - e && p.y > cy - hy + e && p.y < cy + hy - e)
}

/**
 * The nearest centre to (cx, cy), in plan inches, that keeps the whole
 * staircase inside the footprint (inset by `inset`, e.g. half a wall).
 */
export function fitStairCentre(sc: StaircaseData, cx: number, cy: number, pts: Pt[], inset = 0): Pt {
  const { halfX, halfY } = halfExtents(sc)
  const hx = halfX + inset, hy = halfY + inset
  const xs = pts.map(p => p.x), ys = pts.map(p => p.y)
  const lo = { x: Math.min(...xs) + hx, y: Math.min(...ys) + hy }
  const hi = { x: Math.max(...xs) - hx, y: Math.max(...ys) - hy }
  const clamp = (v: number, a: number, b: number) => a > b ? (a + b) / 2 : Math.max(a, Math.min(b, v))
  const x0 = clamp(cx, lo.x, hi.x), y0 = clamp(cy, lo.y, hi.y)
  if (boxFits(pts, x0, y0, hx, hy)) return { x: x0, y: y0 }
  // Blocked by a notch: try a grid plus every position snug against a corner.
  const cands = (a: number, b: number, v: number, cs: number[], h: number) => {
    const out = [v]
    for (let t = a; t <= b; t += 6) out.push(t)
    for (const c of cs) out.push(c - h, c + h)
    return out.filter(t => t >= a - 0.01 && t <= b + 0.01)
  }
  let best: Pt | null = null, bestD = Infinity
  for (const x of cands(lo.x, hi.x, x0, xs, hx))
    for (const y of cands(lo.y, hi.y, y0, ys, hy)) {
      const d = (x - cx) ** 2 + (y - cy) ** 2
      if (d < bestD && boxFits(pts, x, y, hx, hy)) { best = { x, y }; bestD = d }
    }
  return best ?? { x: x0, y: y0 }   // too big to fit anywhere — keep it centred
}

/**
 * Gap above / below drawn on the plan: a dimension line from the staircase out
 * to the wall it's measured to, so the surveyor sees exactly which gap each
 * number is. Plan (inch) coords; (cx, cy) is the staircase centre. With
 * `onEdit`, tapping a gap chip asks for that gap.
 */
export function StairGapLines({ sc, cx, cy, points, fs: planFs, showEmpty = false, onEdit }: {
  sc: StaircaseData; cx: number; cy: number; points: Pt[]; fs: number; showEmpty?: boolean
  onEdit?: (field: 'gapAbove' | 'gapBelow') => void
}) {
  const { halfX, halfY } = halfExtents(sc)
  const fs = planFs * 0.72
  const sw = fs * 0.12
  const gx = cx - halfX * 0.5   // left half — the size chips sit centre / right
  const ys = points.flatMap((a, i) => {
    const b = points[(i + 1) % points.length]
    return Math.abs(a.y - b.y) < 0.5 && gx >= Math.min(a.x, b.x) - 0.5 && gx <= Math.max(a.x, b.x) + 0.5 ? [a.y] : []
  })
  const top = cy - halfY, bot = cy + halfY
  const above = ys.filter(y => y <= top + 0.5)
  const below = ys.filter(y => y >= bot - 0.5)
  const items = [
    { key: 'gapAbove' as const, v: sc.gapAbove, from: top, to: above.length ? Math.max(...above) : null, arrow: '↑', name: 'Gap above' },
    { key: 'gapBelow' as const, v: sc.gapBelow, from: bot, to: below.length ? Math.min(...below) : null, arrow: '↓', name: 'Gap below' },
  ]
  return (
    <g pointerEvents={onEdit ? undefined : 'none'}>
      {items.map(({ key, v, from, to, arrow, name }) => {
        const set = !!v && ftInToInches(v) > 0
        // Nothing to show when it's unmeasured and the staircase is hard against the wall.
        if (to == null || (!set && (!showEmpty || Math.abs(to - from) < 2))) return null
        const label = set ? `${arrow} ${ftInLabel(v!)}` : name
        const tw = label.length * fs * 0.58 + fs * 0.9, th = fs * 1.4
        const tick = fs * 0.45
        // Chip on the line when there's room, else beside it.
        const onLine = Math.abs(to - from) > th * 1.2
        const chx = onLine ? gx : gx - tw / 2 - fs * 0.4
        const chy = (from + to) / 2
        return (
          <g key={key}>
            <line x1={gx} y1={from} x2={gx} y2={to} stroke="#7A736B" strokeWidth={sw}
              strokeDasharray={`${fs * 0.45} ${fs * 0.3}`} />
            <line x1={gx - tick} y1={from} x2={gx + tick} y2={from} stroke="#7A736B" strokeWidth={sw} />
            <line x1={gx - tick} y1={to} x2={gx + tick} y2={to} stroke="#7A736B" strokeWidth={sw} />
            <g style={onEdit ? { cursor: 'pointer' } : undefined}
              onMouseDown={onEdit ? e => e.stopPropagation() : undefined}
              onTouchStart={onEdit ? e => e.stopPropagation() : undefined}
              onClick={onEdit ? e => { e.stopPropagation(); onEdit(key) } : undefined}>
              <rect x={chx - tw / 2} y={chy - th / 2} width={tw} height={th} rx={th / 2}
                fill="white" stroke={set ? '#7A736B' : '#C9BFB2'} strokeWidth={sw}
                strokeDasharray={set ? undefined : `${fs * 0.3} ${fs * 0.2}`} />
              <text x={chx} y={chy} textAnchor="middle" dominantBaseline="central"
                fontSize={fs} fontWeight="600" fill={set ? '#5E5850' : '#A69C90'} fontFamily="system-ui,sans-serif">{label}</text>
            </g>
          </g>
        )
      })}
    </g>
  )
}

// Dimension chips for a staircase. For L-shape the chips are placed INSIDE
// the legs (same rotation as StairShape) so each label is physically on the
// dimension it describes.
export function DimChips({ sc, halfX, halfY, fs: planFs }: { sc: StaircaseData; halfX: number; halfY: number; fs: number }) {
  const fs = planFs * 0.75   // smaller than the plan's wall labels — the stair is a detail
  const th = fs*1.4
  const tw = (l: string) => l.length*fs*0.55 + fs*0.9
  const chip = (label: string, cx: number, cy: number, key: string) => (
    <g key={key}>
      <rect x={cx-tw(label)/2} y={cy-th/2} width={tw(label)} height={th} rx={th/2} fill={STAIR_C} opacity={0.92} />
      <text x={cx} y={cy} textAnchor="middle" dominantBaseline="central"
        fontSize={fs} fontWeight="600" fill="white" fontFamily="system-ui,sans-serif">{label}</text>
    </g>
  )

  if (sc.type === 'l-shaped') {
    // Compute leaders in the shape's own pre-rotation frame (same frame
    // buildStaircase uses), then rotate each ENDPOINT through rotatePt — never
    // wrap the chips themselves in a rotate/flip transform, so labels always
    // stay outside the footprint and upright (never mirrored or sideways).
    const w  = ftInToInches(sc.width)
    const l1 = ftInToInches(sc.length)
    const l2 = sc.length2 ? ftInToInches(sc.length2) : l1
    const hx = l2 / 2, hy = l1 / 2
    const lx = -hx, rx = hx, ty = -hy, by = hy
    const ix = rx - w   // inner edge of the vertical leg
    const gapLine = fs * 1.1    // shape edge → ruler line
    const extra   = fs * 0.45  // ruler line → chip's near edge
    const tick = fs * 0.55
    const sw = fs * 0.12

    const R = (x: number, y: number) => rotatePt(x, y, sc.rotation, sc.flipped)

    // A dashed leader line + perpendicular end ticks between two pre-rotation
    // points, entirely outside the staircase footprint (gapLine > 0 guarantees it).
    const leader = (key: string, ax: number, ay: number, bx: number, by_: number, vertical: boolean) => {
      const A = R(ax, ay), B = R(bx, by_)
      const tdx = vertical ? tick : 0, tdy = vertical ? 0 : tick
      const At1 = R(ax - tdx, ay - tdy), At2 = R(ax + tdx, ay + tdy)
      const Bt1 = R(bx - tdx, by_ - tdy), Bt2 = R(bx + tdx, by_ + tdy)
      return (
        <g key={key}>
          <line x1={A.x} y1={A.y} x2={B.x} y2={B.y} stroke={STAIR_C} strokeWidth={sw}
            strokeDasharray={`${fs * 0.5} ${fs * 0.35}`} opacity={0.85} />
          <line x1={At1.x} y1={At1.y} x2={At2.x} y2={At2.y} stroke={STAIR_C} strokeWidth={sw} opacity={0.85} />
          <line x1={Bt1.x} y1={Bt1.y} x2={Bt2.x} y2={Bt2.y} stroke={STAIR_C} strokeWidth={sw} opacity={0.85} />
        </g>
      )
    }

    const len1Label = `Length 1  ${ftInLabel(sc.length)}`
    const len2Label = `Length 2  ${ftInLabel(sc.length2 ?? sc.length)}`
    const widLabel  = ftInLabel(sc.width)

    // Length 1 — the vertical leg's full run, along its outer (right) edge. The
    // ruler line runs vertically, so the chip's WIDE axis (its pill width) is
    // parallel to the outward direction — centering it ON the line would fold
    // half its width back over the shape. Anchor its NEAR edge past the line
    // instead, so the whole pill sits to the right of it.
    const len1Chip = R(rx + gapLine + extra + tw(len1Label) / 2, 0)
    // Length 2 — the horizontal leg's full run, along its outer (bottom) edge.
    // The line runs horizontally, so the chip's THIN axis (its height) is
    // parallel to the outward direction — safe to offset by half its height.
    const len2Chip = R((lx + rx) / 2, by + gapLine + extra + th / 2)
    // Width — the tread width, measured across the vertical leg's top (free) edge.
    const widChip = R((ix + rx) / 2, ty - gapLine - extra - th / 2)

    return (
      <>
        {leader('len1-line', rx + gapLine, ty, rx + gapLine, by, true)}
        {leader('len2-line', lx, by + gapLine, rx, by + gapLine, false)}
        {leader('wid-line',  ix, ty - gapLine, rx, ty - gapLine, false)}
        {chip(len1Label, len1Chip.x, len1Chip.y, 'l1')}
        {chip(len2Label, len2Chip.x, len2Chip.y, 'l2')}
        {chip(widLabel,  widChip.x,  widChip.y,  'w')}
      </>
    )
  }

  // Width runs across the treads (local X), length along the run (local Y).
  // The bottom chip spans the on-screen X extent and the side chip the Y
  // extent, so a 90°/270° turn swaps which measurement each one shows.
  const upright = sc.rotation === 0 || sc.rotation === 180
  const acrossLabel = ftInLabel(upright ? sc.width : sc.length)   // on-screen horizontal extent
  const alongLabel  = ftInLabel(upright ? sc.length : sc.width)   // on-screen vertical extent
  return (
    <>
      {chip(alongLabel,  halfX + fs*0.6 + tw(alongLabel)/2, 0,                     'l')}
      {chip(acrossLabel, 0,                                 halfY + fs*0.5 + th/2, 'w')}
    </>
  )
}

// ── Component ────────────────────────────────────────────────────────

export function Step9Staircase({ onAnsweredNo }: { onAnsweredNo?: () => void }) {
  const { activeFloorData, activeFloor, activeStep, activeSurvey, setNoStaircases, addStaircase, updateStaircase, removeStaircase, setStepNote } = useSurveyStore()
  const fd = activeFloorData()
  const noteKey = `${activeFloor}-${activeStep}`
  const note = activeSurvey()?.stepNotes?.[noteKey]?.note ?? ''

  // phase: 'question' = yes/no · 'list' = overview · 'edit' = position + dimensions
  const [phase, setPhase] = useState<'question'|'list'|'edit'>(() => {
    const feat = fd?.interiorFeatures
    const stairs = feat?.staircases ?? []
    return (feat?.noStaircases !== undefined || stairs.length > 0) ? 'list' : 'question'
  })
  const [activeId, setActiveId] = useState<string|null>(null)
  // A gap chip tapped on the plan — typed in a sheet.
  const [gapEdit, setGapEdit] = useState<{ field: 'gapAbove' | 'gapBelow'; val: FtIn } | null>(null)
  // Plan geometry from the last render — keeps the staircase inside the footprint.
  const planRef = useRef<{ W: number; H: number; points: Pt[]; inset: number }|null>(null)
  const keepCtx = (ctx: PlanCtx) => { planRef.current = { W: ctx.W, H: ctx.H, points: ctx.shape.points as Pt[], inset: ctx.wallW / 2 } }
  // Centre fractions for a staircase at (x, y) in plan inches, nudged inside the footprint.
  const fitPct = (sc: StaircaseData, x: number, y: number) => {
    const g = planRef.current
    if (!g) return {}
    const c = fitStairCentre(sc, x, y, g.points, g.inset)
    return { xPct: c.x / g.W, yPct: c.y / g.H }
  }

  if (!fd) return null
  const staircases = fd.interiorFeatures.staircases ?? []
  // addStaircase generates the id internally; resolve '__last__' to the newest one.
  const resolvedId = activeId === '__last__' ? staircases[staircases.length-1]?.id ?? null : activeId
  const active = staircases.find(s => s.id === resolvedId) ?? null

  // Drop a default staircase at plan centre and jump straight into editing it.
  const addAndEdit = (type: StaircaseType = 'straight') => {
    const d = TYPE_DEFAULTS[type]
    addStaircase({
      type, rotation: 0, flipped: false, xPct: 0.5, yPct: 0.5,
      width: inchesToFtIn(d.w), length: inchesToFtIn(d.l),
      length2: d.l2 ? inchesToFtIn(d.l2) : undefined,
    })
    setActiveId('__last__')
    setPhase('edit')
  }
  // Any change that resizes or turns the staircase re-fits it inside the plan.
  const patch = (p: Partial<Omit<StaircaseData,'id'>>) => {
    if (!active) return
    const next = { ...active, ...p }
    const g = planRef.current
    updateStaircase(active.id, g ? { ...p, ...fitPct(next, next.xPct * g.W, next.yPct * g.H) } : p)
  }
  // Switch type, resetting to that type's typical dimensions.
  const setType = (type: StaircaseType) => {
    const d = TYPE_DEFAULTS[type]
    patch({ type, width: inchesToFtIn(d.w), length: inchesToFtIn(d.l), length2: d.l2 ? inchesToFtIn(d.l2) : undefined })
  }

  // Tap the plan to move the active staircase there.
  const handlePlanClick = (xSvg: number, ySvg: number) => {
    if (active) updateStaircase(active.id, fitPct(active, xSvg, ySvg))
  }

  // Drag the active staircase.
  const startDrag = useCallback((e: React.MouseEvent|React.TouchEvent, ctx: PlanCtx, sc: StaircaseData) => {
    e.stopPropagation()
    const svgEl = ctx.svgRef.current; const W=ctx.W, H=ctx.H
    const points = ctx.shape.points as Pt[], inset = ctx.wallW / 2
    const getP = (ev: MouseEvent|TouchEvent) => {
      const cl = 'touches' in ev ? ev.touches[0] : ev
      return svgPointOf(svgEl, cl.clientX, cl.clientY)
    }
    const sp0 = getP('touches' in e.nativeEvent ? e.nativeEvent : e.nativeEvent as MouseEvent)
    if (!sp0) return
    const dx = sp0.x - sc.xPct*W, dy = sp0.y - sc.yPct*H
    const onMove = (ev: MouseEvent|TouchEvent) => {
      const sp = getP(ev); if (!sp) return
      const c = fitStairCentre(sc, sp.x-dx, sp.y-dy, points, inset)
      updateStaircase(sc.id, { xPct: c.x/W, yPct: c.y/H })
    }
    const onUp = () => {
      window.removeEventListener('mousemove', onMove); window.removeEventListener('mouseup', onUp)
      window.removeEventListener('touchmove', onMove); window.removeEventListener('touchend', onUp)
    }
    window.addEventListener('mousemove', onMove); window.addEventListener('mouseup', onUp)
    window.addEventListener('touchmove', onMove, {passive:false}); window.addEventListener('touchend', onUp)
  }, [updateStaircase])

  // Upper floors can copy the floor below's staircases (2nd ← 1st; 3rd ← 2nd,
  // or the 1st when the 2nd has none) — same size, type and spot, refitted to
  // this floor's footprint. Photos aren't copied.
  const survey = activeSurvey()
  const belowKey = activeFloor === 'f2' ? 'f1'
    : activeFloor === 'f3' ? ((survey?.interiorFeatures?.f2?.staircases ?? []).length ? 'f2' : 'f1') : null
  const below = survey && belowKey ? survey.interiorFeatures?.[belowKey]?.staircases ?? [] : []
  const copyBelow = () => {
    if (!survey || !belowKey) return
    const from = floorData(survey, belowKey)
    const a = getShapePoints(from.layout, from.mirrored, from.outline)
    const b = getShapePoints(fd.layout, fd.mirrored, fd.outline)
    const shift = a.height - b.height   // a flat 3rd floor is drawn from its own rear wall
    setNoStaircases(false)
    for (const sc of below) {
      const { id: _id, photoUrl: _photo, photoUrls: _photos, ...rest } = sc
      const c = fitStairCentre(sc, sc.xPct * a.width, sc.yPct * a.height - shift, b.points as Pt[], 4)
      addStaircase({ ...rest, xPct: c.x / b.width, yPct: c.y / b.height })
    }
    setPhase('list')
  }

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
            onClick={() => { setNoStaircases(true); onAnsweredNo?.() }}
            className="flex-1 py-4 rounded-2xl text-base font-semibold border-2 border-neutral-200 bg-white text-neutral-700 hover:border-plot-400 hover:bg-plot-50 hover:text-plot-700 transition-all">
            No
          </button>
        </div>
        {below.length > 0 && belowKey && (
          <button onClick={copyBelow}
            className="w-full py-3.5 rounded-2xl border-2 border-dashed border-plot-300 bg-plot-50 text-sm font-semibold text-plot-700 hover:bg-plot-100 transition-colors">
            Same staircase as the {FLOOR_LABEL[belowKey]}
            <span className="block text-xs font-normal text-plot-700/70">Copies its size, type and position — adjust after if needed</span>
          </button>
        )}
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
            <button key={key} onClick={() => setType(key)}
              className={cn('flex-1 py-2.5 px-1 flex flex-col items-center gap-0.5 rounded-xl text-sm font-semibold border-2 transition-all',
                active.type === key ? 'border-plot-500 bg-plot-50 text-plot-700' : 'border-neutral-200 bg-white text-neutral-500 hover:border-plot-300')}>
              <span>{label}</span><span className="text-xs font-normal opacity-70">{desc}</span>
            </button>
          ))}
        </div>

        {/* Turn a quarter at a time / mirror it */}
        <div className="flex gap-2">
          <button onClick={() => patch({ rotation: ((active.rotation + 90) % 360) as StaircaseData['rotation'] })}
            className="flex-1 flex items-center justify-center gap-2 py-3 rounded-xl border-2 border-neutral-200 bg-white text-sm font-semibold text-neutral-700 hover:border-plot-300 active:scale-[0.98] transition-all">
            <RotateCw size={17} /> Rotate
          </button>
          <button onClick={() => patch({ flipped: !active.flipped })}
            className="flex-1 flex items-center justify-center gap-2 py-3 rounded-xl border-2 border-neutral-200 bg-white text-sm font-semibold text-neutral-700 hover:border-plot-300 active:scale-[0.98] transition-all">
            <FlipHorizontal2 size={17} /> Flip
          </button>
        </div>

        {/* Floor plan — drag or tap to position */}
        <FloorPlanSVG fd={fd} onPlanClick={handlePlanClick} hint="Drag the staircase or tap the plan to position it">
          {(ctx) => {
            keepCtx(ctx)
            const fs = ctx.scale*0.03
            return (
              <>
                {staircases.map(sc => {
                  const isActive = sc.id === resolvedId
                  const { halfX, halfY } = halfExtents(sc)
                  return (
                    <g key={sc.id}>
                      {isActive && <StairGapLines sc={sc} cx={sc.xPct*ctx.W} cy={sc.yPct*ctx.H} points={ctx.shape.points} fs={fs} showEmpty
                        onEdit={field => setGapEdit({ field, val: sc[field] ?? { ft: 0, in: 0 } })} />}
                      <g opacity={isActive ? 1 : 0.35} transform={`translate(${sc.xPct*ctx.W} ${sc.yPct*ctx.H})`}>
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
                    </g>
                  )
                })}
              </>
            )
          }}
        </FloorPlanSVG>

        {/* Dimensions — L-shape gets two leg lengths */}
        <div className="flex flex-col gap-2">
          <h3 className="text-sm font-semibold text-neutral-700">Size</h3>
          {active.type === 'l-shaped' ? (
            <div className="flex flex-wrap items-end gap-x-4 gap-y-2">
              <FtInInput compact label="Tread width" value={active.width} onChange={v => patch({ width: v })} />
              <FtInInput compact label="Length 1" value={active.length} onChange={v => patch({ length: v })} />
              <FtInInput compact label="Length 2" value={active.length2 ?? inchesToFtIn(84)} onChange={v => patch({ length2: v })} />
            </div>
          ) : (
            <div className="flex flex-wrap items-end gap-x-4 gap-y-2">
              <FtInInput compact label="Width" value={active.width} onChange={v => patch({ width: v })} />
              <FtInInput compact label="Length" value={active.length} onChange={v => patch({ length: v })} />
            </div>
          )}
        </div>

        {/* Gaps from the wall — same as the chimney */}
        <div className="flex flex-col gap-2">
          <h3 className="text-sm font-semibold text-neutral-700">Gap measurements</h3>
          <p className="text-xs text-neutral-400 -mt-1">From the staircase to the wall — the dashed lines on the plan show where. Tap a gap on the plan or type it here.</p>
          <div className="flex flex-wrap items-end gap-x-4 gap-y-2">
            <FtInInput compact label="Gap above" value={active.gapAbove ?? { ft: 0, in: 0 }} onChange={v => patch({ gapAbove: v })} />
            <FtInInput compact label="Gap below" value={active.gapBelow ?? { ft: 0, in: 0 }} onChange={v => patch({ gapBelow: v })} />
          </div>
        </div>

        {/* On-site photos (any number) */}
        <div className="flex flex-col gap-2">
          <h3 className="text-sm font-semibold text-neutral-700">Photos</h3>
          <PhotoStrip photos={photoList(active)} label="Add staircase photo"
            onChange={photos => patch({ photoUrls: photos, photoUrl: undefined })} />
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

        {gapEdit && (
          <>
            <div className="fixed inset-0 z-30 bg-black/25" onClick={() => setGapEdit(null)} />
            <div className="fixed bottom-0 left-0 right-0 z-40">
              <div className="bg-white rounded-t-2xl shadow-2xl border-t border-neutral-200 p-4 max-w-2xl mx-auto flex flex-col gap-4">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-neutral-900">
                    {gapEdit.field === 'gapAbove' ? 'Gap above' : 'Gap below'}
                    <span className="font-normal text-neutral-500"> · staircase to the wall</span>
                  </span>
                  <button onClick={() => setGapEdit(null)} aria-label="Close"><X size={16} className="text-neutral-400" /></button>
                </div>
                <FtInInput label="Measured gap" value={gapEdit.val} onChange={v => setGapEdit(g => g ? { ...g, val: v } : g)} />
                <button onClick={() => { patch({ [gapEdit.field]: gapEdit.val }); setGapEdit(null) }}
                  className="w-full bg-plot-500 hover:bg-plot-600 text-white py-2.5 rounded-xl text-sm font-semibold transition-colors">
                  Done
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    )
  }

  // ── Answered "No" — nothing more to place; just a confirmation + Next ─
  if (fd.interiorFeatures.noStaircases && staircases.length === 0) {
    return (
      <div className="flex flex-col gap-5">
        <div>
          <h2 className="text-lg font-semibold text-neutral-900">Staircase</h2>
          <p className="text-sm text-neutral-500 mt-0.5">No staircase on this floor.</p>
          {/* Tapped "No" by mistake? Undo straight into adding one. */}
          <button onClick={() => { setNoStaircases(false); addAndEdit() }}
            className="mt-3 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border-2 border-plot-300 bg-plot-50 text-sm font-semibold text-plot-700 hover:bg-plot-100">
            <Plus size={15} /> There is a staircase — add it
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
          {staircases.length === 0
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
          keepCtx(ctx)
          const fs = ctx.scale*0.03
          return (
            <>
              {staircases.map(sc => {
                const { halfX, halfY } = halfExtents(sc)
                return (
                  <g key={sc.id}>
                    <StairGapLines sc={sc} cx={sc.xPct*ctx.W} cy={sc.yPct*ctx.H} points={ctx.shape.points} fs={fs} />
                    <g transform={`translate(${sc.xPct*ctx.W} ${sc.yPct*ctx.H})`}>
                      <StairShape sc={sc} wallW={ctx.wallW} />
                      <DimChips sc={sc} halfX={halfX} halfY={halfY} fs={fs} />
                    </g>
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
            <div key={sc.id} className="flex flex-col bg-white border border-neutral-200 rounded-xl overflow-hidden">
              {photoList(sc)[0] && (
                <img src={photoList(sc)[0]} alt="Staircase" className="w-full object-cover max-h-36" />
              )}
              <div className="flex items-center justify-between px-4 py-2.5">
                <div>
                  <span className="text-sm font-semibold text-neutral-800 capitalize">
                    Staircase #{i + 1} — {sc.type.replace('-', ' ')}
                  </span>
                  <p className="text-xs text-neutral-400 mt-0.5">
                    {ftInLabel(sc.width)} wide · {ftInLabel(sc.length)} long
                    {photoList(sc).length > 0 ? ` · ${photoList(sc).length} photo${photoList(sc).length > 1 ? 's' : ''}` : ''}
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
            </div>
          ))}
        </div>
      )}

      {/* Second-staircase question — some floors keep two */}
      {staircases.length >= 1 && (
        <div className="rounded-2xl border border-neutral-200 bg-white p-4">
          <TransomToggle
            label="Is there an additional staircase?"
            value={staircases.length >= 2}
            onChange={v => {
              if (v && staircases.length < 2) addAndEdit()
              else if (!v && staircases.length >= 2) removeStaircase(staircases[staircases.length - 1].id)
            }}
          />
        </div>
      )}

      <button onClick={() => addAndEdit()}
        className="flex items-center justify-center gap-2 w-full py-2.5 border-2 border-dashed border-plot-300 text-plot-600 rounded-xl text-sm font-semibold hover:bg-plot-50 transition-colors">
        <Plus size={15} /> Add Staircase
      </button>

      <div className="rounded-2xl border border-neutral-200 bg-white p-4">
        <label className="text-sm font-semibold text-neutral-700">Additional notes</label>
        <textarea
          value={note}
          onChange={e => setStepNote(noteKey, { note: e.target.value })}
          placeholder="Anything else worth recording about the staircase…"
          rows={3}
          className="w-full mt-2 border border-neutral-300 rounded-xl px-3 py-2.5 text-sm text-neutral-900 placeholder-neutral-400 focus:outline-none focus:ring-2 focus:ring-plot-300 focus:border-plot-400 transition-all bg-white resize-none"
        />
      </div>
    </div>
  )
}
