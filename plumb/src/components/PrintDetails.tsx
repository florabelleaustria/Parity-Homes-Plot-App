import type { FloorData, Opening, OpeningDims } from '@/types/survey'
import { ftInToInches, ftInLabel, defaultOpeningDims } from '@/types/survey'
import { getShapePoints, pointsToPath } from '@/lib/geometry'
import { buildWalls, type WallSeg } from '@/lib/planUtils'
import { DoorSVG, WindowSVG } from '@/components/FloorPlanSVG'
import { VestibuleLayer } from '@/components/VestibuleLayer'
import { wallSegments, windowNumbers } from '@/components/OpeningGapPlan'
import { StairShape, DimChips, StairGapLines, halfExtents } from '@/steps/Step9Staircase'
import { frontDoorWidthIn } from '@/lib/openingPresets'
import { wallName } from '@/lib/area'

// Focused report drawings — each one shows ONE thing (a wall's gaps, the
// vestibule, the stairs…) so no plan in the PDF has to carry everything.
// Coordinates: 1 unit = 1 inch, y=0 = rear wall, y=H = front/street.

type Shape = ReturnType<typeof getShapePoints>

const WALL_C  = '#333333'
const FILL_C  = '#F7F2E8'
const DIM_C   = '#A69C90'
const ACCENT  = '#5175A9'
const CHIMNEY_C = '#9A6440'
const PART_C  = '#5175A9'
const REBUILD_C = '#C25B2C'
const FONT = 'system-ui,sans-serif'

export const planWallW = (shape: Shape) => Math.max(Math.max(shape.width, shape.height) * 0.015, 3)

// ── Shared pieces ────────────────────────────────────────────────────

/** Door/window symbols on one wall — the same symbols as the live survey plan. */
export function renderWallSymbols(wall: WallSeg, openings: Opening[], wallW: number) {
  const { x1, y1, ux, uy, nx, ny, len } = wall
  const ops = openings.filter(o => o.wall === wall.side && ftInToInches(o.offsetFromEdge) >= 0)
    .sort((a, b) => ftInToInches(a.offsetFromEdge) - ftInToInches(b.offsetFromEdge))
  if (!ops.length) return null

  const parts: React.ReactNode[] = []
  // Erase the wall stroke where openings sit, then re-draw the solid pier runs.
  parts.push(<line key="erase" x1={x1} y1={y1} x2={x1 + ux * len} y2={y1 + uy * len} stroke="white" strokeWidth={wallW + 1.5} />)
  let pos = 0
  ops.forEach((op, i) => {
    const start = Math.min(ftInToInches(op.offsetFromEdge), len)
    const w = Math.min(Math.max(ftInToInches(op.width), 6), len - start)
    if (start > pos) parts.push(<line key={`p${i}`} x1={x1 + ux * pos} y1={y1 + uy * pos} x2={x1 + ux * start} y2={y1 + uy * start} stroke={WALL_C} strokeWidth={wallW} strokeLinecap="butt" />)
    const hx = x1 + ux * start, hy = y1 + uy * start
    parts.push(op.type === 'door'
      ? <DoorSVG key={`d${i}`} hx={hx} hy={hy} ux={ux} uy={uy} nx={nx} ny={ny} w={w} wallW={wallW} hingeRight={op.hingeRight} swingOut={op.swingOut} />
      : <WindowSVG key={`w${i}`} hx={hx} hy={hy} ux={ux} uy={uy} nx={nx} ny={ny} w={w} wallW={wallW} />)
    pos = start + w
  })
  if (pos < len - 0.01) parts.push(<line key="tail" x1={x1 + ux * pos} y1={y1 + uy * pos} x2={x1 + ux * len} y2={y1 + uy * len} stroke={WALL_C} strokeWidth={wallW} strokeLinecap="butt" />)
  return <g key={`wall-${wall.side}`}>{parts}</g>
}

/** Floor fill + walls + every door/window symbol. */
function PlanBase({ fd, shape, wallW, walls }: { fd: FloorData; shape: Shape; wallW: number; walls: WallSeg[] }) {
  const path = pointsToPath(shape.points)
  return (
    <>
      <path d={path} fill={FILL_C} stroke="none" />
      <path d={path} fill="none" stroke={WALL_C} strokeWidth={wallW} strokeLinejoin="miter" />
      {walls.filter(w => fd.openings.some(o => o.wall === w.side)).map(w => renderWallSymbols(w, fd.openings, wallW))}
    </>
  )
}

