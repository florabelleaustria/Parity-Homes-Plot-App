import { useMemo } from 'react'
import { chapSpecNotes, ELEVATIONS } from '@/lib/chap'
import type { Survey, FloorKey, FloorData, FtIn, Opening, OpeningDim } from '@/types/survey'
import { FLOOR_LABEL, floorData, floorKeysFor, ftInLabel, photoList, defaultOpeningDims, defaultTransomDim, inchesToFtIn, windowSillIn, wallPhotoList } from '@/types/survey'
import { upperWindowDimsFor, sideOpeningWalls, sideWallNames, sideOpeningTags, sideWallStartCorner } from '@/lib/openingPresets'
import { mapsUrl } from '@/lib/maps'
import { getShapePoints, pointsToPath, getDimAnnotations } from '@/lib/geometry'
import { buildWalls } from '@/lib/planUtils'
import { floorAreas, totalSqft, floorAreaSqft, openingHeightLabel, transomSummary, rearWallSummary, heightLabel, basementLabel, floorFeatureRows, wallName } from '@/lib/area'
import { renderWallSymbols, planWallW, WallGapStrip, VestibuleDetail, FeaturePlan, RebuildPlan } from '@/components/PrintDetails'

const WALL_C  = '#333333'
const FILL_C  = '#F7F2E8'
const DIM_C   = '#A69C90'
const TXT_C   = '#5D5852'

// Reporting rule: say each thing ONCE, in whichever form reads fastest.
// Sizes go in short tables; anything whose POSITION matters (vestibule, gaps,
// chimney, stairs, partitions, walls to rebuild) gets its own small drawing
// with the measurements on it — never both a drawing and a table of the same.

/** The floor's footprint with overall dimensions and door/window symbols. */
function OutlinePlan({ fd, shape }: { fd: FloorData; shape: ReturnType<typeof getShapePoints> }) {
  const path = pointsToPath(shape.points)
  const W = shape.width
  const scale = Math.max(W, shape.height)
  const wallW = planWallW(shape)
  const fs = scale * 0.05
  const sw = scale * 0.005
  const walls = buildWalls(shape)
  const dims = getDimAnnotations(fd.layout, fd.mirrored, fd.outline, shape)

  // Flat 3rd floor: the roof box sits above the rear wall — grow the viewBox up.
  const ghost = fd.ghost ?? null
  let [vx, vy, vw, vh] = shape.viewBox.split(' ').map(Number)
  const topY = ghost ? Math.min(vy, ghost.minY - shape.pad * 0.5) : vy
  vh = vh + (vy - topY); vy = topY

  return (
    <svg viewBox={`${vx} ${vy} ${vw} ${vh}`} preserveAspectRatio="xMidYMid meet" xmlns="http://www.w3.org/2000/svg" className="print-plan-svg">
      {ghost && <>
        <path d={ghost.path} fill="#A69C90" opacity={0.14} />
        <path d={ghost.path} fill="none" stroke="#A69C90" strokeWidth={wallW * 0.6} strokeDasharray={`${scale * 0.02} ${scale * 0.013}`} opacity={0.8} />
        <text x={ghost.labelX} y={ghost.labelY} textAnchor="middle" dominantBaseline="central"
          fontSize={fs * 0.6} fill="#7A736B" letterSpacing="0.08em" fontFamily="system-ui,sans-serif">ROOF</text>
      </>}
      <path d={path} fill={FILL_C} stroke="none" />
      <path d={path} fill="none" stroke={WALL_C} strokeWidth={wallW} strokeLinejoin="miter" />
      {walls.filter(w => fd.openings.some(o => o.wall === w.side)).map(w => renderWallSymbols(w, fd.openings, wallW))}

      {dims.map(a => {
        const dimFs = fs * 0.72
        const chipW = a.label.length * dimFs * 0.62 + dimFs * 1.0
        const chipH = dimFs * 1.5
        const t = scale * 0.018
        return (
          <g key={a.key}>
            <line x1={a.lx1} y1={a.ly1} x2={a.lx2} y2={a.ly2} stroke={DIM_C} strokeWidth={sw} strokeDasharray={`${scale * 0.018} ${scale * 0.011}`} />
            {a.axis === 'h' ? <>
              <line x1={a.lx1} y1={a.ly1 - t} x2={a.lx1} y2={a.ly1 + t} stroke={DIM_C} strokeWidth={sw} />
              <line x1={a.lx2} y1={a.ly2 - t} x2={a.lx2} y2={a.ly2 + t} stroke={DIM_C} strokeWidth={sw} />
            </> : <>
              <line x1={a.lx1 - t} y1={a.ly1} x2={a.lx1 + t} y2={a.ly1} stroke={DIM_C} strokeWidth={sw} />
              <line x1={a.lx2 - t} y1={a.ly2} x2={a.lx2 + t} y2={a.ly2} stroke={DIM_C} strokeWidth={sw} />
            </>}
            <rect x={a.svgX - chipW / 2} y={a.svgY - chipH / 2} width={chipW} height={chipH} rx={chipH / 2} fill="white" stroke={DIM_C} strokeWidth={sw} />
            <text x={a.svgX} y={a.svgY} textAnchor="middle" dominantBaseline="central"
              fontSize={dimFs} fontWeight="700" fill={TXT_C} fontFamily="system-ui,sans-serif">{a.label}</text>
          </g>
        )
      })}

      <text x={W / 2} y={vy + scale * 0.055} textAnchor="middle" fontSize={scale * 0.045} fill="#A69C90" letterSpacing="0.1em" fontFamily="system-ui,sans-serif">REAR WALL</text>
      <text x={W / 2} y={vy + vh - scale * 0.04} textAnchor="middle" fontSize={scale * 0.045} fill="#A69C90" letterSpacing="0.1em" fontFamily="system-ui,sans-serif">FRONT · STREET</text>
    </svg>
  )
}

