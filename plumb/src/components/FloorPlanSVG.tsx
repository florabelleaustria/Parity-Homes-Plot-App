import { useState, useMemo, useCallback, useRef, useEffect, type RefObject } from 'react'
import type { FloorData, Opening } from '@/types/survey'
import { ftInToInches, ftInLabel, inchesToFtIn } from '@/types/survey'
import { getDimAnnotations } from '@/lib/geometry'
import { getShapePoints, pointsToPath } from '@/lib/geometry'
import { buildWalls } from '@/lib/planUtils'
import type { WallSeg } from '@/lib/planUtils'
import { CadGrid } from '@/components/CadGrid'
import { VestibuleLayer } from '@/components/VestibuleLayer'
import { ZoomIn, ZoomOut, Maximize2 } from 'lucide-react'

// ─── visual constants ──────────────────────────────────────────────
export const WALL_C = '#333333'
const FILL_C = '#F7F2E8'
const GREEN  = '#333333'
const ACCENT = '#5175A9'

export interface PlanCtx {
  wallList: WallSeg[]
  shape: ReturnType<typeof getShapePoints>
  wallW: number
  scale: number
  /**
   * Base text size for labels/chips drawn on top. Normally scale-based; in a
   * wall crop it follows the crop's width, so text doesn't balloon when a
   * long building is zoomed in on one short wall.
   */
  textUnit: number
  /** Wall crop only: how far out from the wall callouts may reach before the wall dimension. */
  cropCalloutRoom?: number
  W: number
  H: number
  svgRef: RefObject<SVGSVGElement | null>
}

interface FloorPlanSVGProps {
  fd: FloorData
  hint?: string
  onWallClick?: (wall: WallSeg, offsetIn: number) => void
  /** Only these walls (by side) take wall clicks — with a wider, finger-sized tap zone. */
  clickableWalls?: string[]
  onPlanClick?: (xSvg: number, ySvg: number, W: number, H: number) => void
  svgCursor?: string
  /** Render as a static image — no zoom/pan, no controls. */
  staticView?: boolean
  /** Compact thumbnail: self-sizing, no grid / dimensions / cardinal labels. Implies staticView. */
  mini?: boolean
  /** With `mini`: crop to the front or rear room so that wall's openings read large. */
  focusWall?: 'front' | 'rear'
  /**
   * Zoom in on the front or rear wall WITHOUT the tiny "mini" margins —
   * keeps the full outline-dimension pad so dimension lines/leaders drawn
   * outside the wall still fit. For a static, pre-zoomed view that needs no
   * manual pan/zoom (e.g. tap-to-edit gap callouts).
   */
  cropWall?: 'front' | 'rear'
  /**
   * Static, pre-zoomed view of the WHOLE plan that fills its frame like a photo
   * (no manual zoom needed). Tight margin around the building + aspect-ratio
   * sizing, so the plan reads large without panning/zooming.
   */
  fit?: boolean
  /** Force outline dimension annotations on even in `mini` thumbnails. */
  showDims?: boolean
  /** Drawn after the floor fill but BEFORE wall openings (e.g. vestibule partitions). */
  underlay?: (ctx: PlanCtx) => React.ReactNode
  children?: (ctx: PlanCtx) => React.ReactNode
  /** Drawn last, above the wall click zones — for handles that must catch the pointer first (e.g. drag). */
  overlay?: (ctx: PlanCtx) => React.ReactNode
}

// ─── door / window symbols ─────────────────────────────────────────
// Exported so VestibuleLayer can draw its interior door with the exact same
// proportions/style as every other door symbol on the plan.
/**
 * Plan-view door: the leaf drawn open at 90° from its hinge, and the quarter
 * swing arc back to the far jamb. With `wallW`, a jamb line closes each end of
 * the opening (as on the windows). The arc's direction comes from the leaf and
 * the wall direction themselves, so it always sweeps on the leaf's side.
 */
