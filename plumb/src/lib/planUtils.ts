import type { WallSide } from '@/types/survey'
import { getShapePoints } from '@/lib/geometry'

export interface WallSeg {
  side: WallSide
  x1: number; y1: number; x2: number; y2: number
  nx: number; ny: number
  ux: number; uy: number
  len: number
  sweep: 0 | 1
}

/** Point-in-polygon (even-odd). */
export function insidePoly(pts: { x: number; y: number }[], x: number, y: number): boolean {
  let c = false
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i], b = pts[j]
    if ((a.y > y) !== (b.y > y) && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) c = !c
  }
  return c
}

/**
 * Which way is "inside" from a wall: the normal whose side of the wall's
 * midpoint falls inside the floor. (Pointing at the plan's centroid gets
 * notch walls wrong — e.g. a p-wall's neck wall.)
 */
export function interiorNormal(pts: { x: number; y: number }[], ax: number, ay: number, ux: number, uy: number, len: number) {
  const mx = ax + ux * len / 2, my = ay + uy * len / 2
  const eps = Math.max(len * 0.01, 1)
  return insidePoly(pts, mx - uy * eps, my + ux * eps) ? { nx: -uy, ny: ux } : { nx: uy, ny: -ux }
}

export function buildWalls(shape: ReturnType<typeof getShapePoints>): WallSeg[] {
  const pts = shape.points
  const W = shape.width, H = shape.height
  let stepIdx = 0

  return pts.map((a, i) => {
    const b = pts[(i + 1) % pts.length]
    const edgeLen = Math.hypot(b.x - a.x, b.y - a.y)
    if (edgeLen < 1) return null

    const isH = Math.abs(a.y - b.y) < 0.5
    const isV = Math.abs(a.x - b.x) < 0.5
    let side: WallSide
    if (isH && Math.abs(a.y) < 0.5)          side = 'rear'
    else if (isH && Math.abs(a.y - H) < 0.5) side = 'front'
    else if (isV && Math.abs(a.x) < 0.5)     side = 'left'
    else if (isV && Math.abs(a.x - W) < 0.5) side = 'right'
    else                                      side = `step-${stepIdx++}`

    let pa = a, pb = b
    const horizontal = side === 'front' || side === 'rear'
    const vertical   = side === 'left'  || side === 'right'
    if (horizontal ? pa.x > pb.x : vertical ? pa.y > pb.y : false) {
      const t = pa; pa = pb; pb = t
    }

    const len = Math.hypot(pb.x - pa.x, pb.y - pa.y)
    const ux = (pb.x - pa.x) / len
    const uy = (pb.y - pa.y) / len

    const { nx, ny } = interiorNormal(pts, pa.x, pa.y, ux, uy, len)

    const sweep: 0 | 1 = (nx < 0 || ny < 0) ? 1 : 0

    return { side, x1: pa.x, y1: pa.y, x2: pb.x, y2: pb.y, nx, ny, ux, uy, len, sweep }
  }).filter(Boolean) as WallSeg[]
}
