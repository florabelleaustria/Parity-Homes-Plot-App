import { useMemo } from 'react'
import type { Survey, FloorKey, FloorData, Opening } from '@/types/survey'
import { FLOOR_LABEL, floorData, floorKeysFor, ftInToInches, ftInLabel, photoList } from '@/types/survey'
import { getShapePoints, pointsToPath, getDimAnnotations } from '@/lib/geometry'
import { floorAreas, totalSqft, floorAreaSqft, openingHeightLabel, doorDetailLabel, transomSummary, basementLabel, floorFeatureRows } from '@/lib/area'

const WALL_C  = '#2C3E50'
const FILL_C  = '#F7F2E8'
const GREEN   = '#2C3E50'
const DIM_C   = '#94A3B8'
const TXT_C   = '#64748B'
const ACCENT  = '#0E8C87'
const CHIMNEY_C = '#6B5E52'

interface WallSeg {
  side: string
  x1: number; y1: number; x2: number; y2: number
  nx: number; ny: number
  ux: number; uy: number
  len: number
  sweep: 0 | 1
}

function buildWalls(shape: ReturnType<typeof getShapePoints>): WallSeg[] {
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
    let side: string
    if (isH && Math.abs(a.y) < 0.5)       side = 'rear'
    else if (isH && Math.abs(a.y - H) < 0.5) side = 'front'
    else if (isV && Math.abs(a.x) < 0.5)   side = 'left'
    else if (isV && Math.abs(a.x - W) < 0.5) side = 'right'
    else                                    side = `step-${stepIdx++}`
    let pa = a, pb = b
    const horizontal = side === 'front' || side === 'rear'
    const vertical   = side === 'left'  || side === 'right'
    if (horizontal ? pa.x > pb.x : vertical ? pa.y > pb.y : false) { const t = pa; pa = pb; pb = t }
    const len = Math.hypot(pb.x - pa.x, pb.y - pa.y)
    const ux = (pb.x - pa.x) / len, uy = (pb.y - pa.y) / len
    const n1x = -uy, n1y = ux
    const emx = (pa.x + pb.x) / 2, emy = (pa.y + pb.y) / 2
    const dot = (cx - emx) * n1x + (cy - emy) * n1y
    const nx = dot > 0 ? n1x : uy
    const ny = dot > 0 ? n1y : -ux
    const sweep: 0 | 1 = (nx < 0 || ny < 0) ? 1 : 0
    return { side, x1: pa.x, y1: pa.y, x2: pb.x, y2: pb.y, nx, ny, ux, uy, len, sweep }
  }).filter(Boolean) as WallSeg[]
}

// Draws the opening symbols only — NO per-opening measurements (those live in
// the table below; the plan keeps only the overall outline dimensions).
function renderWallStatic(wall: WallSeg, openings: Opening[], wallW: number) {
  const { x1, y1, ux, uy, nx, ny, len, sweep } = wall
  const ops = openings.filter(o => o.wall === wall.side && ftInToInches(o.offsetFromEdge) >= 0)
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
      const eux = op.hingeRight ? -ux : ux
      const euy = op.hingeRight ? -uy : uy
      const eSweep: 0 | 1 = op.hingeRight ? (1 - sweep) as 0 | 1 : sweep
      const tx = ehx+nx*w, ty = ehy+ny*w
      const ex = ehx+eux*w, ey = ehy+euy*w
      parts.push(<g key={`d${i}`}>
        <line x1={ehx} y1={ehy} x2={tx} y2={ty} stroke={ACCENT} strokeWidth={Math.max(w*0.04,1.4)} strokeLinecap="round" />
        <path d={`M ${tx} ${ty} A ${w} ${w} 0 0 ${eSweep} ${ex} ${ey}`} fill="none" stroke={ACCENT} strokeWidth={Math.max(w*0.03,1)} strokeDasharray={`${w*0.12} ${w*0.08}`} />
      </g>)
    } else {
      const ex = hx+ux*w, ey = hy+uy*w
      const o2 = wallW * 0.32
      parts.push(<g key={`w${i}`}>
        <line x1={hx} y1={hy} x2={ex} y2={ey} stroke="white" strokeWidth={wallW+1} />
        <line x1={hx+nx*o2} y1={hy+ny*o2} x2={ex+nx*o2} y2={ey+ny*o2} stroke={GREEN} strokeWidth={Math.max(wallW*0.25,1.2)} />
        <line x1={hx-nx*o2} y1={hy-ny*o2} x2={ex-nx*o2} y2={ey-ny*o2} stroke={GREEN} strokeWidth={Math.max(wallW*0.25,1.2)} />
      </g>)
    }
    pos = start+w
  })
  if (pos < len - 0.01) parts.push(<line key="tail" x1={x1+ux*pos} y1={y1+uy*pos} x2={x1+ux*len} y2={y1+uy*len} stroke={WALL_C} strokeWidth={wallW} />)
  return <g key={`wall-${wall.side}`}>{parts}</g>
}