export function DoorSVG({ hx, hy, ux, uy, nx, ny, w, hingeRight, swingOut, wallW, color = ACCENT }: {
  hx: number; hy: number; ux: number; uy: number; nx: number; ny: number; w: number
  /** @deprecated derived from the geometry; kept so existing callers compile */
  sweep?: 0 | 1
  hingeRight?: boolean; swingOut?: boolean; wallW?: number; color?: string
}) {
  const ehx = hingeRight ? hx + ux * w : hx
  const ehy = hingeRight ? hy + uy * w : hy
  const eux = hingeRight ? -ux : ux
  const euy = hingeRight ? -uy : uy
  const enx = swingOut ? -nx : nx
  const eny = swingOut ? -ny : ny
  // Leaf → far jamb is a quarter turn; clockwise (sweep 1, y-down) when the
  // turn from the leaf to the wall direction is positive.
  const eSweep: 0 | 1 = enx * euy - eny * eux > 0 ? 1 : 0
  const tx = ehx + enx * w, ty = ehy + eny * w
  const ex = ehx + eux * w, ey = ehy + euy * w
  const half = (wallW ?? 0) / 2
  const jamb = (px: number, py: number, key: string) => (
    <line key={key} x1={px - nx * half} y1={py - ny * half} x2={px + nx * half} y2={py + ny * half}
      stroke={GREEN} strokeWidth={Math.max((wallW ?? 0) * 0.1, 0.6)} strokeLinecap="square" />
  )
  return (
    <g>
      {wallW ? <>{jamb(hx, hy, 'ja')}{jamb(hx + ux * w, hy + uy * w, 'jb')}</> : null}
      <line x1={ehx} y1={ehy} x2={tx} y2={ty} stroke={color} strokeWidth={Math.max(w * 0.04, 1.4)} strokeLinecap="round" />
      <path d={`M ${tx} ${ty} A ${w} ${w} 0 0 ${eSweep} ${ex} ${ey}`} fill="none" stroke={color} strokeWidth={Math.max(w * 0.03, 1)} />
    </g>
  )
}

/**
 * Plan-view window, drawn the architectural (CAD) way: the wall breaks open,
 * thin lines carry both wall faces across the opening, a double glass line
 * runs down the middle, and a jamb line closes each end.
 */
export function WindowSVG({ hx, hy, ux, uy, nx, ny, w, wallW, color = GREEN }: {
  hx: number; hy: number; ux: number; uy: number; nx: number; ny: number; w: number; wallW: number; color?: string
}) {
  const half = wallW / 2
  const glass = half * 0.22                       // half the gap between the two glass lines
  const thin = Math.max(wallW * 0.07, 0.45)
  // Point t along the opening, n across the wall (toward the interior normal).
  const at = (t: number, n: number) => ({ x: hx + ux * t + nx * n, y: hy + uy * t + ny * n })
  const seg = (t1: number, n1: number, t2: number, n2: number, sw: number, key: string) => {
    const a = at(t1, n1), b = at(t2, n2)
    return <line key={key} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={color} strokeWidth={sw} strokeLinecap="square" />
  }
  const start = at(0, 0), end = at(w, 0)
  return (
    <g>
      {/* Break the wall open across the opening */}
      <line x1={start.x} y1={start.y} x2={end.x} y2={end.y} stroke="white" strokeWidth={wallW + 1} />
      {seg(0, -half, w, -half, thin, 'face-a')}
      {seg(0, half, w, half, thin, 'face-b')}
      {seg(0, -glass, w, -glass, thin * 0.85, 'glass-a')}
      {seg(0, glass, w, glass, thin * 0.85, 'glass-b')}
      {seg(0, -half, 0, half, thin * 1.4, 'jamb-a')}
      {seg(w, -half, w, half, thin * 1.4, 'jamb-b')}
    </g>
  )
}