/** A rounded measurement label. */
function Chip({ x, y, label, fs, color = ACCENT, solid = false }: { x: number; y: number; label: string; fs: number; color?: string; solid?: boolean }) {
  const w = label.length * fs * 0.6 + fs * 1.0
  const h = fs * 1.5
  return (
    <g>
      <rect x={x - w / 2} y={y - h / 2} width={w} height={h} rx={h / 2}
        fill={solid ? color : 'white'} stroke={color} strokeWidth={fs * 0.1} />
      <text x={x} y={y} textAnchor="middle" dominantBaseline="central"
        fontSize={fs} fontWeight={700} fill={solid ? 'white' : color} fontFamily={FONT}>{label}</text>
    </g>
  )
}
const chipW = (label: string, fs: number) => label.length * fs * 0.6 + fs * 1.0

/** Tight whole-plan viewBox (just room for labels past the walls), grown
 *  upward for a flat 3rd floor's roof box. */
function fullViewBox(fd: FloorData, shape: Shape): string {
  const W = shape.width, H = shape.height
  const p = Math.max(W, H) * 0.14
  let vy = -p, vh = H + p * 2
  const ghost = fd.ghost
  if (ghost) {
    const top = Math.min(vy, ghost.minY - p * 0.5)
    vh += vy - top; vy = top
  }
  return `${-p} ${vy} ${W + p * 2} ${vh}`
}

// ── Wall gap strip (front / rear) ────────────────────────────────────

/**
 * Zoomed strip of one wall showing just the gaps the surveyor measured
 * (door↔W1, W1↔W2, W2↔side wall on the rear…) — same segments and W-numbers as the app.
 */
