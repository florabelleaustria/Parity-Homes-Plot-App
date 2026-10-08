// CHAP Site Verification — a fixed checklist of existing-condition / proposed-
// work questions per exterior element. Answers live in `survey.chapAnswers`,
// keyed `${elementId}.material` (walls only) / `.existing` / `.proposed`
// (the chosen option — several joined by MULTI_SEP on multi-select questions),
// `${elementId}.${kind}Other` (the typed text when OTHER is chosen),
// `${elementId}.present` ('Yes' / 'No') for walls not every property has,
// plus an optional `${elementId}.extra` for the elements that ask for a number.

/** Separator for multi-select answers stored in one string. */
export const MULTI_SEP = '|'

/** Appended to every question; picking it asks the surveyor to type the answer. */
export const OTHER = 'Other'

export type ChapKind = 'material' | 'existing' | 'proposed'

export interface ChapElement {
  id: string
  label?: string                 // sub-heading (omitted when the item has one element)
  presenceQ?: string             // asked first ("Is there a side wall?"); "No" skips the rest
  showIf?: { id: string; present: 'Yes' }   // only asked when another element is present (e.g. side wall)
  multi?: boolean                // existing condition + proposed work allow several picks
  exclusive?: string[]           // multi only: picking one of these clears the others (and vice versa)
  materialQ?: string             // material question — asked after the condition (it's identified once present)
  materialFirst?: boolean        // ask material before the condition (front facade: always there)
  material?: string[]
  existingQ: string
  existing: string[]
  proposedQ: string
  proposed: string[]             // every proposed option (shown for an "Others" material)
  proposedBy?: Record<string, string[]>  // walls: the proposed work that fits each material
  extra?: { label: string; showWhen?: string }   // numeric follow-up; showWhen = a proposed option
}

export interface ChapItem { title: string; elements: ChapElement[] }

