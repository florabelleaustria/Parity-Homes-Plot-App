import type { Survey } from '@/types/survey'
import { FLOOR_LABEL, floorData, floorKeysFor, ftInLabel, ftInToInches, inchesToFtIn } from '@/types/survey'
import { getShapePoints } from '@/lib/geometry'
import { buildWalls } from '@/lib/planUtils'

// Plain AutoCAD R12 DXF (opens in AutoCAD / any CAD app; Save As → .dwg there).
// 1 drawing unit = 1 inch. Every floor sits side by side, rear wall up, street
// down — same orientation as the app. Walls are single lines broken at each
// opening; every wall gets a dimension line with its length (outside the
// building, except the notch walls, which are dimensioned inside).

const LAYERS: [name: string, color: number][] = [
  ['WALLS', 7],      // white/black
  ['OPENINGS', 4],   // cyan
  ['DIMS', 8],       // grey
  ['TEXT', 2],       // yellow
]

const DIM_OFF = 24     // dimension line distance outside the wall
const TICK = 4
const DIM_TXT = 6
const OP_TXT = 4.5
const TITLE_TXT = 12
const FLOOR_GAP = 240  // 20' between floors

const fmt = (n: number) => (Math.round(n * 1000) / 1000).toString()
const lenLabel = (inches: number) => ftInLabel(inchesToFtIn(Math.round(inches)))

class Dxf {
  private out: string[] = []
  private add(...pairs: (string | number)[]) {
    for (let i = 0; i < pairs.length; i += 2) this.out.push(String(pairs[i]), typeof pairs[i + 1] === 'number' ? fmt(pairs[i + 1] as number) : String(pairs[i + 1]))
  }
  line(layer: string, x1: number, y1: number, x2: number, y2: number) {
    this.add(0, 'LINE', 8, layer, 10, x1, 20, y1, 30, 0, 11, x2, 21, y2, 31, 0)
  }
  arc(layer: string, cx: number, cy: number, r: number, startDeg: number, endDeg: number) {
    this.add(0, 'ARC', 8, layer, 10, cx, 20, cy, 30, 0, 40, r, 50, startDeg, 51, endDeg)
  }
  /** Text centred (both ways) on x, y. */
  text(layer: string, x: number, y: number, h: number, s: string, rotDeg = 0) {
    this.add(0, 'TEXT', 8, layer, 10, x, 20, y, 30, 0, 40, h, 1, s.replace(/[^\x20-\x7E]/g, '-'), 50, rotDeg, 72, 1, 11, x, 21, y, 31, 0, 73, 2)
  }
  toString() {
    const head: string[] = []
    const p = (...xs: (string | number)[]) => head.push(...xs.map(String))
    p(0, 'SECTION', 2, 'HEADER', 9, '$ACADVER', 1, 'AC1009', 0, 'ENDSEC')
    p(0, 'SECTION', 2, 'TABLES')
    p(0, 'TABLE', 2, 'LTYPE', 70, 1)
    p(0, 'LTYPE', 2, 'CONTINUOUS', 70, 0, 3, 'Solid line', 72, 65, 73, 0, 40, '0.0')
    p(0, 'ENDTAB')
    p(0, 'TABLE', 2, 'LAYER', 70, LAYERS.length)
    LAYERS.forEach(([name, color]) => p(0, 'LAYER', 2, name, 70, 0, 62, color, 6, 'CONTINUOUS'))
    p(0, 'ENDTAB', 0, 'ENDSEC')
    p(0, 'SECTION', 2, 'ENTITIES')
    return [...head, ...this.out, '0', 'ENDSEC', '0', 'EOF'].join('\r\n') + '\r\n'
  }
}