/** Two-column label/value table — the report's one table style. */
/** One row per tapped side opening: "W1 · Rear wing side wall" → size + its gap. */
function sideOpeningRows(survey: Survey, fd: FloorData): [string, string][] {
  const items = survey.sideOpeningItems ?? []
  if (!items.length) return [['Side openings', 'None placed']]
  const walls = sideOpeningWalls(fd)
  const names = sideWallNames(walls), tags = sideOpeningTags(items, walls)
  return items.map((it, i) => {
    const prev = items.slice(0, i).filter(p => p.wall === it.wall).pop()
    const wall = walls.find(w => w.side === it.wall)
    const from = prev ? tags.get(prev.id) : `the ${wall ? sideWallStartCorner(wall) : 'corner'}`
    return [`${tags.get(it.id)} · ${names.get(it.wall) ?? 'Side wall'}`,
      `${it.type === 'door' ? 'Door' : 'Window'} ${ftInLabel(it.width)} × ${ftInLabel(it.height)} · ${ftInLabel(it.gap)} from ${from}`]
  })
}

function SpecTable({ rows }: { rows: [string, string][] }) {
  if (!rows.length) return null
  return (
    <table className="print-opening-table print-spec-table">
      <tbody>
        {rows.map(([k, v]) => <tr key={k}><td className="print-feature-label">{k}</td><td>{v}</td></tr>)}
      </tbody>
    </table>
  )
}

const sizeLabel = (w: FtIn, h: FtIn) => `${ftInLabel(w)} wide × ${ftInLabel(h)} high`
/** A window: its size plus how high it sits (bottom of window → finish floor). */
const windowLabel = (d: OpeningDim) => `${sizeLabel(d.width, d.height)} · ${ftInLabel(inchesToFtIn(windowSillIn(d)))} from floor`

/** Openings summarised per wall, e.g. "2 windows · 3' 6" wide × 4' high". */
function openingRows(openings: Opening[]): [string, string][] {
  const byWall = new Map<string, Opening[]>()
  openings.forEach(o => byWall.set(o.wall, [...(byWall.get(o.wall) ?? []), o]))
  const order = (s: string) => ['front', 'rear', 'left', 'right'].indexOf(s) + 1 || 9
  return [...byWall.entries()].sort((a, b) => order(a[0]) - order(b[0])).map(([wall, list]) => {
    const groups = new Map<string, number>()
    list.forEach(o => {
      const key = `${o.type}|${ftInLabel(o.width)} wide × ${openingHeightLabel(o)} high`
      groups.set(key, (groups.get(key) ?? 0) + 1)
    })
    const text = [...groups.entries()].map(([key, n]) => {
      const [type, size] = key.split('|')
      return `${n > 1 ? `${n} ${type}s` : type === 'door' ? 'Door' : 'Window'} · ${size}`
    }).join('; ')
    return [wallName(wall), text]
  })
}

