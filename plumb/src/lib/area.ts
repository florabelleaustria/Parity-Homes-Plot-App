import type { Survey, FloorKey, Opening } from '@/types/survey'
import { floorData, floorKeysFor, FLOOR_LABEL, ftInToInches, ftInLabel, inchesToFtIn } from '@/types/survey'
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

export function basementLabel(survey: Survey): string {
  if (!survey.hasBasement) return 'None'
  if (survey.basementType === 'english') return 'English'
  if (survey.basementType === 'standard') return 'Standard'
  return 'Yes'
}