/** Build the DXF text for every floor of the survey. */
export function buildDxf(survey: Survey): string {
  const d = new Dxf()
  let ox = 0

  floorKeysFor(survey).forEach((key, fi) => {
    const fd = floorData(survey, key)
    const shape = getShapePoints(fd.layout, fd.mirrored, fd.outline)
    const walls = buildWalls(shape)
    // App space is y-down (rear at y = 0); DXF is y-up — flip so the rear stays on top.
    const X = (x: number) => ox + x
    const Y = (y: number) => -y
    const ln = (layer: string, x1: number, y1: number, x2: number, y2: number) => d.line(layer, X(x1), Y(y1), X(x2), Y(y2))

    // Title above the rear wall
    d.text('TEXT', X(shape.width / 2), Y(-DIM_OFF * 3), TITLE_TXT, FLOOR_LABEL[key].toUpperCase())
    if (fi === 0) {
      d.text('TEXT', X(shape.width / 2), Y(-DIM_OFF * 3 - TITLE_TXT * 2), TITLE_TXT * 0.6, survey.address || 'Untitled property')
    }
    d.text('TEXT', X(shape.width / 2), Y(shape.height + DIM_OFF * 3), DIM_TXT, 'FRONT / STREET')

    walls.forEach(w => {
      const { x1, y1, ux, uy, nx, ny, len } = w
      const at = (t: number, n = 0) => ({ x: x1 + ux * t + nx * n, y: y1 + uy * t + ny * n })

      // ── Wall line, broken at openings ──
      const ops = fd.openings.filter(o => o.wall === w.side && ftInToInches(o.offsetFromEdge) >= 0)
        .sort((a, b) => ftInToInches(a.offsetFromEdge) - ftInToInches(b.offsetFromEdge))
      let pos = 0
      ops.forEach(op => {
        const start = Math.min(ftInToInches(op.offsetFromEdge), len)
        const ow = Math.min(Math.max(ftInToInches(op.width), 6), len - start)
        if (ow <= 0) return
        if (start > pos) { const a = at(pos), b = at(start); ln('WALLS', a.x, a.y, b.x, b.y) }
        // Jambs across the wall at both ends
        ;[start, start + ow].forEach(t => { const a = at(t, -3), b = at(t, 3); ln('OPENINGS', a.x, a.y, b.x, b.y) })

        if (op.type === 'window') {
          // Double glass line through the opening
          ;[-1.5, 1.5].forEach(n => { const a = at(start, n), b = at(start + ow, n); ln('OPENINGS', a.x, a.y, b.x, b.y) })
        } else {
          // Door leaf (open 90°) + swing arc, same hinge/swing rules as the app
          const hinge = op.hingeRight ? start + ow : start
          const dir = op.hingeRight ? -1 : 1
          const sn = op.swingOut ? -1 : 1
          const h = at(hinge)
          const leaf = { x: h.x + nx * sn * ow, y: h.y + ny * sn * ow }
          const shut = { x: h.x + ux * dir * ow, y: h.y + uy * dir * ow }
          ln('OPENINGS', h.x, h.y, leaf.x, leaf.y)
          const ang = (p: { x: number; y: number }) => (Math.atan2(Y(p.y) - Y(h.y), X(p.x) - X(h.x)) * 180) / Math.PI
          const a1 = ang(leaf), a2 = ang(shut)
          const ccw = (((a2 - a1) % 360) + 360) % 360 <= 180
          d.arc('OPENINGS', X(h.x), Y(h.y), ow, ccw ? a1 : a2, ccw ? a2 : a1)
        }
        // Label inside the room
        const lp = at(start + ow / 2, op.type === 'door' && !op.swingOut ? -10 : 10)
        const vertical = Math.abs(uy) > 0.5
        d.text('TEXT', X(lp.x), Y(lp.y), OP_TXT, `${op.type === 'door' ? 'D' : 'W'} ${ftInLabel(op.width)}`, vertical ? 90 : 0)
        pos = start + ow
      })
      if (pos < len - 0.01) { const a = at(pos), b = at(len); ln('WALLS', a.x, a.y, b.x, b.y) }

      // ── Dimension line: outside the main walls; inside for the notch
      // (step) walls, where outside would pile up in the narrow notch ──
      const inside = w.side.startsWith('step')
      const off = inside ? 12 : -DIM_OFF
      const txtOff = inside ? off + DIM_TXT : off - DIM_TXT
      const a = at(0, off), b = at(len, off)
      ln('DIMS', a.x, a.y, b.x, b.y)
      ;[0, len].forEach(t => { const p = at(t, off - TICK), q = at(t, off + TICK); ln('DIMS', p.x, p.y, q.x, q.y) })
      const tp = at(len / 2, txtOff)
      const vertical = Math.abs(uy) > 0.5
      d.text('DIMS', X(tp.x), Y(tp.y), DIM_TXT, lenLabel(len), vertical ? 90 : 0)
    })

    ox += shape.width + FLOOR_GAP
  })

  return d.toString()
}

/** Generate and download the survey's floor plans as a .dxf file. */
export function exportDxf(survey: Survey) {
  const blob = new Blob([buildDxf(survey)], { type: 'application/dxf' })
  const safe = (survey.address || 'survey').replace(/[^\w-]+/g, '_').slice(0, 40)
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `Plot_${safe}.dxf`
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