// Inches → ft'in" for gap labels computed off the plan (1 svg unit = 1 inch).
function inchesLabel(inches: number): string {
  const ft = Math.floor(inches / 12)
  const inn = Math.round(inches - ft * 12)
  if (inn === 12) return `${ft + 1}'`
  return inn ? `${ft}'${inn}"` : `${ft}'`
}

// Plan 2 dimension chain for a wall: walks the wall from its start and lays out
// alternating gap / opening / gap segments (all derived from the same
// offset-from-corner + width data the symbols use), labelling each opening's
// width and every non-trivial gap. Sits OUTSIDE the wall so it never collides
// with the outline dimensions (which live on plan 1).
function renderWallDims(wall: WallSeg, openings: Opening[], scale: number, sw: number) {
  const { x1, y1, ux, uy, nx, ny, len } = wall
  const ops = openings.filter(o => o.wall === wall.side && ftInToInches(o.offsetFromEdge) >= 0)
    .sort((a, b) => ftInToInches(a.offsetFromEdge) - ftInToInches(b.offsetFromEdge))
  if (!ops.length) return null

  type Seg = { a: number; b: number; label: string; open: boolean }
  const segs: Seg[] = []
  let cursor = 0
  ops.forEach(op => {
    const s = Math.min(ftInToInches(op.offsetFromEdge), len)
    const w = Math.min(Math.max(ftInToInches(op.width), 6), len - s)
    if (s > cursor + 0.5) segs.push({ a: cursor, b: s, label: inchesLabel(s - cursor), open: false })
    segs.push({ a: s, b: s + w, label: ftInLabel(op.width), open: true })
    cursor = s + w
  })
  if (cursor < len - 0.5) segs.push({ a: cursor, b: len, label: inchesLabel(len - cursor), open: false })

  // Offset outward (nx,ny point inward toward the centroid, so negate).
  const off = scale * 0.12
  const ox = -nx * off, oy = -ny * off
  const tick = scale * 0.016
  const dimFs = scale * 0.036
  const pt = (d: number) => ({ x: x1 + ux * d + ox, y: y1 + uy * d + oy })

  const parts: React.ReactNode[] = []
  // Continuous extension line + boundary ticks.
  const A = pt(0), B = pt(len)
  parts.push(<line key="ext" x1={A.x} y1={A.y} x2={B.x} y2={B.y} stroke={DIM_C} strokeWidth={sw} />)
  const bounds = new Set<number>([0, len])
  segs.forEach(s => { bounds.add(s.a); bounds.add(s.b) })
  ;[...bounds].forEach((d, i) => {
    const p = pt(d)
    parts.push(<line key={`t${i}`} x1={p.x - nx * tick} y1={p.y - ny * tick} x2={p.x + nx * tick} y2={p.y + ny * tick} stroke={DIM_C} strokeWidth={sw} />)
  })
  segs.forEach((s, i) => {
    const m = pt((s.a + s.b) / 2)
    const chipW = s.label.length * dimFs * 0.62 + dimFs * 0.9
    const chipH = dimFs * 1.5
    parts.push(
      <g key={`s${i}`}>
        <rect x={m.x - chipW / 2} y={m.y - chipH / 2} width={chipW} height={chipH} rx={chipH / 2}
          fill="white" stroke={s.open ? ACCENT : DIM_C} strokeWidth={sw} />
        <text x={m.x} y={m.y} textAnchor="middle" dominantBaseline="central"
          fontSize={dimFs} fontWeight={s.open ? 700 : 600} fill={s.open ? ACCENT : TXT_C}
          fontFamily="system-ui,sans-serif">{s.label}</text>
      </g>
    )
  })
  return <g key={`dim-${wall.side}`}>{parts}</g>
}