export function WallGapStrip({ fd, shape, wallSide, dims }: { fd: FloorData; shape: Shape; wallSide: 'front' | 'rear'; dims?: OpeningDims }) {
  const walls = buildWalls(shape)
  const wall = walls.find(w => w.side === wallSide)
  const ops = fd.openings.filter(o => o.wall === wallSide)
  if (!wall || !ops.length) return null
  const segs = wallSegments(ops, walls, true, wallSide !== 'front')
  if (!segs.length) return null

  const W = shape.width, H = shape.height
  const wallW = planWallW(shape)
  const fs = Math.max(wall.len, 150) * 0.042
  const out = { x: -wall.nx, y: -wall.ny }            // away from the room
  const at = (d: number, off: number) => ({ x: wall.x1 + wall.ux * d + out.x * off, y: wall.y1 + wall.uy * d + out.y * off })

  // Chips on tiers so close gaps never overlap.
  const lineOff = wallW / 2 + fs * 0.9
  const chipOff0 = lineOff + fs * 1.5
  const tierGap = fs * 1.8
  const placed: { a: number; b: number; tier: number }[] = []
  const chips = segs.map(s => {
    const val = fd.gapAnnotations?.[s.key]
    const label = val && ftInToInches(val) > 0 ? ftInLabel(val) : 'not measured'
    const mid = (s.start + s.end) / 2
    const half = chipW(label, fs) / 2 + fs * 0.3
    let tier = 0
    while (placed.some(p => p.tier === tier && !(mid + half <= p.a || mid - half >= p.b))) tier++
    placed.push({ a: mid - half, b: mid + half, tier })
    return { s, label, mid, tier, measured: label !== 'not measured' }
  })
  const maxTier = chips.reduce((m, c) => Math.max(m, c.tier), 0)

  // Opening tags (Door / W1 / W2) just inside the wall.
  const winNo = windowNumbers(ops, walls)
  const tags = ops.map(o => {
    const start = Math.min(ftInToInches(o.offsetFromEdge), wall.len)
    const w = Math.min(Math.max(ftInToInches(o.width), 6), wall.len - start)
    const p = at(start + w / 2, -(wallW / 2 + fs * 1.3))
    return { id: o.id, x: p.x, y: p.y, label: o.type === 'door' ? 'Door' : `W${winNo.get(o.id) ?? ''}`, door: o.type === 'door' }
  })

  // Crop: the wall's run ± a margin, a slice of the room inside, the chips outside.
  const m = fs * 2.5
  const xs = [wall.x1, wall.x2]
  const vx = Math.min(...xs) - m, vw = Math.abs(wall.x2 - wall.x1) + m * 2
  const vest = fd.interiorFeatures.vestibule
  // Same depth for front and rear so both strips print at the same scale.
  const inside = Math.max(vest ? ftInToInches(vest.depth) + fs * 1.5 : 0, fs * 5)
  const outside = chipOff0 + maxTier * tierGap + fs * 1.4
  const vy = wallSide === 'front' ? H - inside : -outside
  const vh = inside + outside
  const d = dims ?? defaultOpeningDims()

  return (
    <svg viewBox={`${vx} ${vy} ${vw} ${vh}`} className="print-detail-svg" xmlns="http://www.w3.org/2000/svg">
      <PlanBase fd={fd} shape={shape} wallW={wallW} walls={walls} />
      {wallSide === 'front' && vest && (
        <VestibuleLayer vestibule={vest} W={W} H={H} wallW={wallW} scale={Math.max(W, H)} showLabel={false} showDoor
          doorWidthIn={frontDoorWidthIn(d, ftInToInches(vest.width))} />
      )}
      {tags.map(t => <Chip key={t.id} x={t.x} y={t.y} label={t.label} fs={fs * 0.85} color={t.door ? '#45423E' : ACCENT} solid />)}
      {chips.map(c => {
        const A = at(c.s.start, lineOff), B = at(c.s.end, lineOff)
        const tick = fs * 0.45
        const C = at(c.mid, chipOff0 + c.tier * tierGap)
        const color = c.measured ? ACCENT : DIM_C
        return (
          <g key={c.s.key}>
            <line x1={A.x} y1={A.y} x2={B.x} y2={B.y} stroke={color} strokeWidth={fs * 0.1} />
            <line x1={A.x} y1={A.y - tick} x2={A.x} y2={A.y + tick} stroke={color} strokeWidth={fs * 0.1} />
            <line x1={B.x} y1={B.y - tick} x2={B.x} y2={B.y + tick} stroke={color} strokeWidth={fs * 0.1} />
            {c.tier > 0 && (() => { const L = at(c.mid, lineOff); return <line x1={L.x} y1={L.y} x2={C.x} y2={C.y} stroke={color} strokeWidth={fs * 0.07} strokeDasharray={`${fs * 0.3} ${fs * 0.2}`} /> })()}
            <Chip x={C.x} y={C.y} label={c.label} fs={fs} color={color} />
          </g>
        )
      })}
    </svg>
  )
}

// ── Vestibule close-up ───────────────────────────────────────────────

