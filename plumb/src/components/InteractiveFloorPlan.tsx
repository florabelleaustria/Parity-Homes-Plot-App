import { useState, useMemo, useCallback, useRef } from 'react'
import type { FloorData, FtIn, Opening, WallSide, OpeningType } from '@/types/survey'
import { ftInToInches, ftInLabel, inchesToFtIn, emptyFtIn } from '@/types/survey'
import { getShapePoints, pointsToPath, getDimAnnotations } from '@/lib/geometry'
import { packLabels } from '@/lib/dimLayout'
import { FtInInput } from '@/components/FtInInput'
import { CadGrid } from '@/components/CadGrid'
import { X, Trash2, ZoomIn, ZoomOut, Maximize2 } from 'lucide-react'
import { cn } from '@/lib/utils'

// â”€â”€â”€ visual constants â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
const WALL_C  = '#333333'
const FILL_C  = '#F7F2E8'
const GREEN   = '#333333'
const DIM_C   = '#A69C90'
const ACCENT  = '#5175A9'

const FIELD_NAME: Record<string, string> = {
  width: 'Width', length: 'Length',
  width2: 'Width 2', length2: 'Length 2',
  width3: 'Width 3', length3: 'Length 3',
  rearWidth: 'Rear width', sideLength: 'Side length',
}

function wallLabel(side: WallSide): string {
  const map: Record<string, string> = {
    front: 'Front wall', rear: 'Rear wall', left: 'Left wall', right: 'Right wall',
  }
  return map[side] ?? 'Step wall'
}

type Sel =
  | { kind: 'dim';     key: string }
  | { kind: 'new';     wall: WallSide; offsetIn: number }
  | { kind: 'opening'; id: string }
  | { kind: 'dim-seg'; opId: string; field: 'width' | 'offsetFromEdge'; value: FtIn }
  // Gap between prev opening end and this opening's start — editing it moves THIS opening
  // so the gap equals the value, without shifting any later openings.
  | { kind: 'dim-gap'; opId: string; prevEndIn: number; value: FtIn }
  // Trailing gap between last opening's end and the wall corner — editing it shifts
  // that opening toward the corner so the trailing gap equals the value.
  | { kind: 'dim-tail-gap'; opId: string; wallLen: number; value: FtIn }

interface WallSeg {
  side: WallSide
  x1: number; y1: number; x2: number; y2: number
  nx: number; ny: number
  ux: number; uy: number
  len: number
  sweep: 0 | 1
}

interface Props {
  mode: 'outline' | 'openings'
  floor: FloorData
  floorLabel?: string
  onDimChange?:     (key: string, v: FtIn) => void
  onAddOpening?:    (o: Omit<Opening, 'id'>) => void
  onUpdateOpening?: (id: string, p: Partial<Omit<Opening, 'id'>>) => void
  onRemoveOpening?: (id: string) => void
}

// â”€â”€â”€ door / window symbols â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
function DoorSVG({ hx, hy, ux, uy, nx, ny, w, sweep, hingeRight, swingOut }: {
  hx: number; hy: number; ux: number; uy: number; nx: number; ny: number; w: number; sweep: 0 | 1
  hingeRight?: boolean; swingOut?: boolean
}) {
  // Effective hinge — at the right end of the opening if flipped
  const ehx = hingeRight ? hx + ux * w : hx
  const ehy = hingeRight ? hy + uy * w : hy
  // Along-wall direction from hinge toward the other end of the opening
  const eux = hingeRight ? -ux : ux
  const euy = hingeRight ? -uy : uy
  // Normal — flipped if door swings outward
  const enx = swingOut ? -nx : nx
  const eny = swingOut ? -ny : ny
  // Sweep flips with each hinge/swing toggle (XOR)
  let eSweep: 0 | 1 = sweep
  if (hingeRight) eSweep = (1 - eSweep) as 0 | 1
  if (swingOut)   eSweep = (1 - eSweep) as 0 | 1

  const tx = ehx + enx * w, ty = ehy + eny * w   // tip of door leaf
  const ex = ehx + eux * w, ey = ehy + euy * w   // end of opening (arc terminus)
  return (
    <g>
      <line x1={ehx} y1={ehy} x2={tx} y2={ty} stroke={ACCENT} strokeWidth={Math.max(w * 0.04, 1.4)} strokeLinecap="round" />
      <path d={`M ${tx} ${ty} A ${w} ${w} 0 0 ${eSweep} ${ex} ${ey}`} fill="none" stroke={ACCENT} strokeWidth={Math.max(w * 0.03, 1)} />
    </g>
  )
}

function WindowSVG({ hx, hy, ux, uy, nx, ny, w, wallW }: {
  hx: number; hy: number; ux: number; uy: number; nx: number; ny: number; w: number; wallW: number
}) {
  const ex = hx + ux * w, ey = hy + uy * w
  const half = wallW / 2
  const ax = hx + nx * half, ay = hy + ny * half
  const bx = ex + nx * half, by = ey + ny * half
  const cx = ex - nx * half, cy = ey - ny * half
  const dx = hx - nx * half, dy = hy - ny * half
  const sw = Math.max(wallW * 0.14, 0.7)
  return (
    <g>
      <line x1={hx} y1={hy} x2={ex} y2={ey} stroke="white" strokeWidth={wallW + 2} />
      {/* Frame box across the wall thickness */}
      <path d={`M ${ax} ${ay} L ${bx} ${by} L ${cx} ${cy} L ${dx} ${dy} Z`}
        fill="white" stroke={GREEN} strokeWidth={sw} />
      {/* Centre glass line */}
      <line x1={hx} y1={hy} x2={ex} y2={ey} stroke={GREEN} strokeWidth={sw} />
    </g>
  )
}

