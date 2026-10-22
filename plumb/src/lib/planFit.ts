// Keeping a placed box (staircase, chimney) inside the building footprint.
// Plan coords are inches; `pts` is the footprint polygon (rectilinear).

export type Pt = { x: number; y: number }

function insidePoly(pts: Pt[], x: number, y: number): boolean {
  let inside = false
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i], b = pts[j]
    if ((a.y > y) !== (b.y > y) && x < (b.x - a.x) * (y - a.y) / (b.y - a.y) + a.x) inside = !inside
  }
  return inside
}

/** The box (centre ± half extents) lies wholly inside the footprint: its
 *  corners are inside and no footprint corner (an L/P notch) pokes into it. */
export function boxFits(pts: Pt[], cx: number, cy: number, hx: number, hy: number): boolean {
  const e = 0.5
  for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]])
    if (!insidePoly(pts, cx + sx * (hx - e), cy + sy * (hy - e))) return false
  return !pts.some(p => p.x > cx - hx + e && p.x < cx + hx - e && p.y > cy - hy + e && p.y < cy + hy - e)
}

/**
 * The nearest centre to (cx, cy) that keeps a box of half extents (hx, hy)
 * inside the footprint, inset by `inset` (e.g. half a wall).
 */
export function fitBox(hx0: number, hy0: number, cx: number, cy: number, pts: Pt[], inset = 0): Pt {
  const hx = hx0 + inset, hy = hy0 + inset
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

/** The longest vertical wall of the footprint (the full-depth side / spine wall). */
export function spineWall(pts: Pt[]): { x: number; y1: number; y2: number; inward: 1 | -1 } {
  let best = { x: 0, y1: 0, y2: 0, len: -1 }
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length]
    if (Math.abs(a.x - b.x) < 0.5 && Math.abs(a.y - b.y) > best.len)
      best = { x: a.x, y1: Math.min(a.y, b.y), y2: Math.max(a.y, b.y), len: Math.abs(a.y - b.y) }
  }
  const midX = (Math.min(...pts.map(p => p.x)) + Math.max(...pts.map(p => p.x))) / 2
  return { x: best.x, y1: best.y1, y2: best.y2, inward: best.x <= midX ? 1 : -1 }
}

/**
 * Where a straight line from a box edge meets the nearest wall: up / down
 * (vertical) at x, or left / right (horizontal) at y. Null if none.
 */
export function wallHit(pts: Pt[], from: number, along: number, dir: 'up' | 'down' | 'left' | 'right'): number | null {
  const vertical = dir === 'up' || dir === 'down'
  const hits: number[] = []
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length]
    if (vertical && Math.abs(a.y - b.y) < 0.5 && along >= Math.min(a.x, b.x) - 0.5 && along <= Math.max(a.x, b.x) + 0.5) hits.push(a.y)
    if (!vertical && Math.abs(a.x - b.x) < 0.5 && along >= Math.min(a.y, b.y) - 0.5 && along <= Math.max(a.y, b.y) + 0.5) hits.push(a.x)
  }
  const ahead = dir === 'up' || dir === 'left' ? hits.filter(h => h <= from + 0.5) : hits.filter(h => h >= from - 0.5)
  if (!ahead.length) return null
  return dir === 'up' || dir === 'left' ? Math.max(...ahead) : Math.min(...ahead)
}
