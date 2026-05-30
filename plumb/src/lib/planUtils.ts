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

export function buildWalls(shape: ReturnType<typeof getShapePoints>): WallSeg[] {
  const pts = shape.points
  const W = shape.width, H = shape.height
  const cx = pts.reduce((s, p) => s + p.x, 0) / pts.length
  const cy = pts.reduce((s, p) => s + p.y, 0) / pts.length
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

    const n1x = -uy, n1y = ux
    const emx = (pa.x + pb.x) / 2, emy = (pa.y + pb.y) / 2
    const dot = (cx - emx) * n1x + (cy - emy) * n1y
    const nx = dot > 0 ? n1x : uy
    const ny = dot > 0 ? n1y : -ux

    const sweep: 0 | 1 = (nx < 0 || ny < 0) ? 1 : 0

    return { side, x1: pa.x, y1: pa.y, x2: pb.x, y2: pb.y, nx, ny, ux, uy, len, sweep }
  }).filter(Boolean) as WallSeg[]
}