function renderWall(wall: WallSeg, openings: Opening[], wallW: number) {
  const { x1, y1, ux, uy, nx, ny, len } = wall
  const ops = openings
    .filter(o => o.wall === wall.side && ftInToInches(o.offsetFromEdge) >= 0)
    .sort((a, b) => ftInToInches(a.offsetFromEdge) - ftInToInches(b.offsetFromEdge))

  if (!ops.length) return null

  const parts: React.ReactNode[] = []
  parts.push(<line key="erase" x1={x1} y1={y1} x2={x1 + ux * len} y2={y1 + uy * len} stroke="white" strokeWidth={wallW + 1.5} />)

  let pos = 0
  ops.forEach((op, i) => {
    const start = Math.min(ftInToInches(op.offsetFromEdge), len)
    const w = Math.min(Math.max(ftInToInches(op.width), 6), len - start)
    if (start > pos) {
      parts.push(<line key={`pre-${i}`} x1={x1 + ux * pos} y1={y1 + uy * pos} x2={x1 + ux * start} y2={y1 + uy * start} stroke={WALL_C} strokeWidth={wallW} strokeLinecap="butt" />)
    }
    const hx = x1 + ux * start, hy = y1 + uy * start
    if (op.type === 'door') {
      parts.push(<DoorSVG key={`d-${i}`} hx={hx} hy={hy} ux={ux} uy={uy} nx={nx} ny={ny} w={w} wallW={wallW} hingeRight={op.hingeRight} swingOut={op.swingOut} />)
    } else {
      parts.push(<WindowSVG key={`w-${i}`} hx={hx} hy={hy} ux={ux} uy={uy} nx={nx} ny={ny} w={w} wallW={wallW} />)
    }
    // No dim labels here — openings are visible from the door/window symbols alone
    pos = start + w
  })
  if (pos < len - 0.01) {
    parts.push(<line key="tail" x1={x1 + ux * pos} y1={y1 + uy * pos} x2={x1 + ux * len} y2={y1 + uy * len} stroke={WALL_C} strokeWidth={wallW} strokeLinecap="butt" />)
  }
  return <g key={`wall-${wall.side}`}>{parts}</g>
}