function FloorPrint({ survey, floorKey }: { survey: Survey; floorKey: FloorKey }) {
  const fd = floorData(survey, floorKey)
  const shape = useMemo(() => getShapePoints(fd.layout, fd.mirrored, fd.outline), [fd.layout, fd.mirrored, fd.outline])
  const dims = survey.openingDims ?? defaultOpeningDims()
  const isF1 = floorKey === 'f1'
  const feats = fd.interiorFeatures
  const chimneys = feats.chimneys.filter(c => typeof c.xPct === 'number')
  const stairs = feats.staircases ?? []
  const partitions = feats.partitions ?? []
  const hasGaps = (wall: string) => Object.keys(fd.gapAnnotations ?? {}).some(k => k.startsWith(`${wall}:`))

  const floorNotesEntries = Object.entries(survey.stepNotes ?? {}).filter(([k]) => k.startsWith(`${floorKey}-`))
  const floorNotes = floorNotesEntries.filter(([, v]) => v.note?.trim())
  const floorPhotos = [
    ...(isF1 ? wallPhotoList(survey, 'front').map(src => ({ src, label: 'Front wall' })) : []),
    ...(isF1 ? wallPhotoList(survey, 'rear').map(src => ({ src, label: 'Rear wall' })) : []),
    ...(survey.floorPhotos?.[floorKey] ?? []).map(src => ({ src, label: `${FLOOR_LABEL[floorKey]}` })),
    ...floorFeatureRows(fd).flatMap(r => r.photos.map(src => ({ src, label: r.feature }))),
    ...floorNotesEntries.flatMap(([, v]) => photoList(v).map(src => ({ src, label: 'Step photo' }))),
  ]

  // Features answered "No" — one line instead of three empty sections.
  const absent = [
    !chimneys.length && feats.noChimneys ? 'chimney' : null,
    !stairs.length && feats.noStaircases ? 'staircase' : null,
    !partitions.length && feats.noPartitions ? 'partitions' : null,
  ].filter(Boolean) as string[]

  const frontTransom = survey.transoms?.frontDoor ? (survey.transomDims?.frontDoor ?? defaultTransomDim()) : null
  const rearTransom = survey.transoms?.rearDoor ? (survey.transomDims?.rearDoor ?? defaultTransomDim()) : null
  const sw = survey.sideWindow
  const showSide = isF1 && fd.layout !== 'flatback' && survey.sideOpenings !== undefined

  return (
    <section className="print-page">
      <div className="print-page-head">
        <span className="print-logo-sm">PARITY</span>
        <span className="print-addr-sm">{survey.address || 'Property Survey'}</span>
      </div>
      <h2 className="print-floor-title">{FLOOR_LABEL[floorKey]}</h2>
      <p className="print-meta">
        {ftInLabel(fd.outline.width)} wide × {ftInLabel(fd.outline.length)} deep · {floorAreaSqft(survey, floorKey).toLocaleString()} sq ft · Height {heightLabel(survey, floorKey)}
      </p>
      {floorKey === 'f3' && survey.thirdFloorFootprint === 'flat' && (
        <p className="print-line" style={{ marginTop: 2 }}>Flat footprint — the rear bump-out stops at the 2nd floor (shown as roof).</p>
      )}

      <OutlinePlan fd={fd} shape={shape} />

      {isF1 ? <>
        {/* Front wall — sizes, then the vestibule, then the window gaps (app order) */}
        <h3 className="print-section-label">Front wall</h3>
        <SpecTable rows={[
          ['Front door', sizeLabel(dims.frontDoor.width, dims.frontDoor.height)],
          ...(frontTransom ? [['Transom', sizeLabel(frontTransom.width, frontTransom.height)] as [string, string]] : []),
          ['Front windows', windowLabel(dims.frontWindow)],
        ]} />
        {feats.vestibule && (
          <div className="print-block">
            <p className="print-sub-label">Vestibule</p>
            <VestibuleDetail fd={fd} shape={shape} dims={dims} />
          </div>
        )}
        <div className="print-block">
          <p className="print-sub-label">Window gaps</p>
          <WallGapStrip fd={fd} shape={shape} wallSide="front" dims={dims} />
        </div>

        {/* Rear wall — sizes + condition, walls to rebuild, then gaps */}
        <h3 className="print-section-label">Rear wall</h3>
        <SpecTable rows={[
          ['Rear door', sizeLabel(dims.rearDoor.width, dims.rearDoor.height)],
          ...(rearTransom ? [['Transom', sizeLabel(rearTransom.width, rearTransom.height)] as [string, string]] : []),
          ['Rear windows', windowLabel(dims.rearWindow)],
          ['Condition', rearWallSummary(survey)],
        ]} />
        {survey.rearWallStable === false && (survey.rebuildWalls ?? []).length > 0 && (
          <div className="print-block">
            <p className="print-sub-label">Walls to rebuild</p>
            <RebuildPlan fd={fd} shape={shape} rebuild={survey.rebuildWalls ?? []} />
          </div>
        )}
        <div className="print-block">
          <p className="print-sub-label">Door &amp; window gaps</p>
          <WallGapStrip fd={fd} shape={shape} wallSide="rear" />
        </div>

        {showSide && <>
          <h3 className="print-section-label">Side openings</h3>
          <SpecTable rows={survey.sideOpenings && survey.sideOpeningItems ? sideOpeningRows(survey, fd) : [[
            'Side windows',
            survey.sideOpenings && sw ? `${sizeLabel(sw.width, sw.height)} · ${ftInLabel(sw.gap)} from corner` : 'None',
          ]]} />
        </>}
      </> : <>
        {/* Upper floors: just this floor's front + rear window sizes (positions
            follow the 1st floor). Basement keeps its per-wall list (it has doors). */}
        {floorKey === 'f2' || floorKey === 'f3' ? (() => {
          const win = upperWindowDimsFor(survey, floorKey)
          const has = (wall: string) => fd.openings.some(o => o.wall === wall && o.type === 'window')
          const rows: [string, string][] = [
            ...(has('front') ? [['Front windows', windowLabel(win.front)] as [string, string]] : []),
            ...(has('rear') ? [['Rear windows', windowLabel(win.rear)] as [string, string]] : []),
          ]
          return rows.length > 0 && <>
            <h3 className="print-section-label">Windows</h3>
            <SpecTable rows={rows} />
          </>
        })() : fd.openings.length > 0 && <>
          <h3 className="print-section-label">Openings</h3>
          <SpecTable rows={openingRows(fd.openings)} />
        </>}
        {(['front', 'rear'] as const).filter(hasGaps).map(w => (
          <div key={w} className="print-block">
            <p className="print-sub-label">{w === 'front' ? 'Front' : 'Rear'} wall gaps</p>
            <WallGapStrip fd={fd} shape={shape} wallSide={w} dims={dims} />
          </div>
        ))}
      </>}

      {/* Interior features — one small plan each, in app order */}
      {(chimneys.length > 0 || stairs.length > 0 || partitions.length > 0) && <>
        <h3 className="print-section-label">Interior features</h3>
        <div className="print-feature-grid">
          {chimneys.length > 0 && (
            <div className="print-block">
              <p className="print-sub-label">Existing chimney{chimneys.length > 1 ? 's' : ''} <span style={{ fontWeight: 400, color: '#7A736B' }}>· dashed red = demolish</span></p>
              <FeaturePlan fd={fd} shape={shape} kind="chimney" />
            </div>
          )}
          {stairs.length > 0 && (
            <div className="print-block">
              <p className="print-sub-label">Staircase{stairs.length > 1 ? 's' : ''}</p>
              <FeaturePlan fd={fd} shape={shape} kind="stairs" />
            </div>
          )}
          {partitions.length > 0 && (
            <div className="print-block">
              <p className="print-sub-label">Walls (partitions)</p>
              <FeaturePlan fd={fd} shape={shape} kind="partitions" />
            </div>
          )}
        </div>
      </>}
      {absent.length > 0 && (
        <p className="print-line"><span className="print-feature-label">None on this floor: </span>{absent.join(', ')}</p>
      )}

      {floorNotes.length > 0 && (
        <p className="print-line">
          <span className="print-feature-label">Notes: </span>
          {floorNotes.map(([, v]) => v.note).join(' · ')}
        </p>
      )}

      {floorPhotos.length > 0 && (
        <div className="print-block">
          <h3 className="print-section-label">Photos</h3>
          <div className="print-photo-grid">
            {floorPhotos.map((p, i) => (
              <figure key={i} className="print-photo">
                <img src={p.src} alt={p.label} />
                <figcaption>{p.label}</figcaption>
              </figure>
            ))}
          </div>
        </div>
      )}
    </section>
  )
}