export const CHAP_ITEMS: ChapItem[] = [
  { title: 'Walls / Facades', elements: [
    { id: 'frontFacade', label: 'Front facade', multi: true, materialFirst: true,
      materialQ: 'What is the front facade material?', material: ['Brick', 'Formstone'],
      existingQ: 'What is the existing condition?', existing: ['Good condition', 'Painted', 'Deteriorated mortar joints', 'Damaged or missing units in places'],
      proposedQ: 'What is the proposed work?', proposed: [],
      proposedBy: {
        Brick: ['Clean only', 'Repoint mortar joints', 'Repair with matching units', 'Remove paint and clean', 'Repaint'],
        Formstone: ['Clean only', 'Repair formstone', 'Remove formstone and restore brick', 'Repaint'],
      } },
    { id: 'sideWall', label: 'Side wall', multi: true,
      presenceQ: 'Is there a side wall?',
      materialQ: 'What is the side wall material?', material: ['Brick', 'Formstone', 'Stucco'],
      existingQ: 'What is the existing condition?', existing: ['Good condition', 'Painted', 'Deteriorated mortar joints', 'Damaged or missing units in places', 'Partially collapsed'],
      proposedQ: 'What is the proposed work?', proposed: [],
      proposedBy: {
        Brick: ['Clean only', 'Repoint mortar joints', 'Repaint', 'Remove paint and clean', 'Rebuild missing section'],
        Formstone: ['Clean only', 'Repair formstone', 'Remove formstone and restore brick', 'Repaint'],
        Stucco: ['Rework and refinish stucco', 'Repaint'],
      } },
    { id: 'rearWall', label: 'Rear wall', multi: true,
      materialQ: 'What is the rear wall material?', material: ['Brick', 'Stucco'],
      existingQ: 'What is the existing condition?', existing: ['Good condition', 'Deteriorated mortar joints', 'Cracked or damaged', 'Collapsed or structurally unsound'],
      proposedQ: 'What is the proposed work?', proposed: [],
      proposedBy: {
        Brick: ['Repoint mortar joints', 'Repaint', 'Rebuild with Hardie Plank siding'],
        Stucco: ['Rework and refinish stucco', 'Rebuild with Hardie Plank siding'],
      } },
    { id: 'rearEllWall', label: 'Rear ell wall', multi: true,
      presenceQ: 'Is there a rear ell wall?',
      materialQ: 'What is the rear ell wall material?', material: ['Brick', 'Stucco'],
      existingQ: 'What is the existing condition?', existing: ['Good condition', 'Deteriorated mortar joints', 'Cracked or damaged', 'Collapsed or structurally unsound'],
      proposedQ: 'What is the proposed work?', proposed: [],
      proposedBy: {
        Brick: ['Retain', 'Repoint mortar joints', 'Rebuild with Hardie Plank siding', 'Demolish'],
        Stucco: ['Retain', 'Rework and refinish stucco', 'Rebuild with Hardie Plank siding', 'Demolish'],
      } },
  ] },
  { title: 'Doors', elements: [
    { id: 'frontDoor', label: 'Front door',
      materialQ: 'What is the front door material?', material: ['Wood', 'Metal', 'Fiberglass'],
      existingQ: 'What is the existing condition?', existing: ['Original door, good condition', 'Door damaged', 'Door missing'],
      proposedQ: 'What is the proposed work?', proposed: ['Install new 6-panel wood door', 'Repair existing door', 'Retain existing door'] },
    { id: 'transom', label: 'Transom',
      materialQ: 'What is the transom material?', material: ['Wood', 'Metal'],
      existingQ: 'What is the existing condition?', existing: ['Glass and bar in place', 'Opening only (no glass or bar)', 'No transom'],
      proposedQ: 'What is the proposed work?', proposed: ['Install new transom', 'Retain existing transom', 'No work needed'] },
    { id: 'doorSurround', label: 'Door surround',
      materialQ: 'What is the door surround material?', material: ['Brick', 'Formstone', 'Wood'],
      existingQ: 'What is the existing condition?', existing: ['Good condition', 'Damaged', 'No trace of original arch'],
      proposedQ: 'What is the proposed work?', proposed: ['Clean', 'Repoint mortar joints', 'Paint', "Replicate neighbor's profile"] },
    { id: 'rearDoor', label: 'Rear door',
      materialQ: 'What is the rear door material?', material: ['Wood', 'Metal'],
      existingQ: 'What is the existing condition?', existing: ['Door in place', 'Opening only (no door)', 'No opening'],
      proposedQ: 'What is the proposed work?', proposed: ['Install new 6-panel metal door', 'Retain existing door'] },
  ] },
  { title: 'Windows', elements: [
    { id: 'frontWindows', label: 'Front windows',
      materialQ: 'What is the front window material?', material: ['Vinyl', 'Wood'],
      existingQ: 'What is the existing condition?', existing: ['Window in place', 'Opening only (no window)'],
      proposedQ: 'What is the proposed work?', proposed: ['Install new double-hung window with bullnose'] },
    { id: 'basementWindows', label: 'Basement windows',
      materialQ: 'What is the basement window material?', material: ['Wood', 'Vinyl', 'Glass block'],
      existingQ: 'What is the existing condition?', existing: ['Window in place', 'Infilled', 'No window'],
      proposedQ: 'What is the proposed work?', proposed: ['Install new fixed-pane wood window', 'Reopen infilled opening', 'No work needed'] },
    { id: 'sillsLintels', label: 'Sills / Lintels',
      materialQ: 'What is the sill and lintel material?', material: ['Marble', 'Concrete', 'Brick', 'Formstone'],
      existingQ: 'What is the existing condition?', existing: ['Good condition', 'Painted', 'Cracked or damaged'],
      proposedQ: 'What is the proposed work?', proposed: ['Clean', 'Repaint', 'Repair'] },
    { id: 'rearSideWindows', label: 'Rear / side windows', showIf: { id: 'sideWall', present: 'Yes' }, extra: { label: 'Count per floor' },
      materialQ: 'What is the rear and side window material?', material: ['Vinyl', 'Wood'],
      existingQ: 'What is the existing condition?', existing: ['Window in place', 'Opening only (no window)'],
      proposedQ: 'What is the proposed work?', proposed: ['Install new vinyl double-hung window', 'Retain existing openings'] },
  ] },
  { title: 'Steps / Yard', elements: [
    { id: 'frontSteps', label: 'Front steps',
      materialQ: 'What is the front step material?', material: ['Marble', 'Concrete', 'Brick'],
      existingQ: 'What is the existing condition?', existing: ['Good condition', 'Damaged'],
      proposedQ: 'What is the proposed work?', proposed: ['Clean', 'Repair'] },
    { id: 'frontHandrail', label: 'Front handrail',
      materialQ: 'What is the handrail material?', material: ['Metal', 'Wood'],
      existingQ: 'What is the existing condition?', existing: ['Good condition', 'Needs paint', 'Damaged', 'No handrail'],
      proposedQ: 'What is the proposed work?', proposed: ['Retain', 'Paint', 'Install new handrail'] },
    { id: 'rearSteps', label: 'Rear steps', extra: { label: 'Quantity', showWhen: 'Build new concrete steps' },
      materialQ: 'What is the rear step material?', material: ['Concrete', 'Wood', 'Brick'],
      existingQ: 'What is the existing condition?', existing: ['Steps in place', 'No steps'],
      proposedQ: 'What is the proposed work?', proposed: ['Build new concrete steps', 'Retain existing steps'] },
    { id: 'fence', label: 'Fence',
      materialQ: 'What is the fence material?', material: ['Chain link', 'Wood'],
      existingQ: 'What is the existing condition?', existing: ['Good condition', 'Damaged', 'No fence'],
      proposedQ: 'What is the proposed work?', proposed: ["Replace with 4' wood privacy fence", 'Retain existing fence'] },
  ] },
  { title: 'Roof', elements: [
    { id: 'roof',
      materialQ: 'What is the roofing material?', material: ['Rubber (EPDM)', 'Built-up (tar)', 'Metal'],
      existingQ: 'What is the existing condition?', existing: ['Good condition', 'Failed (framing intact)', 'Collapsed'],
      proposedQ: 'What is the proposed work?', proposed: ['Rebuild framing with new rubber roof', 'Replace roofing only', 'Retain'] },
  ] },
  { title: 'Cornice', elements: [
    { id: 'cornice',
      materialQ: 'What is the cornice material?', material: ['Wood', 'Vinyl or metal'],
      existingQ: 'What is the existing condition?', existing: ['Good condition', 'Damaged', 'Missing'],
      proposedQ: 'What is the proposed work?', proposed: ['Retain', 'Replace damaged pieces', 'Install new wood cornice'] },
  ] },
]