// One floor's SVG plan. mode 'outline' draws ONLY the footprint + overall
// dimensions (clean, no clutter); mode 'detail' draws the openings + interior
// features WITH their own opening/gap dimension chains — so the two plans
// never overlap on one drawing.
function FloorPlanDrawing({ fd, shape, mode }: { fd: FloorData; shape: ReturnType<typeof getShapePoints>; mode: 'outline' | 'detail' }) {
  const path = pointsToPath(shape.points)
  const W = shape.width, H = shape.height
  const scale = Math.max(W, H)
  const wallW = scale * 0.03
  const fs = scale * 0.05
  const sw = scale * 0.005
  const wallList = buildWalls(shape)
  const feats = fd.interiorFeatures
  const dims = mode === 'outline' ? getDimAnnotations(fd.layout, fd.mirrored, fd.outline, shape) : []

  // Roof box (flat 3rd floor bump-out) sits ABOVE the rear wall at negative y —
  // expand the viewBox upward so it isn't clipped.
  const ghost = fd.ghost ?? null
  let [vx, vy, vw, vh] = shape.viewBox.split(' ').map(Number)
  const topY = ghost ? Math.min(vy, ghost.minY - shape.pad * 0.5) : vy
  vh = vh + (vy - topY); vy = topY
  // Detail plan carries dimension chains OUTSIDE every wall — widen the viewBox
  // so those chips/labels aren't clipped.
  if (mode === 'detail') {
    const m = scale * 0.2
    vx -= m; vy -= m; vw += m * 2; vh += m * 2
  }
  const viewBox = `${vx} ${vy} ${vw} ${vh}`

  return (
    <svg viewBox={viewBox} preserveAspectRatio="xMidYMid meet" xmlns="http://www.w3.org/2000/svg"
      className="print-plan-svg">
      {ghost && <>
        <path d={ghost.path} fill="#94A3B8" opacity={0.14} />
        <path d={ghost.path} fill="none" stroke="#94A3B8" strokeWidth={wallW*0.6} strokeDasharray={`${scale*0.02} ${scale*0.013}`} opacity={0.8} />
        <text x={ghost.labelX} y={ghost.labelY} textAnchor="middle" dominantBaseline="central"
          fontSize={fs*0.6} fill="#64748B" letterSpacing="0.08em" fontFamily="system-ui,sans-serif">ROOF</text>
      </>}
      <path d={path} fill={FILL_C} stroke="none" />
      <path d={path} fill="none" stroke={WALL_C} strokeWidth={wallW} strokeLinejoin="miter" />

      {mode === 'detail' && <>
        {/* Chimneys */}
        {feats.chimneys.map(ch => {
          const cx = ch.xPct * W, cy = ch.yPct * H
          const hw = ftInToInches(ch.thickness) / 2, hl = ftInToInches(ch.length) / 2
          return <rect key={ch.id} x={cx-hw} y={cy-hl} width={hw*2} height={hl*2} fill={CHIMNEY_C} opacity={0.88} />
        })}
        {/* Vestibule */}
        {feats.vestibule && (() => {
          const v = feats.vestibule!
          const wIn = ftInToInches(v.width), dIn = ftInToInches(v.depth)
          const side = v.side ?? 'left'
          const inset = wallW / 2
          const vestW = wallW * 0.85
          const vTop  = H - dIn
          const sideX = side === 'left' ? wIn : W - wIn
          return (
            <g key="vest">
              <rect x={side==='left'?inset:sideX} y={vTop}
                width={side==='left'?sideX-inset:(W-inset)-sideX} height={H-vTop-inset}
                fill="#FEF3E2" opacity={0.8} />
              <line x1={side==='left'?inset:sideX} y1={vTop}
                x2={side==='left'?sideX:W-inset} y2={vTop} stroke="#3E7C77" strokeWidth={vestW} strokeLinecap="butt" />
              <line x1={sideX} y1={vTop} x2={sideX} y2={H-inset} stroke="#3E7C77" strokeWidth={vestW} strokeLinecap="butt" />
            </g>
          )
        })()}
        {/* Staircases */}
        {(feats.staircases ?? []).map(sc => {
          const cx = sc.xPct * W, cy = sc.yPct * H
          const hw = ftInToInches(sc.width) / 2, hl = ftInToInches(sc.length) / 2
          return (
            <g key={sc.id} transform={`translate(${cx} ${cy}) rotate(${sc.rotation})`}>
              <rect x={-hw} y={-hl} width={hw*2} height={hl*2} fill="#3A5FA3" opacity={0.18} stroke="#3A5FA3" strokeWidth={wallW*0.5} />
            </g>
          )
        })}
        {/* Partitions */}
        {(feats.partitions ?? []).map(p => {
          const cx = p.xPct * W, cy = p.yPct * H
          const half = ftInToInches(p.length) / 2
          const x1 = p.orientation === 'h' ? cx - half : cx
          const x2 = p.orientation === 'h' ? cx + half : cx
          const y1 = p.orientation === 'h' ? cy : cy - half
          const y2 = p.orientation === 'h' ? cy : cy + half
          return <line key={p.id} x1={x1} y1={y1} x2={x2} y2={y2} stroke={WALL_C} strokeWidth={wallW*0.7} strokeLinecap="round" />
        })}
        {/* Opening symbols */}
        {wallList.filter(w => fd.openings.some(o => o.wall === w.side)).map(w => renderWallStatic(w, fd.openings, wallW))}
        {/* Opening + gap dimension chains, drawn OUTSIDE each wall */}
        {wallList.filter(w => fd.openings.some(o => o.wall === w.side)).map(w => renderWallDims(w, fd.openings, scale, sw))}
      </>}

      {mode === 'outline' && dims.map(a => {
        const dimFs = fs * 0.72
        const chipW = a.label.length * dimFs * 0.62 + dimFs * 1.0
        const chipH = dimFs * 1.5
        return (
          <g key={a.key}>
            <line x1={a.lx1} y1={a.ly1} x2={a.lx2} y2={a.ly2}
              stroke={DIM_C} strokeWidth={sw} strokeDasharray={`${scale*0.018} ${scale*0.011}`} />
            {a.axis === 'h' ? (
              <>
                <line x1={a.lx1} y1={a.ly1 - scale*0.018} x2={a.lx1} y2={a.ly1 + scale*0.018} stroke={DIM_C} strokeWidth={sw} />
                <line x1={a.lx2} y1={a.ly2 - scale*0.018} x2={a.lx2} y2={a.ly2 + scale*0.018} stroke={DIM_C} strokeWidth={sw} />
              </>
            ) : (
              <>
                <line x1={a.lx1 - scale*0.018} y1={a.ly1} x2={a.lx1 + scale*0.018} y2={a.ly1} stroke={DIM_C} strokeWidth={sw} />
                <line x1={a.lx2 - scale*0.018} y1={a.ly2} x2={a.lx2 + scale*0.018} y2={a.ly2} stroke={DIM_C} strokeWidth={sw} />
              </>
            )}
            <rect x={a.svgX - chipW/2} y={a.svgY - chipH/2} width={chipW} height={chipH} rx={chipH/2}
              fill="white" stroke={DIM_C} strokeWidth={sw} />
            <text x={a.svgX} y={a.svgY} textAnchor="middle" dominantBaseline="central"
              fontSize={dimFs} fontWeight="700" fill={TXT_C} fontFamily="system-ui,sans-serif">{a.label}</text>
          </g>
        )
      })}

      <text x={W/2} y={-shape.pad*0.72} textAnchor="middle" fontSize={scale*0.045} fill="#94A3B8" letterSpacing="0.1em">REAR WALL</text>
      <text x={W/2} y={H+shape.pad*0.92} textAnchor="middle" fontSize={scale*0.045} fill="#94A3B8" letterSpacing="0.1em">FRONT · STREET</text>
    </svg>
  )
}