// Short human label for a stepNotes key like "f2-9" → "2nd Floor · Partitions".
const STEP_NAME: Record<string, string> = {
  '4': 'Front wall', '5': 'Rear wall', '6': 'Side openings', '7': 'Chimney', '8': 'Staircase', '9': 'Partitions', '10': 'Height',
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
  // Front/rear wall photos print with the 1st floor; only an old side photo lands here.
  const legacyPhotos = [survey.exteriorPhotos?.side].filter((p): p is string => !!p)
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
        <span className="print-logo-sm">PARITY</span>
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

// CHAP Site Verification — the spec callouts for each elevation drawing,
// numbered in drawing order (top of the building down).
function ChapPage({ survey }: { survey: Survey }) {
  const specs = chapSpecNotes(survey.chapAnswers)
  if (!specs.length) return null
  return (
    <section className="print-page">
      <div className="print-page-head">
        <span className="print-logo-sm">PARITY</span>
        <span className="print-addr-sm">{survey.address || 'Property Survey'}</span>
      </div>
      <h2 className="print-floor-title">CHAP Site Verification</h2>
      {ELEVATIONS.map(({ key, label }) => {
        const rows = specs.filter(sp => sp.elevation === key)
        if (!rows.length) return null
        return (
          <div key={key}>
            <h3 className="print-section-label">{label} — spec notes</h3>
            <table className="print-opening-table">
              <thead><tr><th>#</th><th>Element</th><th>Existing condition</th><th>Spec note</th></tr></thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={i}><td>{i + 1}</td><td className="print-feature-label">{r.element}</td><td>{r.existing || '—'}</td><td>{r.note}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      })}
    </section>
  )
}

function SummaryPage({ survey }: { survey: Survey }) {
  const areas = floorAreas(survey)
  const today = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })
  const ceil = (k: FloorKey) => heightLabel(survey, k)

  return (
    <section className="print-page">
      <div className="print-page-head">
        <span className="print-logo-sm">PARITY</span>
        <span className="print-addr-sm">{survey.address || 'Property Survey'}</span>
      </div>
      <h2 className="print-floor-title">Measurement Summary</h2>

      <table className="print-opening-table">
        <tbody>
          <tr><td className="print-feature-label">Surveyor</td><td>{survey.surveyorName || '—'}</td></tr>
          <tr><td className="print-feature-label">Address</td><td>{survey.address
            ? <a href={mapsUrl(survey.address)} target="_blank" rel="noopener noreferrer" className="print-link">{survey.address}</a>
            : '—'}</td></tr>
          <tr><td className="print-feature-label">Date</td><td>{today}</td></tr>
          <tr><td className="print-feature-label">Layout</td><td style={{ textTransform: 'capitalize' }}>{survey.layout.replace('-', ' ')}{survey.mirrored ? ' (mirrored)' : ''}</td></tr>
          <tr><td className="print-feature-label">Basement</td><td>{basementLabel(survey)}</td></tr>
          <tr><td className="print-feature-label">Transom windows</td><td>{transomSummary(survey)}</td></tr>
          <tr><td className="print-feature-label">Rear wall condition</td><td>{rearWallSummary(survey)}</td></tr>
          {survey.floorCount === 3 && (
            <tr><td className="print-feature-label">3rd-floor footprint</td>
              <td>{survey.thirdFloorFootprint === 'flat' ? 'Flat (bump-out ends at 2nd)' : 'Same as 2nd floor'}</td></tr>
          )}
        </tbody>
      </table>

      <h3 className="print-section-label">Square footage</h3>
      <table className="print-opening-table">
        <thead><tr><th>Floor</th><th>Area (sq ft)</th><th>Height</th></tr></thead>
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
      <ChapPage survey={survey} />
      <AppendixPage survey={survey} />
    </div>
  )
}
