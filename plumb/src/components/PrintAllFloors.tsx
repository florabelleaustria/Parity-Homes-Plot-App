import { useMemo } from 'react'
import type { Survey, FloorKey, FloorData, Opening } from '@/types/survey'
import { FLOOR_LABEL, floorData, floorKeysFor, ftInToInches, ftInLabel, photoList } from '@/types/survey'
import { getShapePoints, pointsToPath, getDimAnnotations } from '@/lib/geometry'
import { buildWalls, type WallSeg } from '@/lib/planUtils'
import { DoorSVG, WindowSVG } from '@/components/FloorPlanSVG'
import { floorAreas, totalSqft, floorAreaSqft, openingHeightLabel, doorDetailLabel, transomSummary, basementLabel, floorFeatureRows } from '@/lib/area'

const WALL_C  = '#2C3E50'
const FILL_C  = '#F7F2E8'
const DIM_C   = '#94A3B8'
const TXT_C   = '#475569'
const ACCENT  = '#0E8C87'
const CHIMNEY_C = '#6B5E52'

// Opening symbols for the detail plan — the SAME door/window symbols the live
// survey drawing uses (DoorSVG leaf+arc, WindowSVG frame box + glass line), so
// the PDF plan reads exactly like what the surveyor saw on-site.
function renderWallSymbols(wall: WallSeg, openings: Opening[], wallW: number) {
  const { x1, y1, ux, uy, nx, ny, len, sweep } = wall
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
    if (op.type === 'door') {
      parts.push(<DoorSVG key={`d${i}`} hx={hx} hy={hy} ux={ux} uy={uy} nx={nx} ny={ny} w={w} sweep={sweep} hingeRight={op.hingeRight} swingOut={op.swingOut} />)
    } else {
      parts.push(<WindowSVG key={`w${i}`} hx={hx} hy={hy} ux={ux} uy={uy} nx={nx} ny={ny} w={w} wallW={wallW} />)
    }
    pos = start + w
  })
  if (pos < len - 0.01) parts.push(<line key="tail" x1={x1 + ux * pos} y1={y1 + uy * pos} x2={x1 + ux * len} y2={y1 + uy * len} stroke={WALL_C} strokeWidth={wallW} strokeLinecap="butt" />)
  return <g key={`wall-${wall.side}`}>{parts}</g>
}

// Inches → ft'in" for gap labels computed off the plan (1 svg unit = 1 inch).
function inchesLabel(inches: number): string {
  const ft = Math.floor(inches / 12)
  const inn = Math.round(inches - ft * 12)
  if (inn === 12) return `${ft + 1}'`
  return inn ? `${ft}'${inn}"` : `${ft}'`
}

interface DimSeg { a: number; b: number; label: string; open: boolean; m: number; tier: number }

// Lay out a wall's opening + gap dimension chain into non-overlapping TIERS:
// each opening's width and every gap becomes a chip at its segment midpoint,
// but any chip that would collide with an already-placed one on the same tier
// is pushed to the next tier further out (with a leader line back to the wall).
// Returns the placed segments + the max tier used (for viewBox sizing).
function layoutWallDims(wall: WallSeg, openings: Opening[], dimFs: number): { segs: DimSeg[]; maxTier: number } {
  const { ux, len } = wall
  const ops = openings.filter(o => o.wall === wall.side && ftInToInches(o.offsetFromEdge) >= 0)
    .sort((a, b) => ftInToInches(a.offsetFromEdge) - ftInToInches(b.offsetFromEdge))
  if (!ops.length) return { segs: [], maxTier: 0 }

  const raw: { a: number; b: number; label: string; open: boolean }[] = []
  let cursor = 0
  ops.forEach(op => {
    const s = Math.min(ftInToInches(op.offsetFromEdge), len)
    const w = Math.min(Math.max(ftInToInches(op.width), 6), len - s)
    if (s > cursor + 0.5) raw.push({ a: cursor, b: s, label: inchesLabel(s - cursor), open: false })
    raw.push({ a: s, b: s + w, label: ftInLabel(op.width), open: true })
    cursor = s + w
  })
  if (cursor < len - 0.5) raw.push({ a: cursor, b: len, label: inchesLabel(len - cursor), open: false })

  const horizontal = Math.abs(ux) > 0.5
  const chipH = dimFs * 1.5
  const pad = dimFs * 0.5
  // Chip extent measured ALONG the wall axis (width for horizontal walls, the
  // fixed chip height for vertical walls).
  const along = (label: string) => horizontal ? (label.length * dimFs * 0.62 + dimFs * 0.9) : chipH

  const tierEnd: number[] = []   // furthest along-axis position occupied, per tier
  let maxTier = 0
  const segs: DimSeg[] = raw.map(s => {
    const m = (s.a + s.b) / 2
    const half = along(s.label) / 2
    let tier = 0
    while (tier < tierEnd.length && m - half < tierEnd[tier] + pad) tier++
    tierEnd[tier] = m + half
    if (tier > maxTier) maxTier = tier
    return { ...s, m, tier }
  })
  return { segs, maxTier }
}