// ── Front / rear elevation split ─────────────────────────────────────
// The checklist is answered in two halves. Side wall sits with the rear (it's
// seen from the rear yard, and rear/side windows depend on it); roof too.
export type Elevation = 'front' | 'rear'
export const ELEVATIONS: { key: Elevation; label: string }[] = [
  { key: 'front', label: 'Front Elevation' },
  { key: 'rear', label: 'Rear Elevation' },
]
const REAR_IDS = new Set(['sideWall', 'rearWall', 'rearEllWall', 'rearDoor', 'rearSideWindows', 'rearSteps', 'fence', 'roof'])
export const elevationOf = (el: ChapElement): Elevation => REAR_IDS.has(el.id) ? 'rear' : 'front'

/** One elevation's categories, holding only the elements asked on this property. */
export function elevationItems(answers: Record<string, string>, elev: Elevation): ChapItem[] {
  return CHAP_ITEMS
    .map(it => ({ ...it, elements: it.elements.filter(el => elevationOf(el) === elev && chapVisible(answers, el)) }))
    .filter(it => it.elements.length > 0)
}

export interface ChapRow { item: string; element: string; material: string; existing: string; proposed: string }

/**
 * Proposed-work options for an element. Walls depend on the material:
 * null = material not chosen yet (ask for it first); an "Others" material
 * gets every option from all materials.
 */
export function proposedOptions(el: ChapElement, material: string | undefined): string[] | null {
  if (!el.proposedBy) return el.proposed
  if (!material) return null
  return el.proposedBy[material] ?? [...new Set(Object.values(el.proposedBy).flat())]
}

