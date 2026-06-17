import { useMemo } from 'react'
import type { Survey, FloorKey } from '@/types/survey'
import { floorData, ftInToInches, ftInLabel, inchesToFtIn } from '@/types/survey'
import { getShapePoints, pointsToPath, getDimAnnotations } from '@/lib/geometry'
import { packLabels } from '@/lib/dimLayout'
import { buildWalls } from '@/lib/planUtils'
import type { WallSeg } from '@/lib/planUtils'

const WALL_C    = '#2C3E50'
const FILL_C    = '#F7F2E8'
const ACCENT    = '#0E8C87'
const WIN_C     = '#2C3E50'
const DIM_C     = '#94A3B8'
const DIM_TXT   = '#475569'
const CHIMNEY_C = '#6B5E52'
const VEST_C    = '#3E7C77'
const STAIR_C   = '#3A5FA3'

/** A single floor rendered as a clean, static architectural plan with full
 *  dimensions — used in the survey's final review/export output. */
export function FinalFloorPlan({ survey, floorKey }: { survey: Survey; floorKey: FloorKey }) {
  const fd = floorData(survey, floorKey)
  const shape = useMemo(() => getShapePoints(fd.layout, fd.mirrored, fd.outline), [fd.layout, fd.mirrored, fd.outline])
  const wallList = useMemo(() => buildWalls(shape), [shape])
  const path = pointsToPath(shape.points)
  const W = shape.width, H = shape.height
  const scale = Math.max(W, H)
  const wallW = Math.max(Math.min(scale * 0.018, 9), 4)
  const dimFs = scale * 0.026

  // shared dimension-chain geometry (used by renderDimChain + wallDepth)
  const dimD = Math.max(wallW * 4, scale * 0.055)   // inner dim line offset
  const dimRow0 = dimD + dimFs * 0.95               // row-0 label distance
  const dimRowStep = dimFs * 1.5
  const dimRowOff = (r: number) => dimRow0 + r * dimRowStep
  const dimLabelGap = dimFs * 0.5

  /** Outward extent (plan units) consumed by a wall's dimension labels. */
  const wallDepth = (side: string): number => {
    const wall = wallList.find(w => w.side === side)
    if (!wall) return 0
    const ops = fd.openings.filter(o => o.wall === side && ftInToInches(o.offsetFromEdge) >= 0)
    if (!ops.length) return 0
    const len = wall.len
    const bnd = [0]
    ops.forEach(op => {
      const s = Math.min(ftInToInches(op.offsetFromEdge), len)
      const w = Math.min(Math.max(ftInToInches(op.width), 6), len - s)
      bnd.push(Math.round(s), Math.round(s + w))
    })
    bnd.push(Math.round(len))
    const uniq = Array.from(new Set(bnd)).sort((a, b) => a - b)
    const segs: { a: number; b: number; tw: number }[] = []
    for (let i = 0; i < uniq.length - 1; i++) {
      const a = uniq[i], b = uniq[i + 1]
      if (b - a < 1) continue
      const lbl = ftInLabel(inchesToFtIn(b - a))
      segs.push({ a, b, tw: lbl.length * dimFs * 0.56 + dimFs * 0.7 })
    }
    const placements = packLabels(segs, dimLabelGap)
    const maxRow = placements.reduce((m, p) => Math.max(m, p.row), 0)
    return dimRowOff(maxRow) + dimFs
  }

  // ── door / window symbols ────────────────────────────────────────
  const renderOpeningSymbols = (wall: WallSeg) => {
    const { x1, y1, ux, uy, nx, ny, len, sweep } = wall
    const ops = fd.openings.filter(o => o.wall === wall.side && ftInToInches(o.offsetFromEdge) >= 0)
      .sort((a, b) => ftInToInches(a.offsetFromEdge) - ftInToInches(b.offsetFromEdge))
    if (!ops.length) return null
    const parts: React.ReactNode[] = []
    parts.push(<line key="erase" x1={x1} y1={y1} x2={x1+ux*len} y2={y1+uy*len} stroke="white" strokeWidth={wallW+1.5} />)
    let pos = 0
    ops.forEach((op, i) => {
      const start = Math.min(ftInToInches(op.offsetFromEdge), len)
      const w = Math.min(Math.max(ftInToInches(op.width), 6), len - start)
      if (start > pos) parts.push(<line key={`p${i}`} x1={x1+ux*pos} y1={y1+uy*pos} x2={x1+ux*start} y2={y1+uy*start} stroke={WALL_C} strokeWidth={wallW} />)
      const hx = x1+ux*start, hy = y1+uy*start
      if (op.type === 'door') {
        const ehx = op.hingeRight ? hx + ux*w : hx
        const ehy = op.hingeRight ? hy + uy*w : hy
        const eux = op.hingeRight ? -ux : ux, euy = op.hingeRight ? -uy : uy
        const enx = op.swingOut ? -nx : nx,   eny = op.swingOut ? -ny : ny
        let sw: 0 | 1 = sweep
        if (op.hingeRight) sw = (1 - sw) as 0 | 1
        if (op.swingOut)   sw = (1 - sw) as 0 | 1
        const tx = ehx + enx*w, ty = ehy + eny*w
        const ex = ehx + eux*w, ey = ehy + euy*w
        parts.push(
          <g key={`d${i}`}>
            <line x1={ehx} y1={ehy} x2={tx} y2={ty} stroke={ACCENT} strokeWidth={Math.max(w*0.04,1.4)} strokeLinecap="round" />
            <path d={`M ${tx} ${ty} A ${w} ${w} 0 0 ${sw} ${ex} ${ey}`} fill="none" stroke={ACCENT} strokeWidth={Math.max(w*0.03,1)} />
          </g>
        )
      } else {
        const ex = hx+ux*w, ey = hy+uy*w
        const half = wallW/2
        const ax = hx+nx*half, ay = hy+ny*half
        const bx = ex+nx*half, by = ey+ny*half
        const cx = ex-nx*half, cy = ey-ny*half
        const dx = hx-nx*half, dy = hy-ny*half
        const wsw = Math.max(wallW*0.14, 0.7)
        parts.push(
          <g key={`w${i}`}>
            <line x1={hx} y1={hy} x2={ex} y2={ey} stroke="white" strokeWidth={wallW+2} />
            {/* Frame box across the wall thickness */}
            <path d={`M ${ax} ${ay} L ${bx} ${by} L ${cx} ${cy} L ${dx} ${dy} Z`}
              fill="white" stroke={WIN_C} strokeWidth={wsw} />
            {/* Centre glass line */}
            <line x1={hx} y1={hy} x2={ex} y2={ey} stroke={WIN_C} strokeWidth={wsw} />
          </g>
        )
      }
      pos = start + w
    })
    if (pos < len - 0.01) parts.push(<line key="tail" x1={x1+ux*pos} y1={y1+uy*pos} x2={x1+ux*len} y2={y1+uy*len} stroke={WALL_C} strokeWidth={wallW} />)
    return <g key={`sym-${wall.side}`}>{parts}</g>
  }

  // ── static dimension chain (witness lines + 2-lane labels) ───────
  const renderDimChain = (wall: WallSeg) => {
    const { x1, y1, ux, uy, nx, ny, len } = wall
    const ops = fd.openings.filter(o => o.wall === wall.side && ftInToInches(o.offsetFromEdge) >= 0)
      .sort((a, b) => ftInToInches(a.offsetFromEdge) - ftInToInches(b.offsetFromEdge))
    if (!ops.length) return null

    const ex = -nx, ey = -ny
    const sw = scale * 0.0045
    const d = dimD
    const gap0 = wallW * 0.9
    const tickHalf = dimFs * 0.42
    const rowOff = dimRowOff
    const labelGap = dimLabelGap

    const boundaries = [0]
    ops.forEach(op => {
      const s = Math.min(ftInToInches(op.offsetFromEdge), len)
      const w = Math.min(Math.max(ftInToInches(op.width), 6), len - s)
      boundaries.push(Math.round(s), Math.round(s + w))
    })
    boundaries.push(Math.round(len))
    const uniq = Array.from(new Set(boundaries)).sort((a, b) => a - b)

    const at = (t: number, off: number) => ({ x: x1 + ux*t + ex*off, y: y1 + uy*t + ey*off })
    const out: React.ReactNode[] = []

    // segments + smart row packing
    type Seg = { a: number; b: number; lbl: string; tw: number; isOpening: boolean; row: number }
    const opStarts = new Set(ops.map(o => Math.round(ftInToInches(o.offsetFromEdge))))
    const segs: Seg[] = []
    for (let i = 0; i < uniq.length-1; i++) {
      const a = uniq[i], b = uniq[i+1]
      if (b - a < 1) continue
      const lbl = ftInLabel(inchesToFtIn(b-a))
      segs.push({ a, b, lbl, tw: lbl.length*dimFs*0.56 + dimFs*0.7, isOpening: opStarts.has(a), row: 0 })
    }
    const placements = packLabels(segs.map(s => ({ a: s.a, b: s.b, tw: s.tw })), labelGap)
    placements.forEach((p, i) => { segs[i].row = p.row })
    const maxRow = segs.reduce((m, s) => Math.max(m, s.row), 0)

    // Witness lines
    uniq.forEach(bv => {
      const from = at(bv, gap0), to = at(bv, rowOff(maxRow) + dimFs)
      out.push(<line key={`w${bv}`} x1={from.x} y1={from.y} x2={to.x} y2={to.y} stroke={DIM_C} strokeWidth={sw} />)
    })
    // Inner dim line + ticks
    const ia = at(uniq[0], d), ib = at(uniq[uniq.length-1], d)
    out.push(<line key="il" x1={ia.x} y1={ia.y} x2={ib.x} y2={ib.y} stroke={DIM_C} strokeWidth={sw} />)
    const slx = ux+ex, sly = uy+ey, sl = Math.hypot(slx,sly)||1
    const sdx = slx/sl*tickHalf, sdy = sly/sl*tickHalf
    uniq.forEach(bv => {
      const p = at(bv, d)
      out.push(<line key={`t${bv}`} x1={p.x-sdx} y1={p.y-sdy} x2={p.x+sdx} y2={p.y+sdy} stroke={DIM_C} strokeWidth={sw} />)
    })

    // labels in stacked rows, leader lines when offset
    for (const s of segs) {
      const mid = (s.a + s.b) / 2
      const c = at(mid, rowOff(s.row))
      const th = dimFs * 1.3
      if (s.row > 0) {
        const tickPt = at(mid, d), edge = at(mid, rowOff(s.row) - th/2)
        out.push(<line key={`ld${s.a}-${s.b}`} x1={tickPt.x} y1={tickPt.y} x2={edge.x} y2={edge.y}
          stroke={DIM_C} strokeWidth={sw} strokeDasharray={`${dimFs*0.18} ${dimFs*0.12}`} />)
        out.push(<circle key={`lddot${s.a}-${s.b}`} cx={tickPt.x} cy={tickPt.y} r={sw*1.6} fill={DIM_C} />)
      }
      out.push(
        <g key={`l${s.a}-${s.b}`}>
          <rect x={c.x-s.tw/2} y={c.y-th/2} width={s.tw} height={th} rx={th/2}
            fill={s.isOpening ? ACCENT : 'white'} stroke={s.isOpening ? ACCENT : DIM_C} strokeWidth={sw} />
          <text x={c.x} y={c.y} textAnchor="middle" dominantBaseline="central"
            fontSize={dimFs} fontWeight={s.isOpening?700:600} fontFamily="system-ui,sans-serif"
            fill={s.isOpening ? 'white' : ACCENT}>{s.lbl}</text>
        </g>
      )
    }
    return <g key={`dim-${wall.side}`}>{out}</g>
  }

  // ── interior features ────────────────────────────────────────────
  const v = fd.interiorFeatures.vestibule
  const vSide = v?.side ?? 'left'
  const staircases = fd.interiorFeatures.staircases ?? []
  const chimneys = fd.interiorFeatures.chimneys.filter(c => typeof c.xPct === 'number')

  // Push the overall (outline) dimension lines & labels clear of each wall's
  // opening-label stack so they never collide.
  const pad = shape.pad
  const annMargin = dimFs * 0.8
  type Ann = ReturnType<typeof getDimAnnotations>[number]
  const adjustAnn = (a: Ann): Ann => {
    if (a.axis === 'h' && a.svgY > H) {           // below front wall
      const y = H + Math.max(pad * 0.45, wallDepth('front') + annMargin)
      return { ...a, ly1: y, ly2: y, svgY: y + dimFs * 1.25 }
    }
    if (a.axis === 'h' && a.svgY < 0) {           // above rear wall
      const y = -Math.max(pad * 0.45, wallDepth('rear') + annMargin)
      return { ...a, ly1: y, ly2: y, svgY: y - dimFs * 1.25 }
    }
    if (a.axis === 'v' && a.svgX > W) {           // right of right wall
      const x = W + Math.max(pad * 0.45, wallDepth('right') + annMargin)
      return { ...a, lx1: x, lx2: x, svgX: x + dimFs * 1.25 }
    }
    if (a.axis === 'v' && a.svgX < 0) {           // left of left wall
      const x = -Math.max(pad * 0.45, wallDepth('left') + annMargin)
      return { ...a, lx1: x, lx2: x, svgX: x - dimFs * 1.25 }
    }
    return a
  }

  // Cardinal labels pushed outside the front/rear dimension rows.
  const frontLabelY = H + Math.max(pad * 0.45, wallDepth('front') + annMargin) + dimFs * 1.25
  const rearLabelY  = -Math.max(pad * 0.45, wallDepth('rear') + annMargin) - dimFs * 1.25
  const frontCardinalY = frontLabelY + dimFs * 1.5
  const rearCardinalY  = rearLabelY - dimFs * 1.2

  // Extend the viewBox if the pushed-out labels reach past the default padding.
  const [vbX, vbY, vbW, vbH0] = shape.viewBox.split(' ').map(Number)
  const bottomNeeded = frontCardinalY + dimFs
  const topNeeded = rearCardinalY - dimFs
  const vy = Math.min(vbY, topNeeded)
  const vh = Math.max(vbY + vbH0, bottomNeeded) - vy
  const viewBox = `${vbX} ${vy} ${vbW} ${vh}`

  // small static caption chip (used for feature dimensions)
  const featLabel = (key: string, text: string, cx: number, cy: number, accent = false) => {
    const fw = text.length * dimFs * 0.52 + dimFs * 0.8
    const fh = dimFs * 1.28
    return (
      <g key={key}>
        <rect x={cx - fw/2} y={cy - fh/2} width={fw} height={fh} rx={fh/2}
          fill="white" stroke={accent ? VEST_C : DIM_C} strokeWidth={scale*0.0045} />
        <text x={cx} y={cy} textAnchor="middle" dominantBaseline="central"
          fontSize={dimFs*0.92} fontWeight="700" fontFamily="system-ui,sans-serif"
          fill={accent ? VEST_C : DIM_TXT}>{text}</text>
      </g>
    )
  }

  return (
    <svg viewBox={viewBox} preserveAspectRatio="xMidYMid meet" xmlns="http://www.w3.org/2000/svg"
      style={{ width: '100%', height: 'auto', display: 'block' }}>
      <path d={path} fill={FILL_C} stroke="none" />
      <path d={path} fill="none" stroke={WALL_C} strokeWidth={wallW} strokeLinejoin="miter" />

      {/* Vestibule FIRST — so the exterior front-wall door drawn afterwards stays visible */}
      {v && (() => {
        const wIn = ftInToInches(v.width), dIn = ftInToInches(v.depth)
        const inset = wallW/2, vestW = wallW*0.85
        const vTop  = H - dIn
        const sideX = vSide === 'left' ? wIn : W - wIn
        const backX1 = vSide === 'left' ? inset : sideX
        const backX2 = vSide === 'left' ? sideX : W - inset
        // interior vestibule door, centred on the back wall (matches editing view)
        const doorW = Math.min(wIn * 0.7, 40)
        const vestCx = (backX1 + backX2) / 2
        const openStart = vestCx - doorW/2, openEnd = vestCx + doorW/2
        const hingeX = vSide === 'left' ? openStart : openEnd
        const arcEndX = vSide === 'left' ? openEnd : openStart
        const leafTipY = vTop - doorW
        // Swing the leaf up into the main room (arc centred on the hinge).
        const sweep: 0|1 = vSide === 'left' ? 0 : 1
        return (
          <g key="vest">
            <rect x={vSide==='left'?inset:sideX} y={vTop}
              width={vSide==='left'?sideX-inset:(W-inset)-sideX} height={H-vTop-inset}
              fill="#FEF3E2" opacity={0.85} />
            {/* back wall split around the door */}
            <line x1={backX1} y1={vTop} x2={openStart} y2={vTop} stroke={VEST_C} strokeWidth={vestW} strokeLinecap="butt" />
            <line x1={openEnd} y1={vTop} x2={backX2} y2={vTop} stroke={VEST_C} strokeWidth={vestW} strokeLinecap="butt" />
            <line x1={sideX} y1={vTop} x2={sideX} y2={H-inset} stroke={VEST_C} strokeWidth={vestW} strokeLinecap="butt" />
            {/* door leaf + swing arc */}
            <line x1={hingeX} y1={vTop} x2={hingeX} y2={leafTipY} stroke={VEST_C} strokeWidth={Math.max(vestW*0.3,1.2)} strokeLinecap="round" />
            <path d={`M ${hingeX} ${leafTipY} A ${doorW} ${doorW} 0 0 ${sweep} ${arcEndX} ${vTop}`}
              fill="none" stroke={VEST_C} strokeWidth={Math.max(vestW*0.22,0.9)} strokeDasharray={`${doorW*0.14} ${doorW*0.09}`} />
          </g>
        )
      })()}

      {/* Openings — drawn AFTER vestibule so the entry door is never hidden */}
      {wallList.map(w => renderOpeningSymbols(w))}

      {/* Chimneys */}
      {chimneys.map(ch => {
        const cx = ch.xPct*W, cy = ch.yPct*H
        const cw = ftInToInches(ch.thickness), cl = ftInToInches(ch.length)
        return (
          <g key={ch.id} transform={`translate(${cx} ${cy}) rotate(${ch.rotation ?? 0})`}>
            <rect x={-cw/2} y={-cl/2} width={cw} height={cl} fill={CHIMNEY_C} opacity={0.85} />
          </g>
        )
      })}

      {/* Staircases (simple footprint for final output) */}
      {staircases.map(sc => {
        const cx = sc.xPct*W, cy = sc.yPct*H
        const hw = ftInToInches(sc.width)/2, hl = ftInToInches(sc.length)/2
        const step = Math.max(Math.min(hl*0.18,11),7)
        const treads: React.ReactNode[] = []
        for (let yy = -hl+step, k=0; yy < hl-0.5; yy += step, k++)
          treads.push(<line key={k} x1={-hw} y1={yy} x2={hw} y2={yy} stroke={STAIR_C} strokeWidth={Math.max(wallW*0.2,0.8)} opacity={0.6} />)
        return (
          <g key={sc.id} transform={`translate(${cx} ${cy}) rotate(${sc.rotation})`}>
            <rect x={-hw} y={-hl} width={hw*2} height={hl*2} fill={STAIR_C} opacity={0.16} stroke={STAIR_C} strokeWidth={wallW*0.5} />
            {treads}
          </g>
        )
      })}

      {/* Opening dimension chains */}
      {wallList.map(w => renderDimChain(w))}

      {/* Feature dimensions — vestibule & staircases shown on every floor */}
      {v && (() => {
        const wIn = ftInToInches(v.width), dIn = ftInToInches(v.depth)
        const vTop = H - dIn
        const sideX = vSide === 'left' ? wIn : W - wIn
        const cx = vSide === 'left' ? (wallW/2 + sideX)/2 : (sideX + (W - wallW/2))/2
        return (
          <g key="vest-dims">
            {featLabel('vw', ftInLabel(v.width), cx, vTop - dimFs*1.1, true)}
            {featLabel('vd', ftInLabel(v.depth),
              vSide === 'left' ? sideX + dimFs*2.0 : sideX - dimFs*2.0, vTop + dIn/2, true)}
          </g>
        )
      })()}
      {staircases.map(sc => {
        const cx = sc.xPct*W, cy = sc.yPct*H
        const rot = sc.rotation
        // vertical extent of the (rotated) footprint, to place the caption clear of it
        const hw = ftInToInches(sc.width)/2, hl = ftInToInches(sc.length)/2
        const vy = (rot === 90 || rot === 270) ? hw : hl
        const cap = `${ftInLabel(sc.width)} × ${ftInLabel(sc.length)}`
        return featLabel(`sc-${sc.id}`, cap, cx, cy + vy + dimFs*1.2)
      })}

      {/* Outline overall dimensions — pushed clear of opening-label stacks */}
      {getDimAnnotations(fd.layout, fd.mirrored, fd.outline, shape).map(a0 => {
        const a = adjustAnn(a0)
        const lw = a.label.length * dimFs * 0.62 + dimFs * 0.6
        return (
          <g key={`o-${a.key}`}>
            <line x1={a.lx1} y1={a.ly1} x2={a.lx2} y2={a.ly2} stroke={DIM_C} strokeWidth={scale*0.005}
              strokeDasharray={`${scale*0.018} ${scale*0.011}`} />
            <rect x={a.svgX - lw/2} y={a.svgY - dimFs*0.72} width={lw} height={dimFs*1.44} rx={dimFs*0.3} fill="white" />
            <text x={a.svgX} y={a.svgY} textAnchor="middle" dominantBaseline="central"
              fontSize={dimFs*1.05} fontWeight="700" fill={DIM_TXT} fontFamily="system-ui,sans-serif">{a.label}</text>
          </g>
        )
      })}

      {/* Cardinal labels */}
      <text x={W/2} y={rearCardinalY} textAnchor="middle" fontSize={dimFs*0.95} fill={DIM_C} fontFamily="system-ui,sans-serif" letterSpacing="0.12em">REAR</text>
      <text x={W/2} y={frontCardinalY} textAnchor="middle" fontSize={dimFs*0.95} fill={DIM_C} fontFamily="system-ui,sans-serif" letterSpacing="0.12em">FRONT · STREET</text>
    </svg>
  )
}