/** The vestibule corner only, with its inside width and depth. */
export function VestibuleDetail({ fd, shape, dims }: { fd: FloorData; shape: Shape; dims?: OpeningDims }) {
  const v = fd.interiorFeatures.vestibule
  if (!v) return null
  const wIn = ftInToInches(v.width), dIn = ftInToInches(v.depth)
  if (wIn <= 0 || dIn <= 0) return null
  const W = shape.width, H = shape.height
  const walls = buildWalls(shape)
  const wallW = planWallW(shape)
  const side = v.side ?? 'left'
  const fs = Math.max(wIn, dIn) * 0.075
  const m = fs * 2.5
  const sideX = side === 'left' ? wIn : W - wIn
  const widthLabel = `${ftInLabel(v.width)} wide`
  const depthLabel = `${ftInLabel(v.depth)} deep`
  const roomSide = chipW(depthLabel, fs) + fs * 3          // room for the depth label beside it
  const vx = side === 'left' ? -m : W - wIn - roomSide
  const vw = wIn + m + roomSide
  const vy = H - dIn - fs * 4
  const vh = dIn + fs * 4 + m

  const x0 = side === 'left' ? wallW / 2 : sideX, x1 = side === 'left' ? sideX : W - wallW / 2
  const wy = H - dIn - fs * 1.6                            // width dim line, just above the vestibule
  const dx = side === 'left' ? sideX + fs * 1.4 : sideX - fs * 1.4
  const tick = fs * 0.45
  const dimSw = fs * 0.1

  return (
    <svg viewBox={`${vx} ${vy} ${vw} ${vh}`} className="print-detail-svg print-detail-svg--small" xmlns="http://www.w3.org/2000/svg">
      <PlanBase fd={fd} shape={shape} wallW={wallW} walls={walls} />
      <VestibuleLayer vestibule={v} W={W} H={H} wallW={wallW} scale={Math.max(W, H)} showLabel={false} showDoor
        doorWidthIn={frontDoorWidthIn(dims ?? defaultOpeningDims(), wIn)} />
      {/* Width */}
      <line x1={x0} y1={wy} x2={x1} y2={wy} stroke={ACCENT} strokeWidth={dimSw} />
      <line x1={x0} y1={wy - tick} x2={x0} y2={wy + tick} stroke={ACCENT} strokeWidth={dimSw} />
      <line x1={x1} y1={wy - tick} x2={x1} y2={wy + tick} stroke={ACCENT} strokeWidth={dimSw} />
      <Chip x={(x0 + x1) / 2} y={wy - fs * 1.2} label={widthLabel} fs={fs} />
      {/* Depth */}
      <line x1={dx} y1={H - dIn} x2={dx} y2={H - wallW / 2} stroke={ACCENT} strokeWidth={dimSw} />
      <line x1={dx - tick} y1={H - dIn} x2={dx + tick} y2={H - dIn} stroke={ACCENT} strokeWidth={dimSw} />
      <line x1={dx - tick} y1={H - wallW / 2} x2={dx + tick} y2={H - wallW / 2} stroke={ACCENT} strokeWidth={dimSw} />
      <Chip x={side === 'left' ? dx + chipW(depthLabel, fs) / 2 + fs * 0.5 : dx - chipW(depthLabel, fs) / 2 - fs * 0.5}
        y={H - dIn / 2} label={depthLabel} fs={fs} />
    </svg>
  )
}

// ── One interior feature per plan ────────────────────────────────────