// Render a pre-laid-out dimension chain outside the wall.
function renderWallDims(wall: WallSeg, layout: { segs: DimSeg[] }, scale: number, sw: number, dimFs: number) {
  const { x1, y1, ux, uy, nx, ny, len } = wall
  const { segs } = layout
  if (!segs.length) return null

  const baseOff = scale * 0.085
  const chipH = dimFs * 1.5
  const tierGap = chipH * 1.15
  const tick = scale * 0.014
  // Outward = away from the centroid (nx,ny point inward, so negate).
  const ox = -nx, oy = -ny
  const pt = (d: number, off: number) => ({ x: x1 + ux * d + ox * off, y: y1 + uy * d + oy * off })

  const parts: React.ReactNode[] = []
  const A = pt(0, baseOff), B = pt(len, baseOff)
  parts.push(<line key="ext" x1={A.x} y1={A.y} x2={B.x} y2={B.y} stroke={DIM_C} strokeWidth={sw} />)
  const bounds = new Set<number>([0, len])
  segs.forEach(s => { bounds.add(s.a); bounds.add(s.b) })
  ;[...bounds].forEach((d, i) => {
    const p = pt(d, baseOff)
    parts.push(<line key={`t${i}`} x1={p.x - nx * tick} y1={p.y - ny * tick} x2={p.x + nx * tick} y2={p.y + ny * tick} stroke={DIM_C} strokeWidth={sw} />)
  })
  segs.forEach((s, i) => {
    const off = baseOff + s.tier * tierGap
    const c = pt(s.m, off)
    const chipW = s.label.length * dimFs * 0.62 + dimFs * 0.9
    // Leader from the base dim line out to a raised chip.
    if (s.tier > 0) {
      const from = pt(s.m, baseOff)
      const to = pt(s.m, off - chipH / 2)
      parts.push(<line key={`l${i}`} x1={from.x} y1={from.y} x2={to.x} y2={to.y} stroke={DIM_C} strokeWidth={sw * 0.8} strokeDasharray={`${scale * 0.012} ${scale * 0.008}`} />)
    }
    parts.push(
      <g key={`s${i}`}>
        <rect x={c.x - chipW / 2} y={c.y - chipH / 2} width={chipW} height={chipH} rx={chipH / 2}
          fill="white" stroke={s.open ? ACCENT : DIM_C} strokeWidth={sw} />
        <text x={c.x} y={c.y} textAnchor="middle" dominantBaseline="central"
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

  // Detail plan: pre-lay-out each opening wall's dimension chain into tiers so
  // labels never overlap, and measure how far out the tiers reach.
  const dimFs = scale * 0.036
  const dimLayouts = mode === 'detail'
    ? wallList.filter(w => fd.openings.some(o => o.wall === w.side))
        .map(w => ({ wall: w, layout: layoutWallDims(w, fd.openings, dimFs) }))
    : []
  const maxTier = dimLayouts.reduce((mx, d) => Math.max(mx, d.layout.maxTier), 0)

  // Roof box (flat 3rd floor bump-out) sits ABOVE the rear wall at negative y —
  // expand the viewBox upward so it isn't clipped.
  const ghost = fd.ghost ?? null
  let [vx, vy, vw, vh] = shape.viewBox.split(' ').map(Number)
  const topY = ghost ? Math.min(vy, ghost.minY - shape.pad * 0.5) : vy
  vh = vh + (vy - topY); vy = topY
  // Detail plan carries tiered dimension chains OUTSIDE every wall — widen the
  // viewBox by exactly how far the outermost tier reaches so nothing clips.
  if (mode === 'detail') {
    const chipH = dimFs * 1.5
    const m = scale * 0.085 + maxTier * (chipH * 1.15) + chipH + scale * 0.03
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
        {/* Opening symbols — same door/window symbols as the live survey plan */}
        {dimLayouts.map(({ wall }) => renderWallSymbols(wall, fd.openings, wallW))}
        {/* Opening + gap dimension chains, tiered OUTSIDE each wall (no overlap) */}
        {dimLayouts.map(({ wall, layout }) => renderWallDims(wall, layout, scale, sw, dimFs))}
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
