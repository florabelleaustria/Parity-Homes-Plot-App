import type { Survey, FloorKey, FloorData, Opening, FtIn } from '@/types/survey'
import { floorData, floorKeysFor, FLOOR_LABEL, ftInToInches, ftInLabel, inchesToFtIn, photoList, HEIGHT_MODE_LABEL, chimneyGapNames } from '@/types/survey'
import { getShapePoints } from '@/lib/geometry'

// Pure measurement helpers shared by the PDF/print view and the Excel export.
// (No heavy deps here, so the print path doesn't pull in the spreadsheet lib.)

/** Shoelace area of a floor's footprint, in square feet (rounded to 1 dp). */
export function floorAreaSqft(survey: Survey, key: FloorKey): number {
  const fd = floorData(survey, key)
  const { points } = getShapePoints(fd.layout, fd.mirrored, fd.outline)
  let a = 0
  for (let i = 0; i < points.length; i++) {
    const j = (i + 1) % points.length
    a += points[i].x * points[j].y - points[j].x * points[i].y
  }
  const sqIn = Math.abs(a) / 2
  return Math.round((sqIn / 144) * 10) / 10
}

export interface FloorAreaRow { key: FloorKey; label: string; sqft: number }

export function floorAreas(survey: Survey): FloorAreaRow[] {
  return floorKeysFor(survey).map(key => ({ key, label: FLOOR_LABEL[key], sqft: floorAreaSqft(survey, key) }))
}

export function totalSqft(survey: Survey): number {
  return Math.round(floorAreas(survey).reduce((s, f) => s + f.sqft, 0) * 10) / 10
}

/** Opening clear height = header − sill (doors have sill 0). */
export function openingHeightLabel(o: Opening): string {
  const h = ftInToInches(o.headerHeight) - ftInToInches(o.sillHeight)
  return h > 0 ? ftInLabel(inchesToFtIn(h)) : '—'
}

export function doorDetailLabel(o: Opening): string {
  if (o.type !== 'door') return ''
  return `hinge ${o.hingeRight ? 'right' : 'left'}, swings ${o.swingOut ? 'out' : 'in'}`
}

export function transomSummary(survey: Survey): string {
  const t = survey.transoms ?? {}
  const dims = survey.transomDims ?? {}
  const parts: string[] = []
  const add = (key: 'frontDoor' | 'vestibuleDoor' | 'rearDoor', name: string) => {
    if (!t[key]) return
    const d = dims[key]
    parts.push(d ? `${name} (${ftInLabel(d.width)} × ${ftInLabel(d.height)})` : name)
  }
  add('frontDoor', 'front door')
  add('vestibuleDoor', 'vestibule door')
  add('rearDoor', 'rear door')
  return parts.length ? parts.join(', ') : 'none'
}

/** A floor's height with how it was measured, e.g. `9' 2" (floor to ceiling)`. */
export function heightLabel(survey: Survey, key: FloorKey): string {
  const mode = survey.heightModes?.[key] ?? 'floor-to-floor'
  if (mode === 'no-flooring') {
    const note = survey.heightNotes?.[key]?.trim()
    return note ? `Not applicable — ${note}` : 'Not applicable (unmeasurable)'
  }
  const h = survey.ceilingHeights?.[key]
  if (!h || ftInToInches(h) <= 0) return '—'
  return `${ftInLabel(h)} (${HEIGHT_MODE_LABEL[mode].toLowerCase()})`
}

/** Human name for a plan wall ('step-N' = the Nth connector wall of the bump-out). */
export function wallName(side: string): string {
  if (side.startsWith('step-')) return `Bump-out wall ${Number(side.slice(5)) + 1}`
  return `${side.charAt(0).toUpperCase()}${side.slice(1)} wall`
}

export function rearWallSummary(survey: Survey): string {
  if (survey.rearWallStable === undefined) return '—'
  if (survey.rearWallStable) return 'Structurally stable, keep as is'
  const walls = survey.rebuildWalls ?? []
  return walls.length ? `Rebuild: ${walls.map(wallName).join(', ')}` : 'Rebuild (walls not marked)'
}

export function basementLabel(survey: Survey): string {
  if (!survey.hasBasement) return 'None'
  if (survey.basementType === 'english') return 'English'
  if (survey.basementType === 'standard') return 'Standard'
  return 'Yes'
}

/** One row of a floor's interior-features table — shared by the PDF and the
 *  Excel export so both always show the same detail (measurements + gap
 *  annotations + which photo, if any, was captured for it). */
export interface FeatureRow {
  feature: string
  measurement: string
  detail: string
  photos: string[]
}

function gapDetail(gapAbove?: FtIn, gapBelow?: FtIn, names: [string, string] = ['Gap above', 'Gap below']): string {
  const parts: string[] = []
  if (gapAbove && ftInToInches(gapAbove) > 0) parts.push(`${names[0].toLowerCase()} ${ftInLabel(gapAbove)}`)
  if (gapBelow && ftInToInches(gapBelow) > 0) parts.push(`${names[1].toLowerCase()} ${ftInLabel(gapBelow)}`)
  return parts.join(', ')
}

export function floorFeatureRows(fd: FloorData): FeatureRow[] {
  const feat = fd.interiorFeatures
  const rows: FeatureRow[] = []

  if (feat.vestibule) {
    rows.push({
      feature: 'Vestibule',
      measurement: `${ftInLabel(feat.vestibule.width)} wide × ${ftInLabel(feat.vestibule.depth)} deep`,
      detail: `${feat.vestibule.side ?? 'left'} corner`,
      photos: [],
    })
  }

  const chimneys = feat.chimneys ?? []
  chimneys.forEach((c, i) => rows.push({
    feature: chimneys.length > 1 ? `Chimney ${i + 1}` : 'Chimney',
    measurement: `length ${ftInLabel(c.length)} × thickness ${ftInLabel(c.thickness)}`,
    detail: [c.action === 'demolish' ? 'Demolish' : c.action === 'retain' ? 'Retain' : '', gapDetail(c.gapAbove, c.gapBelow, chimneyGapNames(c.rotation))].filter(Boolean).join(' · '),
    photos: photoList(c),
  }))

  const staircases = feat.staircases ?? []
  staircases.forEach((s, i) => {
    const measurement = s.type === 'l-shaped'
      ? `${ftInLabel(s.width)} wide, legs ${ftInLabel(s.length)} × ${ftInLabel(s.length2 ?? s.length)}`
      : `${ftInLabel(s.width)} wide × ${ftInLabel(s.length)} long`
    rows.push({
      feature: `Staircase${staircases.length > 1 ? ` ${i + 1}` : ''} (${s.type})`,
      measurement,
      detail: gapDetail(s.gapAbove, s.gapBelow),
      photos: photoList(s),
    })
  })

  const partitions = feat.partitions ?? []
  partitions.forEach((p, i) => rows.push({
    feature: `Partition ${i + 1}`,
    measurement: ftInLabel(p.length),
    detail: p.orientation === 'h' ? 'horizontal' : 'vertical',
    photos: [],
  }))

  return rows
}
