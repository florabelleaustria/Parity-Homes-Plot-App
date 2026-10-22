import * as XLSX from 'xlsx'
import type { Survey } from '@/types/survey'
import { floorData, floorKeysFor, FLOOR_LABEL, ftInToInches, ftInLabel } from '@/types/survey'
import { chapSpecNotes, ELEVATIONS } from '@/lib/chap'
import { floorAreas, totalSqft, openingHeightLabel, doorDetailLabel, transomSummary, rearWallSummary, heightLabel, basementLabel, floorFeatureRows } from '@/lib/area'

/** Build the .xlsx workbook: a Summary sheet + a Measurements sheet. */
export function buildWorkbook(survey: Survey): XLSX.WorkBook {
  const wb = XLSX.utils.book_new()
  const today = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })

  // ── Summary sheet ──
  const areas = floorAreas(survey)
  const summary: (string | number)[][] = [
    ['Property Survey'],
    ['Surveyor', survey.surveyorName || '—'],
    ['Address', survey.address || '—'],
    ['Date', today],
    ['Layout', `${survey.layout.replace('-', ' ')}${survey.mirrored ? ' (mirrored)' : ''}`],
    ['Basement', basementLabel(survey)],
    ['Transom windows', transomSummary(survey)],
    ['Rear wall condition', rearWallSummary(survey)],
  ]
  if (survey.floorCount === 3) {
    summary.push(['3rd-floor footprint', survey.thirdFloorFootprint === 'flat' ? 'Flat (bump-out ends at 2nd)' : 'Same as 2nd floor'])
  }
  summary.push([])
  summary.push(['Floor', 'Area (sq ft)', 'Height'])
  for (const a of areas) {
    summary.push([a.label, a.sqft, heightLabel(survey, a.key)])
  }
  summary.push(['Total', totalSqft(survey)])
  const ws1 = XLSX.utils.aoa_to_sheet(summary)
  ws1['!cols'] = [{ wch: 20 }, { wch: 16 }, { wch: 16 }]
  XLSX.utils.book_append_sheet(wb, ws1, 'Summary')

  // ── Measurements sheet (all openings, every floor) ──
  const rows: (string | number)[][] = [
    ['Floor', 'Wall', 'Type', 'Width', 'Width (in)', 'Height', 'Floor to window bottom', 'From corner (in)', 'Detail'],
  ]
  for (const key of floorKeysFor(survey)) {
    const fd = floorData(survey, key)
    for (const o of fd.openings) {
      rows.push([
        FLOOR_LABEL[key],
        o.wall.replace('-', ' '),
        o.type,
        ftInLabel(o.width),
        ftInToInches(o.width),
        openingHeightLabel(o),
        o.type === 'window' ? ftInLabel(o.sillHeight) : '',
        ftInToInches(o.offsetFromEdge),
        doorDetailLabel(o),
      ])
    }
  }
  const ws2 = XLSX.utils.aoa_to_sheet(rows)
  ws2['!cols'] = [{ wch: 10 }, { wch: 10 }, { wch: 8 }, { wch: 9 }, { wch: 10 }, { wch: 9 }, { wch: 14 }, { wch: 15 }, { wch: 24 }]
  XLSX.utils.book_append_sheet(wb, ws2, 'Measurements')

  // ── Interior Features sheet (vestibule/chimney/staircase/partitions, every
  // floor) — the same rows shown in the PDF's per-floor table, so nothing
  // recorded on-site is PDF-only. ──
  const featureRows: (string | number)[][] = [
    ['Floor', 'Feature', 'Measurement', 'Gap / detail'],
  ]
  for (const key of floorKeysFor(survey)) {
    const fd = floorData(survey, key)
    for (const r of floorFeatureRows(fd)) {
      featureRows.push([FLOOR_LABEL[key], r.feature, r.measurement, r.detail || '—'])
    }
  }
  const ws3 = XLSX.utils.aoa_to_sheet(featureRows)
  ws3['!cols'] = [{ wch: 10 }, { wch: 22 }, { wch: 26 }, { wch: 26 }]
  XLSX.utils.book_append_sheet(wb, ws3, 'Interior Features')

  // ── CHAP Site Verification sheet: the elevation spec callouts ──
  const chap = chapSpecNotes(survey.chapAnswers)
  if (chap.length) {
    const elevLabel = (k: string) => ELEVATIONS.find(e => e.key === k)?.label ?? k
    const wsC = XLSX.utils.aoa_to_sheet([
      ['Elevation', 'Element', 'Existing condition', 'Spec note'],
      ...chap.map(r => [elevLabel(r.elevation), r.element, r.existing, r.note]),
    ])
    wsC['!cols'] = [{ wch: 16 }, { wch: 22 }, { wch: 30 }, { wch: 90 }]
    XLSX.utils.book_append_sheet(wb, wsC, 'CHAP Verification')
  }

  // ── Notes sheet — measured wall gaps + every step's free-text note, every
  // floor — so nothing typed on-site gets left out of the export. ──
  const noteRows: (string | number)[][] = [
    ['Floor', 'Type', 'Note'],
  ]
  for (const key of floorKeysFor(survey)) {
    const gapAnns = survey.gapAnnotations?.[key] ?? {}
    for (const [gapKey, v] of Object.entries(gapAnns)) {
      if (ftInToInches(v) > 0) noteRows.push([FLOOR_LABEL[key], 'Measured gap', `${gapKey.split(':')[0]} — ${ftInLabel(v)}`])
    }
  }
  for (const [stepKey, note] of Object.entries(survey.stepNotes ?? {})) {
    if (!note.note?.trim()) continue
    const floorKey = stepKey.split('-')[0] as keyof typeof FLOOR_LABEL
    noteRows.push([FLOOR_LABEL[floorKey] ?? floorKey, 'Note', note.note])
  }
  if (survey.finalComments?.trim()) noteRows.push(['—', 'Further comments', survey.finalComments])
  if (noteRows.length > 1) {
    const ws4 = XLSX.utils.aoa_to_sheet(noteRows)
    ws4['!cols'] = [{ wch: 10 }, { wch: 16 }, { wch: 50 }]
    XLSX.utils.book_append_sheet(wb, ws4, 'Notes')
  }

  return wb
}

/** Generate and download the survey as an .xlsx file. */
export function exportExcel(survey: Survey) {
  const wb = buildWorkbook(survey)
  const safe = (survey.address || 'survey').replace(/[^\w-]+/g, '_').slice(0, 40)
  XLSX.writeFile(wb, `Plot_${safe}.xlsx`)
}