export function FloorPlanSVG({ fd, hint, onWallClick, clickableWalls, onPlanClick, svgCursor, staticView: staticViewProp, mini, focusWall, cropWall, fit, showDims, underlay, children, overlay }: FloorPlanSVGProps) {
  const staticView = staticViewProp || mini || !!cropWall || !!fit
  const [zoom, setZoom] = useState(1)
  const [pan, setPan] = useState({ x: 0, y: 0 })
  const svgRef = useRef<SVGSVGElement>(null)
  const touchRef = useRef<{ dist: number; midX: number; midY: number; panX: number; panY: number } | null>(null)
  const dragRef = useRef<{ startX: number; startY: number; panX: number; panY: number } | null>(null)
  const mouseDragRef = useRef<{ startX: number; startY: number; panX: number; panY: number; moved: boolean } | null>(null)

  const resetView = () => { setZoom(1); setPan({ x: 0, y: 0 }) }
  const clampZoom = (z: number) => Math.min(Math.max(z, 0.6), 5)

  const shape = useMemo(() => getShapePoints(fd.layout, fd.mirrored, fd.outline), [fd.layout, fd.mirrored, fd.outline])
  const path = pointsToPath(shape.points)
  const wallList = useMemo(() => buildWalls(shape), [shape])

  // Optional roof box — the rear bump-out that stops at the floor below, drawn
  // as a distinct faint box ABOVE this floor's rear wall (fd.ghost is an
  // explicit polygon in this floor's coords; see flatRoofGhost).
  const ghost = fd.ghost ?? null

  const W = shape.width, H = shape.height
  const scale = Math.max(W, H)
  // Match IFP: proportional but clamped so walls stay architectural
  const wallW = Math.max(Math.min(scale * 0.018, 9), 4)
  const fs = scale * 0.05

  const [vbX, vbY, vbW, vbH] = shape.viewBox.split(' ').map(Number)

  // Mini thumbnails may crop to one room so the chosen wall's openings read large.
  const miniViewBox = (() => {
    if (!mini || !focusWall) return shape.viewBox
    // Tight local margin (shape.pad is sized for the whole plan and far too big here).
    const pad = Math.max(wallW * 2.2, scale * 0.03)
    const vDepth = fd.interiorFeatures.vestibule ? ftInToInches(fd.interiorFeatures.vestibule.depth) : 48
    const focus = Math.min(H, Math.max(vDepth + 108, 144))   // ~ vestibule + 9ft, min 12ft
    // front wall is at y=H, rear wall at y=0
    const topY = focusWall === 'front' ? H - focus : 0
    return `${-pad} ${topY - pad} ${W + pad * 2} ${focus + pad * 2}`
  })()
  const [, , miniW, miniH] = miniViewBox.split(' ').map(Number)

  // Thumbnails scale with the card (phone vs. desktop), so their dimension
  // labels are sized in SCREEN pixels: track SVG units per CSS pixel.
  const [miniUnitsPerPx, setMiniUnitsPerPx] = useState<number | null>(null)
  useEffect(() => {
    const el = svgRef.current
    if (!mini || !el) return
    const measure = () => { if (el.clientWidth > 0) setMiniUnitsPerPx(Math.max(miniW / el.clientWidth, miniH / (el.clientHeight || 1))) }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [mini, miniW, miniH])

  // Zoomed-in static crop on the front/rear wall: show just that wall and a
  // shallow strip of the room behind it. The opening side keeps the full pad
  // (room for gap leader-callouts + the wall dimension label); the interior
  // side gets a tight margin so the view doesn't show the whole building.
  const cropVDepth = fd.interiorFeatures.vestibule ? ftInToInches(fd.interiorFeatures.vestibule.depth) : 48
  const cropFocus  = Math.min(H, Math.max(cropVDepth + 60, 108))   // wall + ~5–9ft of room
  const cropBack   = wallW * 5           // interior-side margin (tight)
  const cropSide   = shape.pad * 0.45    // left/right margin
  // Text is sized off the crop's own width (~11px chips on a phone), and the
  // opening-side margin is just enough for leader + chip, then the wall's
  // overall dimension OUTSIDE them so nothing crosses it.
  const cropU      = (W + cropSide * 2) * 0.032
  const cropCalloutRoom = cropU * 4.6    // wall → outer edge of the gap chips
  const cropDimAt  = cropCalloutRoom + cropU * 1.3   // wall → dimension line
  const cropLead   = cropDimAt + cropU * 1.6         // opening-side margin
  const cropBox = (() => {
    const w = W + cropSide * 2
    if (cropWall === 'front') {
      // front wall at y=H: room above, leaders below
      return { x: -cropSide, y: H - cropFocus - cropBack, w, h: cropFocus + cropBack + cropLead }
    }
    // rear wall at y=0: room below, leaders above
    return { x: -cropSide, y: -cropLead, w, h: cropFocus + cropLead + cropBack }
  })()
  const cropViewBox = `${cropBox.x} ${cropBox.y} ${cropBox.w} ${cropBox.h}`

  // Fitted whole-plan view: a tight margin around the building — just enough to
  // hold the outline dimension labels — sized by aspect ratio so it fills the
  // frame (the building reads large without any manual zoom).
  const fitPad = shape.pad * 0.66
  const fitTopY = ghost ? Math.min(0, ghost.minY) : 0   // include the ghost (extends toward the rear)
  const fitViewBox = `${-fitPad} ${fitTopY - fitPad} ${W + fitPad * 2} ${H - fitTopY + fitPad * 2}`
  const [, , fitW, fitH] = fitViewBox.split(' ').map(Number)

  const zvbW = vbW / zoom
  const zvbH = vbH / zoom
  const zvbX = vbX + pan.x + (vbW - zvbW) / 2
  const zvbY = vbY + pan.y + (vbH - zvbH) / 2
  const zViewBox = `${zvbX} ${zvbY} ${zvbW} ${zvbH}`

  const svgPoint = useCallback((clientX: number, clientY: number) => {
    const svg = svgRef.current
    if (!svg) return null
    const pt = svg.createSVGPoint()
    pt.x = clientX; pt.y = clientY
    const ctm = svg.getScreenCTM()
    if (!ctm) return null
    const sp = pt.matrixTransform(ctm.inverse())
    return { x: sp.x, y: sp.y }
  }, [])

  const handleWheel = useCallback((e: React.WheelEvent) => {
    e.preventDefault()
    setZoom(z => clampZoom(z * (e.deltaY < 0 ? 1.12 : 1 / 1.12)))
  }, [])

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

  const handleWallClickInternal = useCallback((e: React.MouseEvent<SVGRectElement>, wall: WallSeg) => {
    if (mouseDragRef.current?.moved) return
    const sp = svgPoint(e.clientX, e.clientY)
    if (!sp) return
    const offsetIn = Math.max(0, Math.min(
      (sp.x - wall.x1) * wall.ux + (sp.y - wall.y1) * wall.uy,
      wall.len - 12
    ))
    onWallClick?.(wall, offsetIn)
  }, [svgPoint, onWallClick])

  const renderZone = (w: WallSeg) => {
    const t = wallW * (clickableWalls ? 9 : 4)
    const isH = Math.abs(w.y2 - w.y1) < 0.5
    const isV = Math.abs(w.x2 - w.x1) < 0.5
    if (isH) {
      return (
        <rect key={`z-${w.side}`}
          x={Math.min(w.x1, w.x2)} y={w.y1 - t / 2} width={w.len} height={t}
          fill="transparent" style={{ cursor: 'crosshair' }}
          onClick={ev => handleWallClickInternal(ev, w)} />
      )
    }
    if (isV) {
      return (
        <rect key={`z-${w.side}`}
          x={w.x1 - t / 2} y={Math.min(w.y1, w.y2)} width={t} height={w.len}
          fill="transparent" style={{ cursor: 'crosshair' }}
          onClick={ev => handleWallClickInternal(ev, w)} />
      )
    }
    const mx = (w.x1 + w.x2) / 2, my = (w.y1 + w.y2) / 2
    const hw = w.len / 2 + t
    return (
      <g key={`z-${w.side}`} transform={`rotate(${Math.atan2(w.uy, w.ux) * 180 / Math.PI} ${mx} ${my})`}>
        <rect x={mx - hw} y={my - t / 2} width={hw * 2} height={t}
          fill="transparent" style={{ cursor: 'crosshair' }}
          onClick={ev => handleWallClickInternal(ev, w)} />
      </g>
    )
  }

  const ctx: PlanCtx = {
    wallList, shape, wallW, scale, W, H, svgRef,
    textUnit: cropWall ? cropU : scale * 0.03,
    cropCalloutRoom: cropWall ? cropCalloutRoom : undefined,
  }
  const cropDimWall = cropWall ? wallList.find(w => w.side === cropWall) : undefined

  const interactiveHandlers = staticView ? {} : {
    onWheel: handleWheel,
    onTouchStart: handleTouchStart,
    onTouchMove: handleTouchMove,
    onTouchEnd: handleTouchEnd,
    onMouseDown: handleMouseDown,
    onMouseMove: handleMouseMove,
    onMouseUp: handleMouseUp,
    onMouseLeave: handleMouseUp,
  }

  return (
    <div className="relative">
      <div
        className={mini
          ? 'relative w-full rounded-xl bg-white overflow-hidden'
          : 'relative w-full rounded-2xl border border-neutral-200 bg-white overflow-hidden shadow-card ring-1 ring-black/[0.02]'}
        style={mini
          ? { aspectRatio: `${miniW} / ${miniH}` }
          : cropWall ? { aspectRatio: `${cropBox.w} / ${cropBox.h}` }
          : fit ? { aspectRatio: `${fitW} / ${fitH}`, maxHeight: 'min(70vh, 560px)', margin: '0 auto' }
          : { height: 'min(58vh, 460px)' }}
      >
        <svg
          ref={svgRef}
          viewBox={mini ? miniViewBox : cropWall ? cropViewBox : fit ? fitViewBox : staticView ? shape.viewBox : zViewBox}
          preserveAspectRatio="xMidYMid meet"
          className="w-full h-full"
          xmlns="http://www.w3.org/2000/svg"
          shapeRendering="geometricPrecision"
          {...interactiveHandlers}
          style={{ touchAction: staticView ? 'auto' : 'none', cursor: svgCursor ?? (mouseDragRef.current?.moved ? 'grabbing' : 'default') }}
        >
          {/* CAD reference grid (behind the building) — omitted on thumbnails */}
          {!mini && <CadGrid scale={scale} />}
          {/* Ghost — the rear bump-out that ends at the floor below, shown faintly
              behind this floor (it sits beyond this floor's rear wall = roof).
              Same look as the footprint-choice cards: light gray fill + dashed
              outline + "ROOF" label, so the two read as the same idea. */}
          {ghost && (
            <g style={{ pointerEvents: 'none' }}>
              <path d={ghost.path} fill="#A69C90" stroke="none" opacity={0.16} />
              <path d={ghost.path} fill="none" stroke="#A69C90" strokeWidth={wallW * 0.7}
                strokeDasharray={`${scale * 0.02} ${scale * 0.014}`} strokeLinejoin="miter" opacity={0.85} />
              <text x={ghost.labelX} y={ghost.labelY} textAnchor="middle" dominantBaseline="central"
                fontSize={fs * 0.7} fill="#7A736B" letterSpacing="0.08em" fontFamily="system-ui,sans-serif">
                ROOF
              </text>
            </g>
          )}
          {/* Floor fill — also acts as tap-to-place target when onPlanClick is set */}
          <path d={path} fill={FILL_C} stroke="none"
            style={onPlanClick ? { cursor: 'crosshair' } : undefined}
            onClick={onPlanClick ? e => {
              const sp = svgPoint(e.clientX, e.clientY)
              if (sp) onPlanClick(sp.x, sp.y, W, H)
            } : undefined}
          />
          {/* Wall outline */}
          <path d={path} fill="none" stroke={WALL_C} strokeWidth={wallW} strokeLinejoin="miter" />

          {/* Underlay — explicit caller overlay, or auto-vestibule when present on this floor */}
          {underlay ? underlay(ctx) : (
            fd.interiorFeatures.vestibule ? (
              <VestibuleLayer
                vestibule={fd.interiorFeatures.vestibule}
                W={W} H={H} wallW={wallW} scale={scale}
                showLabel={false}
                showDoor
              />
            ) : null
          )}

          {/* Openings (doors/windows) */}
          {wallList
            .filter(w => fd.openings.some(o => o.wall === w.side))
            .map(w => renderWall(w, fd.openings, wallW))}

          {/* Children (vestibule, chimneys, staircases, dim chips, etc.) */}
          {children?.(ctx)}

          {/* Wall click zones (on top of children) */}
          {onWallClick && wallList.filter(w => !clickableWalls || clickableWalls.includes(w.side)).map(w => renderZone(w))}
          {overlay?.(ctx)}

          {/* Cardinal labels */}
          {!mini && !cropWall && !ghost && <text x={W / 2} y={-shape.pad * 0.72} textAnchor="middle" fontSize={fs * 0.75} fill="#A69C90" fontFamily="system-ui,sans-serif" letterSpacing="0.12em">REAR WALL</text>}
          {!mini && !cropWall && <text x={W / 2} y={H + shape.pad * 0.92} textAnchor="middle" fontSize={fs * 0.75} fill="#A69C90" fontFamily="system-ui,sans-serif" letterSpacing="0.12em">FRONT · STREET</text>}

          {/* Outline dimension annotations — always shown for spatial reference */}
          {/* Wall crop: just this wall's overall length, outside the gap chips. */}
          {cropDimWall && (() => {
            const w = cropDimWall
            const ox = -w.nx * cropDimAt, oy = -w.ny * cropDimAt
            const x1 = w.x1 + ox, y1 = w.y1 + oy, x2 = w.x2 + ox, y2 = w.y2 + oy
            const sw = cropU * 0.09, tick = cropU * 0.45
            const nx = w.nx * tick, ny = w.ny * tick   // end ticks run across the wall
            return (
              <g pointerEvents="none">
                <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#A69C90" strokeWidth={sw} strokeDasharray={`${cropU * 0.5} ${cropU * 0.3}`} />
                <line x1={x1 - nx} y1={y1 - ny} x2={x1 + nx} y2={y1 + ny} stroke="#A69C90" strokeWidth={sw} />
                <line x1={x2 - nx} y1={y2 - ny} x2={x2 + nx} y2={y2 + ny} stroke="#A69C90" strokeWidth={sw} />
                <text x={(x1 + x2) / 2} y={(y1 + y2) / 2} textAnchor="middle" dominantBaseline="central"
                  fontSize={cropU * 0.95} fontWeight="700" fill="#7A736B" fontFamily="system-ui,sans-serif"
                  stroke="#FAF7F2" strokeWidth={cropU * 0.5} paintOrder="stroke" strokeLinejoin="round">
                  {ftInLabel(inchesToFtIn(Math.round(w.len)))}
                </text>
              </g>
            )
          })()}

          {(!mini || showDims) && !cropWall && getDimAnnotations(fd.layout, fd.mirrored, fd.outline, shape).map(a => {
            const dimColor = '#A69C90'
            const txtColor = '#7A736B'
            const sw = scale * 0.005
            return (
              <g key={a.key} pointerEvents="none">
                <line x1={a.lx1} y1={a.ly1} x2={a.lx2} y2={a.ly2}
                  stroke={dimColor} strokeWidth={sw} strokeDasharray={`${scale*0.018} ${scale*0.011}`} />
                {a.axis === 'h' ? (
                  <>
                    <line x1={a.lx1} y1={a.ly1 - scale*0.018} x2={a.lx1} y2={a.ly1 + scale*0.018} stroke={dimColor} strokeWidth={sw} />
                    <line x1={a.lx2} y1={a.ly2 - scale*0.018} x2={a.lx2} y2={a.ly2 + scale*0.018} stroke={dimColor} strokeWidth={sw} />
                  </>
                ) : (
                  <>
                    <line x1={a.lx1 - scale*0.018} y1={a.ly1} x2={a.lx1 + scale*0.018} y2={a.ly1} stroke={dimColor} strokeWidth={sw} />
                    <line x1={a.lx2 - scale*0.018} y1={a.ly2} x2={a.lx2 + scale*0.018} y2={a.ly2} stroke={dimColor} strokeWidth={sw} />
                  </>
                )}
                {mini ? (() => {
                  // Thumbnails: ~11px text pinned just beside its own line
                  // (outside it), so a label never sits on top of the line.
                  const upx = miniUnitsPerPx ?? scale * 0.004
                  const gap = scale * 0.018 + upx * 2.5   // clear of the end ticks
                  const onLine = a.axis === 'h' ? a.svgY === a.ly1 : a.svgX === a.lx1
                  const x = a.axis === 'v' && !onLine ? a.lx1 + Math.sign(a.svgX - a.lx1) * gap : a.svgX
                  const y = a.axis === 'h' && !onLine ? a.ly1 + Math.sign(a.svgY - a.ly1) * gap : a.svgY
                  const anchor = a.axis === 'v' && !onLine ? (a.svgX > a.lx1 ? 'start' : 'end') : 'middle'
                  const baseline = a.axis === 'h' && !onLine ? (a.svgY > a.ly1 ? 'hanging' : 'auto') : 'central'
                  return (
                    <text x={x} y={y} textAnchor={anchor} dominantBaseline={baseline}
                      fontSize={upx * 11} fontWeight="700" fill={txtColor} fontFamily="system-ui,sans-serif">
                      {a.label}
                    </text>
                  )
                })() : (
                  <text x={a.svgX} y={a.svgY} textAnchor="middle" dominantBaseline="central"
                    fontSize={fs * 0.72} fontWeight="700" fill={txtColor} fontFamily="system-ui,sans-serif">
                    {a.label}
                  </text>
                )}
              </g>
            )
          })}
        </svg>

        {/* Zoom controls */}
        {!staticView && (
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
        )}

        {/* Zoom level pill */}
        {!staticView && zoom !== 1 && (
          <div className="absolute top-3 right-3 bg-white/95 backdrop-blur border border-neutral-200 rounded-lg px-2 py-1 text-[11px] font-semibold text-neutral-500 shadow-card pointer-events-none">
            {Math.round(zoom * 100)}%
          </div>
        )}

        {hint && (
          <div className="absolute inset-x-0 bottom-3 flex justify-center pointer-events-none">
            <span className="bg-slate-900/80 backdrop-blur text-white text-xs font-medium px-3.5 py-1.5 rounded-full shadow-float">{hint}</span>
          </div>
        )}
      </div>
    </div>
  )
}