/** A full plan carrying ONE feature type with its own measurements. */
export function FeaturePlan({ fd, shape, kind }: { fd: FloorData; shape: Shape; kind: 'chimney' | 'stairs' | 'partitions' }) {
  const W = shape.width, H = shape.height
  const scale = Math.max(W, H)
  const walls = buildWalls(shape)
  const wallW = planWallW(shape)
  // Feature plans print at about half width, so labels run larger than on the outline.
  const fs = scale * 0.055
  const feats = fd.interiorFeatures

  return (
    <svg viewBox={fullViewBox(fd, shape)} className="print-plan-svg print-plan-svg--feature" xmlns="http://www.w3.org/2000/svg">
      <PlanBase fd={fd} shape={shape} wallW={wallW} walls={walls} />

      {kind === 'chimney' && feats.chimneys.filter(c => typeof c.xPct === 'number').map((ch, i, all) => {
        const cx = ch.xPct * W, cy = ch.yPct * H
        // Length runs along the long side, thickness across — a quarter turn swaps them on the page.
        const vert = !(ch.rotation === 90 || ch.rotation === 270)
        const t2 = ftInToInches(ch.thickness) / 2, l2 = ftInToInches(ch.length) / 2
        const hw = vert ? t2 : l2, hl = vert ? l2 : t2
        const fate = ch.action === 'demolish' ? ' · Demolish' : ch.action === 'retain' ? ' · Retain' : ''
        const label = `${all.length > 1 ? `${i + 1}: ` : ''}L ${ftInLabel(ch.length)} × T ${ftInLabel(ch.thickness)}${fate}`
        const demo = ch.action === 'demolish'
        const lw = chipW(label, fs)
        // Label on whichever side has more room.
        const lx = cx < W / 2 ? cx + hw + fs * 0.8 + lw / 2 : cx - hw - fs * 0.8 - lw / 2
        const gap = (v: typeof ch.gapAbove) => v && ftInToInches(v) > 0 ? ftInLabel(v) : null
        const first = gap(ch.gapAbove), second = gap(ch.gapBelow)
        const gfs = fs * 0.85
        return (
          <g key={ch.id}>
            {demo
              ? <rect x={cx - hw} y={cy - hl} width={hw * 2} height={hl * 2} fill={REBUILD_C} fillOpacity={0.1}
                  stroke={REBUILD_C} strokeWidth={wallW * 0.35} strokeDasharray={`${wallW} ${wallW * 0.6}`} />
              : <rect x={cx - hw} y={cy - hl} width={hw * 2} height={hl * 2} fill={CHIMNEY_C} opacity={0.9} rx={wallW * 0.15} />}
            <Chip x={vert ? lx : cx} y={vert ? cy : cy + hl + fs * 1.4} label={label} fs={fs} color={demo ? REBUILD_C : CHIMNEY_C} />
            {/* End gaps: above/below a front-to-back chimney, left/right of a sideways one */}
            {first && (vert
              ? <Chip x={cx} y={cy - hl - fs * 1.4} label={`↑ ${first}`} fs={gfs} color={DIM_C} />
              : <Chip x={cx - hw - chipW(`← ${first}`, gfs) / 2 - fs * 0.4} y={cy} label={`← ${first}`} fs={gfs} color={DIM_C} />)}
            {second && (vert
              ? <Chip x={cx} y={cy + hl + fs * 1.4} label={`↓ ${second}`} fs={gfs} color={DIM_C} />
              : <Chip x={cx + hw + chipW(`→ ${second}`, gfs) / 2 + fs * 0.4} y={cy} label={`→ ${second}`} fs={gfs} color={DIM_C} />)}
          </g>
        )
      })}

      {kind === 'stairs' && (feats.staircases ?? []).map(sc => {
        const { halfX, halfY } = halfExtents(sc)
        return (
          <g key={sc.id}>
            <StairGapLines sc={sc} cx={sc.xPct * W} cy={sc.yPct * H} points={shape.points} fs={scale * 0.07} />
            <g transform={`translate(${sc.xPct * W} ${sc.yPct * H})`}>
              <StairShape sc={sc} wallW={wallW} />
              <DimChips sc={sc} halfX={halfX} halfY={halfY} fs={scale * 0.07} />
            </g>
          </g>
        )
      })}

      {kind === 'partitions' && (feats.partitions ?? []).map((p, i) => {
        const cx = p.xPct * W, cy = p.yPct * H
        const half = ftInToInches(p.length) / 2
        const h = p.orientation === 'h'
        const label = `${i + 1}: ${ftInLabel(p.length)}`
        return (
          <g key={p.id}>
            <line x1={h ? cx - half : cx} y1={h ? cy : cy - half} x2={h ? cx + half : cx} y2={h ? cy : cy + half}
              stroke={PART_C} strokeWidth={wallW * 0.8} strokeLinecap="butt" />
            <Chip x={h ? cx : cx + chipW(label, fs) / 2 + fs * 0.6} y={h ? cy - fs * 1.3 : cy} label={label} fs={fs} color={PART_C} />
          </g>
        )
      })}
    </svg>
  )
}

// ── Walls to rebuild ─────────────────────────────────────────────────

export function RebuildPlan({ fd, shape, rebuild }: { fd: FloorData; shape: Shape; rebuild: string[] }) {
  const walls = buildWalls(shape)
  const wallW = planWallW(shape)
  const fs = Math.max(shape.width, shape.height) * 0.045
  return (
    <svg viewBox={fullViewBox(fd, shape)} className="print-plan-svg print-plan-svg--feature print-plan-svg--rebuild" xmlns="http://www.w3.org/2000/svg">
      <PlanBase fd={fd} shape={shape} wallW={wallW} walls={walls} />
      {walls.filter(w => rebuild.includes(w.side)).map(w => {
        const mx = (w.x1 + w.x2) / 2, my = (w.y1 + w.y2) / 2
        const d = wallW / 2 + fs * 1.3
        return (
          <g key={w.side}>
            <line x1={w.x1} y1={w.y1} x2={w.x2} y2={w.y2} stroke={REBUILD_C} strokeOpacity={0.85} strokeWidth={wallW * 1.8} />
            <Chip x={mx + w.nx * d} y={my + w.ny * d} label={`Rebuild · ${wallName(w.side)}`} fs={fs} color={REBUILD_C} solid />
          </g>
        )
      })}
    </svg>
  )
}