// â”€â”€â”€ main â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
export function InteractiveFloorPlan({
  mode, floor, floorLabel,
  onDimChange, onAddOpening, onUpdateOpening, onRemoveOpening,
}: Props) {
  const [sel, setSel] = useState<Sel | null>(null)
  const [newType, setNewType] = useState<OpeningType>('door')
  const [newWidth, setNewWidth] = useState<FtIn>({ ft: 2, in: 8 })

  // â”€â”€ zoom / pan state â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const [zoom, setZoom] = useState(1)
  const [pan, setPan] = useState({ x: 0, y: 0 })
  const svgRef = useRef<SVGSVGElement>(null)
  const touchRef = useRef<{ dist: number; midX: number; midY: number; panX: number; panY: number } | null>(null)
  const dragRef = useRef<{ startX: number; startY: number; panX: number; panY: number } | null>(null)
  const mouseDragRef = useRef<{ startX: number; startY: number; panX: number; panY: number; moved: boolean } | null>(null)

  const resetView = () => { setZoom(1); setPan({ x: 0, y: 0 }) }

  const shape = useMemo(() => getShapePoints(floor.layout, floor.mirrored, floor.outline), [floor.layout, floor.mirrored, floor.outline])
  const path = pointsToPath(shape.points)
  const anns = useMemo(
    () => mode === 'outline' ? getDimAnnotations(floor.layout, floor.mirrored, floor.outline, shape, { alternates: true }) : [],
    [mode, floor.layout, floor.mirrored, floor.outline, shape]
  )

  const W = shape.width, H = shape.height
  const scale = Math.max(W, H)
  // Real walls are ~6" thick exterior; clamp so it doesn't get absurdly thin
  // on huge plans or absurdly thick on tiny ones.
  const wallW = Math.max(Math.min(scale * 0.018, 9), 4)
  const fs = scale * 0.05
  const dimFs = scale * 0.026

  // ── Outline chip layout: never overlap, never clip ─────────────────────
  // Each chip sits just OUTSIDE its dimension line, on the side away from the
  // building. A chip that would hit an earlier one steps further out (with a
  // leader back to its line), and the viewBox grows to fit every chip.
  const chipLayout = useMemo(() => {
    type Box = { x1: number; y1: number; x2: number; y2: number }
    const hit = (a: Box, b: Box) => a.x1 < b.x2 && b.x1 < a.x2 && a.y1 < b.y2 && b.y1 < a.y2
    const ch = fs * 1.7, gap = fs * 0.35
    const building: Box = { x1: 0, y1: 0, x2: W, y2: H }
    // Real walls as thin boxes — a chip may sit in a notch, just not on a wall.
    const pts = shape.points
    const walls: Box[] = pts.map((p, i) => {
      const q = pts[(i + 1) % pts.length], t = wallW
      return { x1: Math.min(p.x, q.x) - t, y1: Math.min(p.y, q.y) - t, x2: Math.max(p.x, q.x) + t, y2: Math.max(p.y, q.y) + t }
    })
    const inPoly = (x: number, y: number) => {
      let c = false
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const a = pts[i], b = pts[j]
        if ((a.y > y) !== (b.y > y) && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) c = !c
      }
      return c
    }
    const placed: Box[] = []
    const chips = anns.map(a => {
      const v = (floor.outline as unknown as Record<string, FtIn>)[a.key] ?? emptyFtIn()
      const isEmpty = ftInToInches(v) <= 0
      const txt = isEmpty ? `${FIELD_NAME[a.key] ?? a.key}  +` : a.label
      const cw = txt.length * fs * 0.58 + fs * 1.1
      const midX = (a.lx1 + a.lx2) / 2, midY = (a.ly1 + a.ly2) / 2
      // A line INSIDE the floor (p-wall neck width) keeps its chip on the line
      // when it fits; every other chip sits just outside its line, away from
      // the building's centre.
      const inside = inPoly(midX, midY)
      let cx = a.svgX, cy = a.svgY, dx = 0, dy = 0
      if (!inside) {
        if (a.axis === 'h') { dy = midY < H / 2 ? -1 : 1; cx = midX; cy = midY + dy * (ch / 2 + gap) }
        else                { dx = midX < W / 2 ? -1 : 1; cy = midY; cx = midX + dx * (cw / 2 + gap) }
      }
      const boxAt = (x: number, y: number): Box => ({ x1: x - cw / 2 - gap / 2, y1: y - ch / 2 - gap / 2, x2: x + cw / 2 + gap / 2, y2: y + ch / 2 + gap / 2 })
      const clashes = (b: Box) => placed.some(p => hit(p, b)) || walls.some(w => hit(w, b))
      let moved = false
      let ax = midX
      // An inside chip that doesn't fit on its line (p-wall neck width) moves
      // out through the line's INNER end — the neck wall — into the notch
      // beside it, with a short leader from that end. Only other chips can push
      // it on from there; a tight notch may let it overlap the notch walls.
      let inNotch = false
      if (inside && clashes(boxAt(cx, cy))) {
        const innerEnd = [a.lx1, a.lx2].find(x => x > 0.5 && x < W - 0.5)
        if (innerEnd !== undefined) {
          dx = innerEnd > midX ? 1 : -1
          cx = innerEnd + dx * (wallW + gap + cw / 2)
          ax = innerEnd
          inNotch = true
        } else {
          dx = midX < W / 2 ? -1 : 1
          cx = (dx < 0 ? 0 : W) + dx * (wallW + gap + cw / 2)
        }
        moved = true
      }
      // Still clashing: step outward — sideways for vertical lines and moved
      // inside chips, up/down for horizontal lines.
      const sideways = a.axis === 'v' || inside
      const stepX = sideways ? dx * (cw * 0.55 + gap) : 0
      const stepY = sideways ? 0 : dy * (ch + gap)
      const blocked = (b: Box) => inNotch ? placed.some(p => hit(p, b)) : clashes(b)
      let box = boxAt(cx, cy)
      for (let i = 0; i < 14 && blocked(box); i++) {
        cx += stepX; cy += stepY
        box = boxAt(cx, cy); moved = true
      }
      placed.push(box)
      return { key: a.key, label: a.label, txt, cx, cy, cw, ch, isEmpty, ax, ay: midY, moved }
    })
    // Room label: middle of the full-width front block, stepped toward the
    // front if a chip landed there.
    const steps = pts.map(p => p.y).filter(y => y > 0.5 && y < H - 0.5)
    const blockTop = steps.length ? Math.max(...steps) : 0
    const rw = (floorLabel?.length ?? 0) * fs * 0.85 * 0.78 + fs, rh = fs * 1.2
    let roomY = (blockTop + H) / 2
    const roomBox = () => ({ x1: W / 2 - rw / 2, y1: roomY - rh / 2, x2: W / 2 + rw / 2, y2: roomY + rh / 2 })
    for (let i = 0; i < 8 && placed.some(p => hit(p, roomBox())) && roomY + rh < H - wallW; i++) roomY += rh
    const all = [...placed, building]
    return {
      roomY,
      chips,
      minX: Math.min(...all.map(b => b.x1)), maxX: Math.max(...all.map(b => b.x2)),
      minY: Math.min(...all.map(b => b.y1)), maxY: Math.max(...all.map(b => b.y2)),
    }
  }, [anns, floor.outline, fs, W, H, shape.points, wallW, floorLabel])

  // Zoomed viewBox — outline mode grows the base box to fit every chip + the
  // cardinal labels that sit beyond them.
  let [vbX, vbY, vbW, vbH] = shape.viewBox.split(' ').map(Number)
  const rearLabelY  = mode === 'outline' ? Math.min(-shape.pad * 0.88, chipLayout.minY - fs * 0.9) : -shape.pad * 0.88
  const frontLabelY = mode === 'outline' ? Math.max(H + shape.pad * 0.88, chipLayout.maxY + fs * 1.4) : H + shape.pad * 0.88
  if (mode === 'outline') {
    const m = fs * 0.8
    const x1 = Math.min(vbX, chipLayout.minX - m), x2 = Math.max(vbX + vbW, chipLayout.maxX + m)
    const y1 = Math.min(vbY, rearLabelY - fs * 1.2), y2 = Math.max(vbY + vbH, frontLabelY + fs * 0.8)
    vbX = x1; vbY = y1; vbW = x2 - x1; vbH = y2 - y1
  }
  const zvbW = vbW / zoom
  const zvbH = vbH / zoom
  const zvbX = vbX + pan.x + (vbW - zvbW) / 2
  const zvbY = vbY + pan.y + (vbH - zvbH) / 2
  const zViewBox = `${zvbX} ${zvbY} ${zvbW} ${zvbH}`

  // â”€â”€ Build ALL polygon edges as wall segments â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const wallList = useMemo<WallSeg[]>(() => {
    const pts = shape.points
    const cx = pts.reduce((s, p) => s + p.x, 0) / pts.length
    const cy = pts.reduce((s, p) => s + p.y, 0) / pts.length

    let stepIdx = 0
    return pts.map((a, i) => {
      const b = pts[(i + 1) % pts.length]
      const edgeLen = Math.hypot(b.x - a.x, b.y - a.y)
      if (edgeLen < 1) return null

      // Classify
      const isH = Math.abs(a.y - b.y) < 0.5
      const isV = Math.abs(a.x - b.x) < 0.5
      let side: WallSide
      if (isH && Math.abs(a.y) < 0.5)       side = 'rear'
      else if (isH && Math.abs(a.y - H) < 0.5) side = 'front'
      else if (isV && Math.abs(a.x) < 0.5)   side = 'left'
      else if (isV && Math.abs(a.x - W) < 0.5) side = 'right'
      else                                    side = `step-${stepIdx++}`

      // Normalize direction: front/rear leftâ†’right; left/right topâ†’bottom; steps: as-is
      let pa = a, pb = b
      const horizontal = side === 'front' || side === 'rear'
      const vertical   = side === 'left'  || side === 'right'
      if (horizontal ? pa.x > pb.x : vertical ? pa.y > pb.y : false) {
        const t = pa; pa = pb; pb = t
      }

      const len = Math.hypot(pb.x - pa.x, pb.y - pa.y)
      const ux = (pb.x - pa.x) / len
      const uy = (pb.y - pa.y) / len

      // Interior normal: direction toward centroid
      const n1x = -uy, n1y = ux
      const emx = (pa.x + pb.x) / 2, emy = (pa.y + pb.y) / 2
      const dot = (cx - emx) * n1x + (cy - emy) * n1y
      const nx = dot > 0 ? n1x : uy
      const ny = dot > 0 ? n1y : -ux

      // sweep for door arc: CW (1) when normal points left or up (front/right walls)
      const sweep: 0 | 1 = (nx < 0 || ny < 0) ? 1 : 0

      return { side, x1: pa.x, y1: pa.y, x2: pb.x, y2: pb.y, nx, ny, ux, uy, len, sweep }
    }).filter(Boolean) as WallSeg[]
  }, [shape.points, W, H])

  const openingsOn = (side: WallSide) => floor.openings.filter(o => o.wall === side)

  // Invisible tap zones over each opening symbol so the user can tap the door/window
  // to edit it (replaces the old floating opening pills).
  const openingHits = useMemo(() => {
    return floor.openings.map(op => {
      const wall = wallList.find(w => w.side === op.wall)
      if (!wall) return null
      const offIn = ftInToInches(op.offsetFromEdge)
      const wIn = Math.max(ftInToInches(op.width), 6)
      // Centre the hit zone on the opening, extending slightly into the room.
      const mid = Math.min(offIn + wIn / 2, wall.len)
      const cx = wall.x1 + wall.ux * mid + wall.nx * wallW * 0.4
      const cy = wall.y1 + wall.uy * mid + wall.ny * wallW * 0.4
      // Hit-box dimensions in plan units — make it large enough to easily tap.
      const hitW = Math.max(wIn, scale * 0.06)
      const hitH = Math.max(wallW * 5, scale * 0.05)
      const angleDeg = (Math.atan2(wall.uy, wall.ux) * 180) / Math.PI
      return { id: op.id, cx, cy, hitW, hitH, angleDeg }
    }).filter(Boolean) as { id: string; cx: number; cy: number; hitW: number; hitH: number; angleDeg: number }[]
  }, [floor.openings, wallList, wallW])

  // Centroid of the polygon (for room label) — fall back to bounding box centre if outside.
  // Room label position — worked out with the chip layout (front block, clear of chips).
  const centroid = { x: W / 2, y: chipLayout.roomY }

  // â”€â”€ SVG coordinate from mouse/touch event â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const svgPoint = useCallback((clientX: number, clientY: number): { x: number; y: number } | null => {
    const svg = svgRef.current
    if (!svg) return null
    const pt = svg.createSVGPoint()
    pt.x = clientX; pt.y = clientY
    const ctm = svg.getScreenCTM()
    if (!ctm) return null
    const sp = pt.matrixTransform(ctm.inverse())
    return { x: sp.x, y: sp.y }
  }, [])

  // â”€â”€ Zoom helpers â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const clampZoom = (z: number) => Math.min(Math.max(z, 0.6), 5)

  const handleWheel = useCallback((e: React.WheelEvent) => {
    e.preventDefault()
    setZoom(z => clampZoom(z * (e.deltaY < 0 ? 1.12 : 1 / 1.12)))
  }, [])

  // Pinch-to-zoom touch handlers
  const handleTouchStart = useCallback((e: React.TouchEvent) => {
    if (e.touches.length === 2) {
      const t1 = e.touches[0], t2 = e.touches[1]
      const dist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY)
      touchRef.current = { dist, midX: (t1.clientX + t2.clientX) / 2, midY: (t1.clientY + t2.clientY) / 2, panX: pan.x, panY: pan.y }
    } else if (e.touches.length === 1) {
      dragRef.current = { startX: e.touches[0].clientX, startY: e.touches[0].clientY, panX: pan.x, panY: pan.y }
    }
  }, [pan])

  const handleTouchMove = useCallback((e: React.TouchEvent) => {
    if (e.touches.length === 2 && touchRef.current) {
      e.preventDefault()
      const t1 = e.touches[0], t2 = e.touches[1]
      const dist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY)
      const ratio = dist / touchRef.current.dist
      setZoom(z => clampZoom(z * ratio))
      touchRef.current.dist = dist
    } else if (e.touches.length === 1 && dragRef.current) {
      const dx = (e.touches[0].clientX - dragRef.current.startX) * (vbW / zoom) / (svgRef.current?.clientWidth ?? vbW)
      const dy = (e.touches[0].clientY - dragRef.current.startY) * (vbH / zoom) / (svgRef.current?.clientHeight ?? vbH)
      setPan({ x: dragRef.current.panX - dx, y: dragRef.current.panY - dy })
    }
  }, [vbW, vbH, zoom])

  const handleTouchEnd = useCallback(() => {
    touchRef.current = null
    dragRef.current = null
  }, [])

  // â”€â”€ Mouse pan â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const handleMouseDown = useCallback((e: React.MouseEvent<SVGSVGElement>) => {
    if (e.button !== 0) return
    mouseDragRef.current = { startX: e.clientX, startY: e.clientY, panX: pan.x, panY: pan.y, moved: false }
  }, [pan])

  const handleMouseMove = useCallback((e: React.MouseEvent<SVGSVGElement>) => {
    const d = mouseDragRef.current
    if (!d) return
    const dx = e.clientX - d.startX
    const dy = e.clientY - d.startY
    if (!d.moved && Math.hypot(dx, dy) < 5) return
    d.moved = true
    const svgEl = svgRef.current
    const cw = svgEl?.clientWidth ?? vbW
    const ch = svgEl?.clientHeight ?? vbH
    setPan({ x: d.panX - dx * (vbW / zoom) / cw, y: d.panY - dy * (vbH / zoom) / ch })
  }, [vbW, vbH, zoom])

  const handleMouseUp = useCallback(() => { mouseDragRef.current = null }, [])

  // ── Wall click ──────────────────────────────────────────────────────
  const handleWallClick = useCallback((e: React.MouseEvent<SVGRectElement>, wall: WallSeg) => {
    if (mouseDragRef.current?.moved) return
    const sp = svgPoint(e.clientX, e.clientY)
    if (!sp) return
    const rawOffset = (sp.x - wall.x1) * wall.ux + (sp.y - wall.y1) * wall.uy
    const offsetIn = Math.max(0, Math.min(rawOffset, wall.len - 12))
    setNewType('door'); setNewWidth({ ft: 2, in: 8 })
    setSel({ kind: 'new', wall: wall.side, offsetIn })
  }, [svgPoint])

  /** Find the nearest empty gap on a wall that can fit `width` inches, given a desired offset. */
  const findFitOffset = (wallSide: WallSide, desiredOffset: number, width: number): number | null => {
    const wall = wallList.find(w => w.side === wallSide)
    if (!wall) return null
    const ops = openingsOn(wallSide)
      .map(o => ({ start: ftInToInches(o.offsetFromEdge), w: ftInToInches(o.width) }))
      .sort((a, b) => a.start - b.start)
    // Build list of free gaps: [[start, end], …]
    const gaps: [number, number][] = []
    let cursor = 0
    for (const op of ops) {
      if (op.start > cursor) gaps.push([cursor, op.start])
      cursor = Math.max(cursor, op.start + op.w)
    }
    if (cursor < wall.len) gaps.push([cursor, wall.len])
    // Filter gaps that fit
    const fittable = gaps.filter(([s, e]) => e - s >= width)
    if (!fittable.length) return null
    // Pick gap closest to desiredOffset
    let best = fittable[0], bestDist = Infinity
    for (const g of fittable) {
      const clampedDesired = Math.max(g[0], Math.min(desiredOffset, g[1] - width))
      const dist = Math.abs(clampedDesired - desiredOffset)
      if (dist < bestDist) { bestDist = dist; best = g }
    }
    return Math.max(best[0], Math.min(desiredOffset, best[1] - width))
  }

  const confirmAdd = () => {
    if (sel?.kind !== 'new') return
    const widthIn = Math.max(ftInToInches(newWidth), 12)
    const snapped = findFitOffset(sel.wall, sel.offsetIn, widthIn)
    if (snapped == null) {
      alert("This opening won't fit — not enough room on the wall.")
      return
    }
    onAddOpening?.({
      wall: sel.wall, type: newType,
      offsetFromEdge: inchesToFtIn(Math.round(snapped)),
      width: newWidth, sillHeight: emptyFtIn(), headerHeight: emptyFtIn(),
    })
    setSel(null)
  }

  const editingOpening = sel?.kind === 'opening' ? floor.openings.find(o => o.id === sel.id) : undefined

  // â”€â”€ Render a wall with gaps, symbols, and clickable dim chain â”€â”€â”€â”€â”€
  const renderWall = (wall: WallSeg) => {
    const { x1, y1, ux, uy, nx, ny, len } = wall
    const ops = openingsOn(wall.side)
      .filter(o => ftInToInches(o.offsetFromEdge) >= 0)
      .sort((a, b) => ftInToInches(a.offsetFromEdge) - ftInToInches(b.offsetFromEdge))

    const segParts: React.ReactNode[] = []
    segParts.push(<line key="erase" x1={x1} y1={y1} x2={x1 + ux * len} y2={y1 + uy * len} stroke="white" strokeWidth={wallW + 1.5} />)

    const boundaries: number[] = [0]
    let pos = 0
    ops.forEach((op, i) => {
      const start = Math.min(ftInToInches(op.offsetFromEdge), len)
      const w = Math.min(Math.max(ftInToInches(op.width), 6), len - start)
      if (start > pos) {
        segParts.push(<line key={`pre-${i}`} x1={x1 + ux * pos} y1={y1 + uy * pos} x2={x1 + ux * start} y2={y1 + uy * start} stroke={WALL_C} strokeWidth={wallW} strokeLinecap="butt" />)
      }
      const hx = x1 + ux * start, hy = y1 + uy * start
      if (op.type === 'door') segParts.push(<DoorSVG key={`d-${i}`} hx={hx} hy={hy} ux={ux} uy={uy} nx={nx} ny={ny} w={w} sweep={wall.sweep} hingeRight={op.hingeRight} swingOut={op.swingOut} />)
      else segParts.push(<WindowSVG key={`w-${i}`} hx={hx} hy={hy} ux={ux} uy={uy} nx={nx} ny={ny} w={w} wallW={wallW} />)
      boundaries.push(start, start + w)
      pos = start + w
    })
    if (pos < len - 0.01) {
      segParts.push(<line key="tail" x1={x1 + ux * pos} y1={y1 + uy * pos} x2={x1 + ux * len} y2={y1 + uy * len} stroke={WALL_C} strokeWidth={wallW} strokeLinecap="butt" />)
    }
    boundaries.push(len)

    // ── Architectural dimension chain (floorplancreator-style) ───────
    // Witness/extension lines tie each measured point to a continuous
    // dimension line; labels are packed into collision-free stacked rows;
    // an outer row carries the overall wall length.
    const dim: React.ReactNode[] = []
    if (ops.length) {
      const ex = -nx, ey = -ny                       // outward perpendicular
      const sw       = scale * 0.0045                // thin line weight
      const d        = Math.max(wallW * 4, scale * 0.055)  // inner dim line offset
      const gap0     = wallW * 0.9                   // witness gap off the wall
      const tickHalf = dimFs * 0.42                  // architectural slash half-length
      const rowStep  = dimFs * 1.5                   // vertical gap between label rows
      const row0Off  = d + dimFs * 0.95              // row-0 label distance
      const rowOff   = (r: number) => row0Off + r * rowStep
      const labelGap = dimFs * 0.5                   // min horizontal gap between labels

      const uniq = Array.from(new Set(boundaries.map(b => Math.round(b)))).sort((a, b) => a - b)

      const opStarts = new Map<number, Opening>()
      const opEnds   = new Map<number, Opening>()
      ops.forEach(op => {
        const startIn = Math.round(ftInToInches(op.offsetFromEdge))
        const endIn   = Math.round(ftInToInches(op.offsetFromEdge) + ftInToInches(op.width))
        opStarts.set(startIn, op)
        opEnds.set(endIn, op)
      })

      type Seg = {
        a: number; b: number; lbl: string; tw: number;
        isOpening: boolean; matchedOp?: Opening; nextOp?: Opening;
        prevOpEnd?: { op: Opening; endIn: number };
        trailingFor?: Opening;
        row: number
      }
      const segments: Seg[] = []
      for (let i = 0; i < uniq.length - 1; i++) {
        const a = uniq[i], b = uniq[i + 1]
        if (b - a < 1) continue
        const matchedOp = opStarts.get(a)
        const nextOp = opStarts.get(b)
        const prevOp = opEnds.get(a)
        const isOpening = !!matchedOp
        const isTrailing = !isOpening && !!prevOp && !nextOp && Math.abs(b - Math.round(len)) < 2
        const lbl = ftInLabel(inchesToFtIn(b - a))
        const tw = lbl.length * dimFs * 0.56 + dimFs * 0.7
        segments.push({
          a, b, lbl, tw, isOpening, matchedOp, nextOp,
          prevOpEnd: prevOp && !isOpening && !isTrailing ? { op: prevOp, endIn: a } : undefined,
          trailingFor: isTrailing ? prevOp : undefined,
          row: 0,
        })
      }

      // Smart label packing — stack into collision-free rows, leaders when offset.
      const placements = packLabels(segments.map(s => ({ a: s.a, b: s.b, tw: s.tw })), labelGap)
      placements.forEach((p, i) => { segments[i].row = p.row })
      const maxRow = segments.reduce((m, s) => Math.max(m, s.row), 0)
      const dOverall = rowOff(maxRow) + dimFs * 1.7    // outer (overall) dim line

      // Helper: point on a parallel offset line at wall position `t`
      const at = (t: number, off: number) => ({
        x: x1 + ux * t + ex * off,
        y: y1 + uy * t + ey * off,
      })

      // Witness (extension) lines at every boundary — interior reach the inner
      // line, the two ends reach the overall line.
      uniq.forEach((bv, i) => {
        const isEnd = i === 0 || i === uniq.length - 1
        const from = at(bv, gap0)
        const to   = at(bv, (isEnd ? dOverall : d) + tickHalf)
        dim.push(
          <line key={`wit-${bv}`} x1={from.x} y1={from.y} x2={to.x} y2={to.y}
            stroke={DIM_C} strokeWidth={sw} />
        )
      })

      // Continuous inner dimension line + architectural tick slashes
      const innerA = at(uniq[0], d), innerB = at(uniq[uniq.length - 1], d)
      dim.push(<line key="inner-line" x1={innerA.x} y1={innerA.y} x2={innerB.x} y2={innerB.y} stroke={DIM_C} strokeWidth={sw} />)
      // 45° slash direction (bisector of wall dir and outward normal)
      const slx = (ux + ex), sly = (uy + ey)
      const slLen = Math.hypot(slx, sly) || 1
      const sdx = (slx / slLen) * tickHalf, sdy = (sly / slLen) * tickHalf
      uniq.forEach(bv => {
        const p = at(bv, d)
        dim.push(
          <line key={`tick-${bv}`} x1={p.x - sdx} y1={p.y - sdy} x2={p.x + sdx} y2={p.y + sdy}
            stroke={DIM_C} strokeWidth={sw} />
        )
      })

      // Outer overall-length row (only meaningful with ≥2 segments)
      if (segments.length >= 2) {
        const oA = at(uniq[0], dOverall), oB = at(uniq[uniq.length - 1], dOverall)
        dim.push(<line key="overall-line" x1={oA.x} y1={oA.y} x2={oB.x} y2={oB.y} stroke={DIM_C} strokeWidth={sw} />)
        ;[uniq[0], uniq[uniq.length - 1]].forEach(bv => {
          const p = at(bv, dOverall)
          dim.push(<line key={`otick-${bv}`} x1={p.x - sdx} y1={p.y - sdy} x2={p.x + sdx} y2={p.y + sdy} stroke={DIM_C} strokeWidth={sw} />)
        })
        const oMid = at(len / 2, dOverall + dimFs * 0.95)
        const oLbl = ftInLabel(inchesToFtIn(Math.round(len)))
        const oTw = oLbl.length * dimFs * 0.56 + dimFs * 0.9
        dim.push(
          <g key="overall-lbl">
            <rect x={oMid.x - oTw / 2} y={oMid.y - dimFs * 0.72} width={oTw} height={dimFs * 1.44} rx={dimFs * 0.3}
              fill="white" stroke="none" />
            <text x={oMid.x} y={oMid.y} textAnchor="middle" dominantBaseline="central"
              fontSize={dimFs} fontWeight="700" fontFamily="system-ui,sans-serif" fill="#5D5852">
              {oLbl}
            </text>
          </g>
        )
      }

      // Segment labels (clickable) in their packed rows, with leaders when offset
      for (const s of segments) {
        const mid = (s.a + s.b) / 2
        const off = rowOff(s.row)
        const c = at(mid, off)
        const th = dimFs * 1.34

        // Leader line: connect an offset (row > 0) label back to its tick on the
        // dimension line — Revit/AutoCAD annotation behaviour.
        if (s.row > 0) {
          const tickPt = at(mid, d)
          const labelEdge = at(mid, off - th / 2)
          dim.push(
            <line key={`lead-${s.a}-${s.b}`} x1={tickPt.x} y1={tickPt.y} x2={labelEdge.x} y2={labelEdge.y}
              stroke={DIM_C} strokeWidth={sw} strokeDasharray={`${dimFs * 0.18} ${dimFs * 0.12}`} />
          )
          // small dot at the dimension line where the leader lands
          dim.push(<circle key={`leaddot-${s.a}-${s.b}`} cx={tickPt.x} cy={tickPt.y} r={sw * 1.6} fill={DIM_C} />)
        }

        const clickable = s.isOpening || !!s.nextOp || !!s.trailingFor
        const handleDimClick = clickable ? () => {
          if (s.isOpening && s.matchedOp) {
            setSel({ kind: 'dim-seg', opId: s.matchedOp.id, field: 'width', value: s.matchedOp.width })
          } else if (s.nextOp && s.prevOpEnd) {
            setSel({ kind: 'dim-gap', opId: s.nextOp.id, prevEndIn: s.prevOpEnd.endIn, value: inchesToFtIn(s.b - s.a) })
          } else if (s.nextOp) {
            setSel({ kind: 'dim-seg', opId: s.nextOp.id, field: 'offsetFromEdge', value: s.nextOp.offsetFromEdge })
          } else if (s.trailingFor) {
            setSel({ kind: 'dim-tail-gap', opId: s.trailingFor.id, wallLen: Math.round(len), value: inchesToFtIn(s.b - s.a) })
          }
        } : undefined

        dim.push(
          <g key={`dim-${s.a}-${s.b}`} style={clickable ? { cursor: 'pointer' } : undefined} onClick={handleDimClick}>
            <rect x={c.x - s.tw / 2} y={c.y - th / 2} width={s.tw} height={th} rx={th / 2}
              fill={s.isOpening ? ACCENT : 'white'} stroke={s.isOpening ? ACCENT : DIM_C} strokeWidth={sw} />
            <text x={c.x} y={c.y} textAnchor="middle" dominantBaseline="central"
              fontSize={dimFs} fontWeight={s.isOpening ? 700 : 600} fontFamily="system-ui,sans-serif"
              fill={s.isOpening ? 'white' : ACCENT}>
              {s.lbl}
            </text>
          </g>
        )
      }
    }
    return <g key={`wall-${wall.side}`}>{segParts}{dim}</g>
  }

  // Outline dim chip
  const renderDimChip = (key: string, label: string, cx: number, cy: number, isEmpty: boolean) => {
    const txt = isEmpty ? `${FIELD_NAME[key] ?? key}  +` : label
    const cw = txt.length * fs * 0.58 + fs * 1.1
    const ch = fs * 1.7
    return (
      <g key={key} style={{ cursor: 'pointer' }} onClick={() => setSel({ kind: 'dim', key })}>
        <rect x={cx - cw / 2} y={cy - ch / 2} width={cw} height={ch} rx={ch / 2}
          fill={isEmpty ? GREEN : 'white'} stroke={isEmpty ? GREEN : DIM_C} strokeWidth={fs * 0.06} />
        <text x={cx} y={cy} textAnchor="middle" dominantBaseline="central"
          fontSize={fs} fontWeight="600" fontFamily="system-ui,sans-serif" fill={isEmpty ? 'white' : ACCENT}>{txt}</text>
      </g>
    )
  }

  // â”€â”€ Wall click zone rect â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const renderZone = (w: WallSeg) => {
    const t = wallW * 4
    const isH = Math.abs(w.y2 - w.y1) < 0.5   // horizontal edge
    const isV = Math.abs(w.x2 - w.x1) < 0.5   // vertical edge
    if (isH) {
      return (
        <rect key={`z-${w.side}`}
          x={Math.min(w.x1, w.x2)} y={w.y1 - t / 2} width={w.len} height={t}
          fill="transparent" style={{ cursor: 'crosshair' }} onClick={ev => handleWallClick(ev, w)} />
      )
    }
    if (isV) {
      return (
        <rect key={`z-${w.side}`}
          x={w.x1 - t / 2} y={Math.min(w.y1, w.y2)} width={t} height={w.len}
          fill="transparent" style={{ cursor: 'crosshair' }} onClick={ev => handleWallClick(ev, w)} />
      )
    }
    // True diagonal: rotated hit rect
    const mx = (w.x1 + w.x2) / 2, my = (w.y1 + w.y2) / 2
    const hw = w.len / 2 + t
    return (
      <g key={`z-${w.side}`} transform={`rotate(${Math.atan2(w.uy, w.ux) * 180 / Math.PI} ${mx} ${my})`}>
        <rect x={mx - hw} y={my - t / 2} width={hw * 2} height={t}
          fill="transparent" style={{ cursor: 'crosshair' }} onClick={ev => handleWallClick(ev, w)} />
      </g>
    )
  }

  return (
    <div className="relative">
      <div
        className="relative w-full rounded-2xl border border-neutral-200 bg-white overflow-hidden shadow-card ring-1 ring-black/[0.02]"
        style={{ height: 'min(70vh, 580px)' }}
      >
        <svg
          ref={svgRef}
          viewBox={zViewBox}
          preserveAspectRatio="xMidYMid meet"
          className="w-full h-full"
          xmlns="http://www.w3.org/2000/svg"
          shapeRendering="geometricPrecision"
          onWheel={handleWheel}
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
          style={{ touchAction: 'none', cursor: mouseDragRef.current?.moved ? 'grabbing' : 'default' }}
        >
          {/* CAD reference grid (behind the building) */}
          <CadGrid scale={scale} />
          <path d={path} fill={FILL_C} stroke="none" />
          <path d={path} fill="none" stroke={WALL_C} strokeWidth={wallW} strokeLinejoin="miter" />

          {/* Interior features drawn UNDER the walls/openings so opening symbols stay visible */}
          {mode === 'openings' && floor.interiorFeatures.chimneys.map(ch => {
            const cx = ch.xPct * W, cy = ch.yPct * H
            const hw = ftInToInches(ch.thickness) / 2, hl = ftInToInches(ch.length) / 2
            return <rect key={`ch-${ch.id}`} x={cx-hw} y={cy-hl} width={hw*2} height={hl*2} fill="#9A6440" opacity={0.55} />
          })}
          {mode === 'openings' && floor.interiorFeatures.vestibule && (() => {
            const v = floor.interiorFeatures.vestibule!
            const wIn = ftInToInches(v.width), dIn = ftInToInches(v.depth)
            const side = v.side ?? 'left'
            const inset = wallW / 2
            const vestW = wallW * 0.85
            const vTop  = H - dIn
            const sideX = side === 'left' ? wIn : W - wIn
            return (
              <g key="vestibule">
                <rect x={side==='left'?inset:sideX} y={vTop}
                  width={side==='left'?sideX-inset:(W-inset)-sideX} height={H-vTop-inset}
                  fill="#FDF3E0" opacity={0.6} />
                <line x1={side==='left'?inset:sideX} y1={vTop}
                  x2={side==='left'?sideX:W-inset} y2={vTop} stroke="#A86F12" strokeWidth={vestW} strokeLinecap="butt" opacity={0.85} />
                <line x1={sideX} y1={vTop} x2={sideX} y2={H-inset} stroke="#A86F12" strokeWidth={vestW} strokeLinecap="butt" opacity={0.85} />
              </g>
            )
          })()}
          {mode === 'openings' && (floor.interiorFeatures.staircases ?? []).map(sc => {
            const cx = sc.xPct * W, cy = sc.yPct * H
            const hw = ftInToInches(sc.width) / 2, hl = ftInToInches(sc.length) / 2
            return (
              <g key={sc.id} transform={`translate(${cx} ${cy}) rotate(${sc.rotation})`}>
                <rect x={-hw} y={-hl} width={hw*2} height={hl*2} fill="#4D5641" opacity={0.18} stroke="#4D5641" strokeWidth={wallW*0.45} />
              </g>
            )
          })}

          {mode === 'openings' && wallList.filter(w => openingsOn(w.side).length > 0).map(w => renderWall(w))}

          {/* outline dim lines */}
          {anns.map(a => (
            <g key={`l-${a.key}`}>
              <line x1={a.lx1} y1={a.ly1} x2={a.lx2} y2={a.ly2} stroke={DIM_C} strokeWidth={scale * 0.006} strokeDasharray={`${scale * 0.02} ${scale * 0.014}`} />
              {a.axis === 'h' ? (
                <>
                  <line x1={a.lx1} y1={a.ly1 - scale * 0.02} x2={a.lx1} y2={a.ly1 + scale * 0.02} stroke={DIM_C} strokeWidth={scale * 0.006} />
                  <line x1={a.lx2} y1={a.ly2 - scale * 0.02} x2={a.lx2} y2={a.ly2 + scale * 0.02} stroke={DIM_C} strokeWidth={scale * 0.006} />
                </>
              ) : (
                <>
                  <line x1={a.lx1 - scale * 0.02} y1={a.ly1} x2={a.lx1 + scale * 0.02} y2={a.ly1} stroke={DIM_C} strokeWidth={scale * 0.006} />
                  <line x1={a.lx2 - scale * 0.02} y1={a.ly2} x2={a.lx2 + scale * 0.02} y2={a.ly2} stroke={DIM_C} strokeWidth={scale * 0.006} />
                </>
              )}
            </g>
          ))}

          {/* wall click zones */}
          {mode === 'openings' && wallList.map(w => renderZone(w))}

          {/* outline dim chips */}
          {mode === 'outline' && chipLayout.chips.map(c => (
            <g key={`chip-${c.key}`}>
              {c.moved && <line x1={c.ax} y1={c.ay} x2={c.cx} y2={c.cy} stroke={DIM_C} strokeWidth={scale * 0.004} strokeDasharray={`${scale * 0.01} ${scale * 0.008}`} />}
              {renderDimChip(c.key, c.label, c.cx, c.cy, c.isEmpty)}
            </g>
          ))}

          {/* Invisible tap zones over each opening — tap to edit/remove */}
          {mode === 'openings' && openingHits.map(c => (
            <g key={`hit-${c.id}`} transform={`rotate(${c.angleDeg} ${c.cx} ${c.cy})`}>
              <rect x={c.cx - c.hitW / 2} y={c.cy - c.hitH / 2}
                width={c.hitW} height={c.hitH}
                fill="transparent" style={{ cursor: 'pointer' }}
                onClick={() => setSel({ kind: 'opening', id: c.id })} />
            </g>
          ))}

          {/* Room label — centred inside polygon */}
          {floorLabel && (
            <text x={centroid.x} y={centroid.y} textAnchor="middle" dominantBaseline="central"
              fontSize={fs * 0.85} fontWeight="600"
              fill="#A69C90" fontFamily="system-ui,sans-serif"
              letterSpacing="0.18em" style={{ textTransform: 'uppercase', pointerEvents: 'none' }}>
              {floorLabel}
            </text>
          )}

          {/* Cardinal labels — pushed well outside the dim chain (uses the larger PAD) */}
          <text x={W / 2} y={rearLabelY} textAnchor="middle" fontSize={fs * 0.7}
            fill="#A69C90" fontFamily="system-ui,sans-serif" letterSpacing="0.16em"
            style={{ pointerEvents: 'none' }}>REAR WALL</text>
          <text x={W / 2} y={frontLabelY} textAnchor="middle" fontSize={fs * 0.7}
            fill="#A69C90" fontFamily="system-ui,sans-serif" letterSpacing="0.16em"
            style={{ pointerEvents: 'none' }}>FRONT · STREET</text>
        </svg>

        {/* Zoom controls */}
        <div className="absolute bottom-3 right-3 flex flex-col bg-white/95 backdrop-blur border border-neutral-200 rounded-xl shadow-float overflow-hidden">
          <button onClick={() => setZoom(z => clampZoom(z * 1.3))} className="w-9 h-9 flex items-center justify-center text-neutral-600 hover:bg-neutral-50 active:bg-neutral-100 transition-colors">
            <ZoomIn size={16} />
          </button>
          <div className="h-px bg-neutral-200" />
          <button onClick={() => setZoom(z => clampZoom(z / 1.3))} className="w-9 h-9 flex items-center justify-center text-neutral-600 hover:bg-neutral-50 active:bg-neutral-100 transition-colors">
            <ZoomOut size={16} />
          </button>
          {(zoom !== 1 || pan.x !== 0 || pan.y !== 0) && (
            <>
              <div className="h-px bg-neutral-200" />
              <button onClick={resetView} title="Fit to view" className="w-9 h-9 flex items-center justify-center text-neutral-500 hover:bg-neutral-50 active:bg-neutral-100 transition-colors">
                <Maximize2 size={14} />
              </button>
            </>
          )}
        </div>

        {/* Zoom level pill */}
        {zoom !== 1 && (
          <div className="absolute top-3 right-3 bg-white/95 backdrop-blur border border-neutral-200 rounded-lg px-2 py-1 text-[11px] font-semibold text-neutral-500 shadow-card pointer-events-none">
            {Math.round(zoom * 100)}%
          </div>
        )}

        {floorLabel && (
          <span className="absolute top-3 left-3 text-[11px] font-bold text-neutral-500 bg-white/90 backdrop-blur border border-neutral-200 rounded-lg px-2 py-1 shadow-card">{floorLabel}</span>
        )}

        {mode === 'openings' && floor.openings.length === 0 && (
          <div className="absolute inset-x-0 bottom-3 flex justify-center pointer-events-none">
            <span className="bg-slate-900/80 backdrop-blur text-white text-xs font-medium px-3.5 py-1.5 rounded-full shadow-float">Tap any wall to add a door or window</span>
          </div>
        )}
      </div>

      {/* â”€â”€ Bottom sheet â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */}
      {sel && (
        <>
          <div className="fixed inset-0 z-30 bg-black/20" onClick={() => setSel(null)} />
          <div className="absolute left-0 right-0 bottom-0 z-40">
            <div className="bg-white rounded-t-2xl shadow-2xl border-t border-neutral-200 p-4">

              {sel.kind === 'dim' && (
                <>
                  <SheetHead title={FIELD_NAME[sel.key] ?? sel.key} onClose={() => setSel(null)} />
                  <FtInInput label="Interior wall-to-wall"
                    value={(floor.outline as unknown as Record<string, FtIn>)[sel.key] ?? emptyFtIn()}
                    onChange={v => onDimChange?.(sel.key, v)} />
                  <button onClick={() => setSel(null)} className="mt-4 w-full bg-plot-500 hover:bg-plot-600 text-white py-2.5 rounded-xl text-sm font-semibold transition-colors">Done</button>
                </>
              )}

              {sel.kind === 'new' && (
                <>
                  <SheetHead title="Add Opening" onClose={() => setSel(null)} />
                  <TypeToggle value={newType} onChange={setNewType} />
                  <div className="mt-3"><FtInInput compact label="Opening Width" value={newWidth} onChange={setNewWidth} /></div>
                  <p className="text-xs text-neutral-400 mt-2">{wallLabel(sel.wall)} Â· {ftInLabel(inchesToFtIn(Math.round(sel.offsetIn)))} from edge</p>
                  <button onClick={confirmAdd} className="mt-3 w-full bg-plot-500 hover:bg-plot-600 text-white py-2.5 rounded-xl text-sm font-semibold transition-colors">Add {newType}</button>
                </>
              )}

              {sel.kind === 'opening' && editingOpening && (
                <>
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-sm font-semibold text-neutral-900">{editingOpening.type === 'door' ? 'Door' : 'Window'} Â· {wallLabel(editingOpening.wall)}</span>
                    <div className="flex gap-1">
                      <button onClick={() => { onRemoveOpening?.(sel.id); setSel(null) }} className="text-red-400 hover:text-red-600 p-1 transition-colors"><Trash2 size={16} /></button>
                      <button onClick={() => setSel(null)} className="text-neutral-400 hover:text-neutral-700 p-1 transition-colors"><X size={16} /></button>
                    </div>
                  </div>
                  <TypeToggle value={editingOpening.type} onChange={t => onUpdateOpening?.(sel.id, { type: t })} />
                  <div className="mt-3">
                    <FtInInput compact label="Opening Width" value={editingOpening.width} onChange={v => onUpdateOpening?.(sel.id, { width: v })} />
                  </div>
                  {editingOpening.type === 'door' && (
                    <div className="mt-3">
                      <p className="text-xs text-neutral-500 font-medium mb-1.5">Door orientation</p>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          onClick={() => onUpdateOpening?.(sel.id, { hingeRight: !editingOpening.hingeRight })}
                          className={cn(
                            'py-2 rounded-xl text-xs font-semibold border-2 transition-all',
                            editingOpening.hingeRight
                              ? 'border-plot-500 bg-plot-50 text-plot-700'
                              : 'border-neutral-200 bg-white text-neutral-600 hover:border-plot-300',
                          )}
                        >
                          Hinge: {editingOpening.hingeRight ? 'Right' : 'Left'}
                        </button>
                        <button
                          onClick={() => onUpdateOpening?.(sel.id, { swingOut: !editingOpening.swingOut })}
                          className={cn(
                            'py-2 rounded-xl text-xs font-semibold border-2 transition-all',
                            editingOpening.swingOut
                              ? 'border-plot-500 bg-plot-50 text-plot-700'
                              : 'border-neutral-200 bg-white text-neutral-600 hover:border-plot-300',
                          )}
                        >
                          Swing: {editingOpening.swingOut ? 'Out' : 'In'}
                        </button>
                      </div>
                    </div>
                  )}
                  <p className="text-xs text-neutral-400 mt-3">Tap the offset dimension on the drawing to reposition</p>
                  <button onClick={() => setSel(null)} className="mt-4 w-full bg-plot-500 hover:bg-plot-600 text-white py-2.5 rounded-xl text-sm font-semibold transition-colors">Done</button>
                </>
              )}

              {sel.kind === 'dim-seg' && (
                <>
                  <SheetHead
                    title={sel.field === 'width' ? 'Opening Width' : 'Offset from Edge'}
                    onClose={() => setSel(null)}
                  />
                  <FtInInput
                    compact
                    label={sel.field === 'width' ? 'Width' : 'Distance from edge'}
                    value={sel.value}
                    onChange={v => {
                      onUpdateOpening?.(sel.opId, { [sel.field]: v })
                      setSel(prev => prev?.kind === 'dim-seg' ? { ...prev, value: v } : prev)
                    }}
                  />
                  <button onClick={() => setSel(null)} className="mt-4 w-full bg-plot-500 hover:bg-plot-600 text-white py-2.5 rounded-xl text-sm font-semibold transition-colors">Done</button>
                </>
              )}

              {sel.kind === 'dim-gap' && (
                <>
                  <SheetHead title="Gap Between Openings" onClose={() => setSel(null)} />
                  <p className="text-xs text-neutral-400 mb-3">Adjust the space between the previous opening and this one.</p>
                  <FtInInput
                    compact
                    label="Gap"
                    value={sel.value}
                    onChange={v => {
                      const newOffsetIn = sel.prevEndIn + ftInToInches(v)
                      onUpdateOpening?.(sel.opId, { offsetFromEdge: inchesToFtIn(Math.round(newOffsetIn)) })
                      setSel(prev => prev?.kind === 'dim-gap' ? { ...prev, value: v } : prev)
                    }}
                  />
                  <button onClick={() => setSel(null)} className="mt-4 w-full bg-plot-500 hover:bg-plot-600 text-white py-2.5 rounded-xl text-sm font-semibold transition-colors">Done</button>
                </>
              )}

              {sel.kind === 'dim-tail-gap' && (() => {
                const op = floor.openings.find(o => o.id === sel.opId)
                if (!op) return null
                const widthIn = ftInToInches(op.width)
                return (
                  <>
                    <SheetHead title="Gap to Wall End" onClose={() => setSel(null)} />
                    <p className="text-xs text-neutral-400 mb-3">Adjust the distance from this opening to the wall corner. The opening shifts toward the corner.</p>
                    <FtInInput
                      compact
                      label="Gap"
                      value={sel.value}
                      onChange={v => {
                        const newOffsetIn = sel.wallLen - widthIn - ftInToInches(v)
                        onUpdateOpening?.(sel.opId, {
                          offsetFromEdge: inchesToFtIn(Math.max(0, Math.round(newOffsetIn))),
                        })
                        setSel(prev => prev?.kind === 'dim-tail-gap' ? { ...prev, value: v } : prev)
                      }}
                    />
                    <button onClick={() => setSel(null)} className="mt-4 w-full bg-plot-500 hover:bg-plot-600 text-white py-2.5 rounded-xl text-sm font-semibold transition-colors">Done</button>
                  </>
                )
              })()}

            </div>
          </div>
        </>
      )}
    </div>
  )
}

function SheetHead({ title, onClose }: { title: string; onClose: () => void }) {
  return (
    <div className="flex items-center justify-between mb-3">
      <span className="text-sm font-semibold text-neutral-900">{title}</span>
      <button onClick={onClose} className="text-neutral-400 hover:text-neutral-700 transition-colors"><X size={16} /></button>
    </div>
  )
}

function TypeToggle({ value, onChange }: { value: OpeningType; onChange: (t: OpeningType) => void }) {
  return (
    <div className="flex gap-2">
      {(['door', 'window'] as OpeningType[]).map(t => (
        <button key={t} onClick={() => onChange(t)}
          className={cn('flex-1 py-2 rounded-xl text-sm font-semibold capitalize transition-all',
            value === t ? 'bg-plot-500 text-white' : 'bg-neutral-100 text-neutral-600 hover:bg-neutral-200')}>
          {t}
        </button>
      ))}
    </div>
  )
}
