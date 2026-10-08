// CHAP Site Verification — a fixed checklist of existing-condition / proposed-
// work questions per exterior element. Answers live in `survey.chapAnswers`,
// keyed `${elementId}.existing` / `.proposed` (the chosen option), plus an
// optional `${elementId}.extra` for the elements that ask for a number.

export interface ChapElement {
  id: string
  label?: string                 // sub-heading (omitted when the item has one element)
  existingQ: string
  existing: string[]
  proposedQ: string
  proposed: string[]
  extra?: { label: string; showWhen?: string }   // numeric follow-up; showWhen = a proposed option
}

export interface ChapItem { title: string; elements: ChapElement[] }

export const CHAP_ITEMS: ChapItem[] = [
  { title: 'Walls / Facades', elements: [
    { id: 'frontFacade', label: 'Front facade',
      existingQ: 'What is the existing front facade material?', existing: ['Brick', 'Formstone', 'Painted brick'],
      proposedQ: 'What is the proposed work?', proposed: ['Clean only', 'Repoint', 'Repair and match new units', 'Paint removal and clean'] },
    { id: 'sideWall', label: 'Side wall',
      existingQ: 'What is the existing side wall condition?', existing: ['Painted brick', 'Unpainted brick', 'Partially collapsed'],
      proposedQ: 'What is the proposed work?', proposed: ['Clean only', 'Repoint', 'Rebuild missing section'] },
    { id: 'rearWall', label: 'Rear wall',
      existingQ: 'What is the existing rear wall material/condition?', existing: ['Brick', 'Stucco', 'Collapsed / structurally unsound'],
      proposedQ: 'What is the proposed work?', proposed: ['Repoint', 'Refinish stucco', 'Rebuild with Hardie Plank siding'] },
    { id: 'rearEllWall', label: 'Rear ell wall',
      existingQ: 'What is the existing rear ell wall condition?', existing: ['Present, unsound', 'Present, sound', 'None'],
      proposedQ: 'What is the proposed work?', proposed: ['Demolish', 'Retain', 'N/A'] },
  ] },
  { title: 'Doors', elements: [
    { id: 'frontDoor', label: 'Front door',
      existingQ: 'What is the existing front door condition?', existing: ['Missing', 'Original door present'],
      proposedQ: 'What is the proposed work?', proposed: ['Install new 6-panel wood door', 'Repair existing door'] },
    { id: 'transom', label: 'Transom',
      existingQ: 'What is the existing transom condition?', existing: ['Opening only, no glass/bar', 'Glass/bar present', 'No transom opening'],
      proposedQ: 'What is the proposed work?', proposed: ['Install new transom', 'Retain existing', 'None'] },
    { id: 'doorSurround', label: 'Door surround',
      existingQ: 'What is the existing door surround material?', existing: ['Brick', 'Formstone', 'No arch evidence'],
      proposedQ: 'What is the proposed work?', proposed: ['Clean', 'Repoint', 'Paint', 'Replicate neighboring profile'] },
    { id: 'rearDoor', label: 'Rear door',
      existingQ: 'What is the existing rear door condition?', existing: ['No opening', 'Opening only', 'Existing door'],
      proposedQ: 'What is the proposed work?', proposed: ['Install new 6-panel metal door', 'Retain'] },
  ] },
  { title: 'Windows', elements: [
    { id: 'frontWindows', label: 'Front windows',
      existingQ: 'What is the existing front window type?', existing: ['Vinyl', 'Wood', 'Infilled / altered opening'],
      proposedQ: 'What is the proposed work?', proposed: ['New wood double hung', 'Revert to original opening'] },
    { id: 'basementWindows', label: 'Basement windows',
      existingQ: 'What is the existing basement window condition?', existing: ['Present', 'Infilled', 'None'],
      proposedQ: 'What is the proposed work?', proposed: ['New fixed pane wood', 'Reopen', 'N/A'] },
    { id: 'sillsLintels', label: 'Sills / Lintels',
      existingQ: 'What is the existing sill/lintel material?', existing: ['Marble', 'Concrete', 'Brick', 'Unsure'],
      proposedQ: 'What is the proposed work?', proposed: ['Clean', 'Replace per historic profile'] },
    { id: 'rearSideWindows', label: 'Rear / side windows',
      existingQ: 'What is the existing rear/side window type?', existing: ['Vinyl', 'Missing'],
      proposedQ: 'What is the proposed work?', proposed: ['New vinyl double hung', 'Retain openings'],
      extra: { label: 'Count per floor' } },
  ] },
  { title: 'Steps / Yard', elements: [
    { id: 'frontSteps', label: 'Front steps',
      existingQ: 'What is the existing front step material?', existing: ['Marble', 'Concrete', 'Damaged'],
      proposedQ: 'What is the proposed work?', proposed: ['Clean', 'Repair'] },
    { id: 'frontHandrail', label: 'Front handrail',
      existingQ: 'What is the existing handrail condition?', existing: ['Metal, sound', 'Metal, needs paint', 'None'],
      proposedQ: 'What is the proposed work?', proposed: ['Retain', 'Paint', 'Install new'] },
    { id: 'rearSteps', label: 'Rear steps',
      existingQ: 'What is the existing rear step condition?', existing: ['None', 'Existing'],
      proposedQ: 'What is the proposed work?', proposed: ['New concrete steps', 'Retain'],
      extra: { label: 'Quantity', showWhen: 'New concrete steps' } },
    { id: 'fence', label: 'Fence',
      existingQ: 'What is the existing fence material?', existing: ['Chain link', 'Wood', 'None'],
      proposedQ: 'What is the proposed work?', proposed: ["Replace with 4' wood privacy fence", 'Retain'] },
  ] },
  { title: 'Roof', elements: [
    { id: 'roof',
      existingQ: 'What is the existing roof condition?', existing: ['Collapsed', 'Failed, framing intact'],
      proposedQ: 'What is the proposed work?', proposed: ['Rebuild framing and rubber roof', 'Replace roofing only'] },
  ] },
  { title: 'Cornice', elements: [
    { id: 'cornice',
      existingQ: 'What is the existing cornice material?', existing: ['Wood', 'Vinyl/metal', 'None'],
      proposedQ: 'What is the proposed work?', proposed: ['Retain', 'Replace damaged pieces', 'Install new wood cornice'] },
  ] },
]

export interface ChapRow { item: string; element: string; existing: string; proposed: string }

/** One row per element that has any answer, for the PDF / Excel export. */
export function chapRows(answers: Record<string, string> | undefined): ChapRow[] {
  if (!answers) return []
  const rows: ChapRow[] = []
  CHAP_ITEMS.forEach((item, i) => item.elements.forEach(el => {
    const ex = answers[`${el.id}.existing`] ?? ''
    let pr = answers[`${el.id}.proposed`] ?? ''
    const extra = answers[`${el.id}.extra`]?.trim()
    if (el.extra && extra && (!el.extra.showWhen || pr === el.extra.showWhen)) {
      pr = `${pr || '—'} (${el.extra.label.toLowerCase()}: ${extra})`
    }
    if (!ex && !pr) return
    rows.push({ item: `${i + 1}. ${item.title}`, element: el.label ?? item.title, existing: ex || '—', proposed: pr || '—' })
  }))
  return rows
}