function FloorPrint({ survey, floorKey }: { survey: Survey; floorKey: FloorKey }) {
  const fd = floorData(survey, floorKey)
  const shape = useMemo(() => getShapePoints(fd.layout, fd.mirrored, fd.outline), [fd.layout, fd.mirrored, fd.outline])

  const height = survey.ceilingHeights?.[floorKey]
  const gapAnns = survey.gapAnnotations?.[floorKey] ?? {}
  const gapList = Object.entries(gapAnns).filter(([, v]) => ftInToInches(v) > 0)
  const floorNotesEntries = Object.entries(survey.stepNotes ?? {})
    .filter(([k]) => k.startsWith(`${floorKey}-`))
  const floorNotes = floorNotesEntries.filter(([, v]) => v.note?.trim())

  const featureRows = floorFeatureRows(fd)
  // Every on-site photo captured for this floor — chimney/staircase photos
  // plus any step-note photos (gap crops, side-openings, partitions) — so the
  // export always shows what was actually photographed, not just the plan.
  const floorPhotos = [
    ...featureRows.flatMap(r => r.photos.map(src => ({ src, label: r.feature }))),
    ...floorNotesEntries.flatMap(([k, v]) => photoList(v).map(src => ({ src, label: `Step ${k.split('-')[1] ?? ''}`.trim() }))),
  ]

  const depthLabel = fd.outline.length

  return (
    <section className="print-page">
      <div className="print-page-head">
        <span className="print-logo-sm">Plot</span>
        <span className="print-addr-sm">{survey.address || 'Property Survey'}</span>
      </div>
      <h2 className="print-floor-title">
        {FLOOR_LABEL[floorKey]}
        {height && <span className="print-floor-ceil"> · Floor-to-floor {ftInLabel(height)}</span>}
      </h2>
      {floorKey === 'f3' && survey.thirdFloorFootprint === 'flat' && (
        <p className="print-line" style={{ marginTop: 0 }}>
          Flat footprint — the rear bump-out stops at the 2nd floor (shown as roof).
        </p>
      )}

      {/* ── Per-floor snapshot ── */}
      <table className="print-opening-table">
        <tbody>
          <tr><td className="print-feature-label">Footprint</td><td>{ftInLabel(fd.outline.width)} wide × {ftInLabel(depthLabel)} deep</td></tr>
          <tr><td className="print-feature-label">Floor area</td><td>{floorAreaSqft(survey, floorKey).toLocaleString()} sq ft</td></tr>
          <tr><td className="print-feature-label">Floor-to-floor height</td><td>{height ? ftInLabel(height) : '—'}</td></tr>
          <tr><td className="print-feature-label">Openings</td><td>{fd.openings.length || '—'}</td></tr>
          <tr><td className="print-feature-label">Interior features</td><td>{featureRows.length || '—'}</td></tr>
        </tbody>
      </table>

      {/* ── Plan 1 — outline + overall dimensions only ── */}
      <h3 className="print-section-label">Outline &amp; dimensions</h3>
      <FloorPlanDrawing fd={fd} shape={shape} mode="outline" />

      {/* ── Plan 2 — openings + interior features (measurements in tables below) ── */}
      <h3 className="print-section-label">Openings &amp; features</h3>
      <FloorPlanDrawing fd={fd} shape={shape} mode="detail" />

      {/* ── Opening schedule ── */}
      {fd.openings.length > 0 && (
        <>
          <h3 className="print-section-label">Openings</h3>
          <table className="print-opening-table">
            <thead><tr><th>Wall</th><th>Type</th><th>Width</th><th>Height</th><th>From corner</th><th>Detail</th></tr></thead>
            <tbody>
              {fd.openings.map(o => (
                <tr key={o.id}>
                  <td style={{ textTransform: 'capitalize' }}>{o.wall.replace('-', ' ')}</td>
                  <td style={{ textTransform: 'capitalize' }}>{o.type}</td>
                  <td>{ftInLabel(o.width)}</td>
                  <td>{openingHeightLabel(o)}</td>
                  <td>{ftInLabel(o.offsetFromEdge)}</td>
                  <td>{doorDetailLabel(o)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}

      {/* ── Measured wall gaps ── */}
      {gapList.length > 0 && (
        <p className="print-line">
          <span className="print-feature-label">Measured gaps: </span>
          {gapList.map(([k, v], i) => (
            <span key={k}>{i > 0 ? ' · ' : ''}{k.split(':')[0]} {ftInLabel(v)}</span>
          ))}
        </p>
      )}

      {/* ── Interior features — measurements + gap annotations, one row each ── */}
      {featureRows.length > 0 && (
        <>
          <h3 className="print-section-label">Interior features</h3>
          <table className="print-opening-table">
            <thead><tr><th>Feature</th><th>Measurement</th><th>Gap / detail</th></tr></thead>
            <tbody>
              {featureRows.map((r, i) => (
                <tr key={i}>
                  <td>{r.feature}</td>
                  <td>{r.measurement}</td>
                  <td>{r.detail || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}

      {/* ── Floor notes ── */}
      {floorNotes.length > 0 && (
        <p className="print-line">
          <span className="print-feature-label">Notes: </span>
          {floorNotes.map(([, v]) => v.note).join(' · ')}
        </p>
      )}

      {/* ── Photos captured on this floor (chimney/staircase/step photos) ── */}
      {floorPhotos.length > 0 && (
        <>
          <h3 className="print-section-label">Photos</h3>
          <div className="print-photo-grid">
            {floorPhotos.map((p, i) => (
              <figure key={i} className="print-photo">
                <img src={p.src} alt={p.label} />
                <figcaption>{p.label}</figcaption>
              </figure>
            ))}
          </div>
        </>
      )}
    </section>
  )
}

// Short human label for a stepNotes key like "f2-9" → "2nd Floor · Partitions".
const STEP_NAME: Record<string, string> = {
  '6': 'Side openings', '7': 'Chimney', '8': 'Staircase', '9': 'Partitions', '10': 'Height',
}
function stepNoteLabel(key: string): string {
  const [floor, step] = key.split('-')
  const fl = FLOOR_LABEL[floor as FloorKey] ?? floor
  const st = STEP_NAME[step] ?? `Step ${step}`
  return `${fl} · ${st}`
}

// Final page — a complete, everything-in-one-place detail dump: every site
// photo, and every free-text note/comment captured anywhere in the survey.
function AppendixPage({ survey }: { survey: Survey }) {
  // Older surveys may still carry named exterior-photo slots; fold them in
  // alongside the current bulk site-photo list so nothing already saved is lost.
  const legacyPhotos = Object.values(survey.exteriorPhotos ?? {}).filter((p): p is string => !!p)
  const photos = [...legacyPhotos, ...(survey.attachments ?? [])]

  // Consolidate every note the surveyor typed anywhere, labeled by where.
  const stepNotes = Object.entries(survey.stepNotes ?? {})
    .filter(([, v]) => v.note?.trim())
    .map(([k, v]) => ({ label: stepNoteLabel(k), note: v.note.trim() }))
  const allComments = [
    ...stepNotes,
    ...(survey.finalComments?.trim() ? [{ label: 'Further comments', note: survey.finalComments.trim() }] : []),
    ...(survey.notes?.trim() && survey.notes !== survey.finalComments ? [{ label: 'General notes', note: survey.notes.trim() }] : []),
  ]

  if (!photos.length && !allComments.length) return null

  return (
    <section className="print-page">
      <div className="print-page-head">
        <span className="print-logo-sm">Plot</span>
        <span className="print-addr-sm">{survey.address || 'Property Survey'}</span>
      </div>
      <h2 className="print-floor-title">Complete Survey Detail</h2>

      {allComments.length > 0 && (
        <>
          <h3 className="print-section-label">All notes &amp; comments</h3>
          <table className="print-opening-table">
            <thead><tr><th>Where</th><th>Note</th></tr></thead>
            <tbody>
              {allComments.map((c, i) => (
                <tr key={i}><td className="print-feature-label" style={{ whiteSpace: 'nowrap' }}>{c.label}</td><td>{c.note}</td></tr>
              ))}
            </tbody>
          </table>
        </>
      )}

      {photos.length > 0 && (
        <>
          <h3 className="print-section-label">Site photos</h3>
          <div className="print-photo-grid">
            {photos.map((src, i) => (
              <figure key={i} className="print-photo">
                <img src={src} alt={`Site photo ${i + 1}`} />
              </figure>
            ))}
          </div>
        </>
      )}
    </section>
  )
}

function SummaryPage({ survey }: { survey: Survey }) {
  const areas = floorAreas(survey)
  const today = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })
  const ceil = (k: FloorKey) => { const c = survey.ceilingHeights?.[k]; return c ? ftInLabel(c) : '—' }

  return (
    <section className="print-page">
      <div className="print-page-head">
        <span className="print-logo-sm">Plot</span>
        <span className="print-addr-sm">{survey.address || 'Property Survey'}</span>
      </div>
      <h2 className="print-floor-title">Measurement Summary</h2>

      <table className="print-opening-table">
        <tbody>
          <tr><td className="print-feature-label">Surveyor</td><td>{survey.surveyorName || '—'}</td></tr>
          <tr><td className="print-feature-label">Address</td><td>{survey.address || '—'}</td></tr>
          <tr><td className="print-feature-label">Date</td><td>{today}</td></tr>
          <tr><td className="print-feature-label">Layout</td><td style={{ textTransform: 'capitalize' }}>{survey.layout.replace('-', ' ')}{survey.mirrored ? ' (mirrored)' : ''}</td></tr>
          <tr><td className="print-feature-label">Basement</td><td>{basementLabel(survey)}</td></tr>
          <tr><td className="print-feature-label">Transom windows</td><td>{transomSummary(survey)}</td></tr>
          {survey.floorCount === 3 && (
            <tr><td className="print-feature-label">3rd-floor footprint</td>
              <td>{survey.thirdFloorFootprint === 'flat' ? 'Flat (bump-out ends at 2nd)' : 'Same as 2nd floor'}</td></tr>
          )}
        </tbody>
      </table>

      <h3 className="print-section-label">Square footage</h3>
      <table className="print-opening-table">
        <thead><tr><th>Floor</th><th>Area (sq ft)</th><th>Floor-to-floor height</th></tr></thead>
        <tbody>
          {areas.map(a => (
            <tr key={a.key}><td>{a.label}</td><td>{a.sqft.toLocaleString()}</td><td>{ceil(a.key)}</td></tr>
          ))}
          <tr><td style={{ fontWeight: 700 }}>Total</td><td style={{ fontWeight: 700 }}>{totalSqft(survey).toLocaleString()}</td><td /></tr>
        </tbody>
      </table>

      <h3 className="print-section-label">Key dimensions</h3>
      <p className="print-line">
        Overall footprint: {ftInLabel(survey.outline.width)} wide × {ftInLabel(survey.outline.length)} deep
      </p>
    </section>
  )
}

export function PrintAllFloors({ survey }: { survey: Survey }) {
  const keys = floorKeysFor(survey)

  return (
    <div className="print-view">
      <SummaryPage survey={survey} />
      {keys.map(k => <FloorPrint key={k} survey={survey} floorKey={k} />)}
      <AppendixPage survey={survey} />
    </div>
  )
}
