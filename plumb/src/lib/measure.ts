import * as XLSX from 'xlsx'
import type { Survey } from '@/types/survey'
import { floorData, floorKeysFor, FLOOR_LABEL, ftInToInches, ftInLabel } from '@/types/survey'
import { floorAreas, totalSqft, openingHeightLabel, doorDetailLabel, transomSummary, basementLabel } from '@/lib/area'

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
  ]
  if (survey.floorCount === 3) {
    summary.push(['3rd-floor footprint', survey.thirdFloorFootprint === 'flat' ? 'Flat (front block)' : 'Same as 2nd floor'])
    if (survey.thirdFloorFootprint === 'flat') summary.push(['Rooftop deck', survey.thirdFloorRoofDeck ? 'Yes' : 'No'])
  }
  summary.push([])
  summary.push(['Floor', 'Area (sq ft)', 'Ceiling height'])
  for (const a of areas) {
    const ch = survey.ceilingHeights?.[a.key]
    summary.push([a.label, a.sqft, ch ? ftInLabel(ch) : '—'])
  }
  summary.push(['Total', totalSqft(survey)])
  const ws1 = XLSX.utils.aoa_to_sheet(summary)
  ws1['!cols'] = [{ wch: 20 }, { wch: 16 }, { wch: 16 }]
  XLSX.utils.book_append_sheet(wb, ws1, 'Summary')

  // ── Measurements sheet (all openings, every floor) ──
  const rows: (string | number)[][] = [
    ['Floor', 'Wall', 'Type', 'Width', 'Width (in)', 'Height', 'From corner (in)', 'Detail'],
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
        ftInToInches(o.offsetFromEdge),
        doorDetailLabel(o),
      ])
    }
  }
  const ws2 = XLSX.utils.aoa_to_sheet(rows)
  ws2['!cols'] = [{ wch: 10 }, { wch: 10 }, { wch: 8 }, { wch: 9 }, { wch: 10 }, { wch: 9 }, { wch: 15 }, { wch: 24 }]
  XLSX.utils.book_append_sheet(wb, ws2, 'Measurements')

  return wb
}

/** Generate and download the survey as an .xlsx file. */
export function exportExcel(survey: Survey) {
  const wb = buildWorkbook(survey)
  const safe = (survey.address || 'survey').replace(/[^\w-]+/g, '_').slice(0, 40)
  XLSX.writeFile(wb, `Plot_${safe}.xlsx`)
}