/** The picked option(s) for one question (multi-select answers are split). */
export function chapPicks(answers: Record<string, string>, id: string, kind: ChapKind): string[] {
  const v = answers[`${id}.${kind}`]
  return v ? v.split(MULTI_SEP) : []
}

/** Toggle one option of a multi-select question, honouring exclusive options. */
export function togglePick(picks: string[], opt: string, exclusive: string[] = []): string[] {
  if (picks.includes(opt)) return picks.filter(p => p !== opt)
  if (exclusive.includes(opt)) return [opt]
  return [...picks.filter(p => !exclusive.includes(p)), opt]
}

/** The answer for one question as it should read: the option(s), with "Other: <typed>". */
export function chapAnswer(answers: Record<string, string>, id: string, kind: ChapKind): string {
  const typed = answers[`${id}.${kind}Other`]?.trim()
  return chapPicks(answers, id, kind).map(p => p !== OTHER ? p : typed ? `Other: ${typed}` : 'Other').join(', ')
}

/** Asked on this property (e.g. rear/side windows only when there's a side wall). */
export function chapVisible(answers: Record<string, string>, el: ChapElement): boolean {
  return !el.showIf || answers[`${el.showIf.id}.present`] === el.showIf.present
}

/** The wall doesn't exist on this property ("Is there a side wall?" → No). */
export function chapAbsent(answers: Record<string, string>, el: ChapElement): boolean {
  return !!el.presenceQ && answers[`${el.id}.present`] === 'No'
}

/**
 * Existing conditions meaning there's nothing there to identify a material
 * on — picking one of these skips the material question.
 */
const NO_MATERIAL = new Set(['Door missing', 'Opening only (no door)', 'No opening', 'Opening only (no window)',
  'Opening only (no glass or bar)', 'No transom', 'Infilled', 'No window', 'No handrail', 'No steps', 'No fence', 'Missing'])

/** The material question applies: the element has one and its condition isn't "nothing there". */
export function materialAsked(answers: Record<string, string>, el: ChapElement): boolean {
  if (!el.material) return false
  const picks = chapPicks(answers, el.id, 'existing')
  return !(picks.length > 0 && picks.every(p => NO_MATERIAL.has(p)))
}

/** Every question for an element has an answer (or it was marked as not present). */
export function chapElementDone(answers: Record<string, string>, el: ChapElement): boolean {
  if (el.presenceQ && !answers[`${el.id}.present`]) return false
  if (chapAbsent(answers, el)) return true
  return (!materialAsked(answers, el) || !!answers[`${el.id}.material`]) && !!answers[`${el.id}.existing`] && !!answers[`${el.id}.proposed`]
}

/** One row per element that has any answer, for the PDF / Excel export. */
export function chapRows(answers: Record<string, string> | undefined): ChapRow[] {
  if (!answers) return []
  const rows: ChapRow[] = []
  for (const { key, label } of ELEVATIONS) elevationItems(answers, key).forEach((item, i) => item.elements.forEach(el => {
    const itemLabel = `${label.replace(' Elevation', '')} · ${i + 1}. ${item.title}`
    if (chapAbsent(answers, el)) {
      rows.push({ item: itemLabel, element: el.label ?? item.title, material: '—', existing: `None (no ${(el.label ?? item.title).toLowerCase()})`, proposed: '—' })
      return
    }
    const mat = materialAsked(answers, el) ? chapAnswer(answers, el.id, 'material') : ''
    const ex = chapAnswer(answers, el.id, 'existing')
    let pr = chapAnswer(answers, el.id, 'proposed')
    const extra = answers[`${el.id}.extra`]?.trim()
    if (el.extra && extra && (!el.extra.showWhen || answers[`${el.id}.proposed`] === el.extra.showWhen)) {
      pr = `${pr || '—'} (${el.extra.label.toLowerCase()}: ${extra})`
    }
    if (!mat && !ex && !pr) return
    rows.push({ item: itemLabel, element: el.label ?? item.title, material: mat || '—', existing: ex || '—', proposed: pr || '—' })
  }))
  return rows
}
