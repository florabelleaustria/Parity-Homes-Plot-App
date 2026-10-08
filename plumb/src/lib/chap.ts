// CHAP Site Verification — answers that write the spec callouts for the front
// and rear elevation drawings (e.g. "EXISTING BRICK FACADE TO REMAIN AND BE
// CLEANED"). Each element asks, in order: is it there (some only), its
// material (some only), then the work — and every picked work option becomes
// one spec note.
//
// Answers live in `survey.chapAnswers`, keyed by element id:
//   `${id}.present`  'Yes' | 'No'          (elements with presenceQ)
//   `${id}.material` option | OTHER        (+ `${id}.materialOther` typed)
//   `${id}.work`     option(s) | OTHER     (several joined by MULTI_SEP on multi elements; + `${id}.workOther`)
//   `${id}.extra`    a number               (elements with `extra`, e.g. step count)

/** Appended to every question; picking it asks the surveyor to type the answer. */
export const OTHER = 'Other'
/** Separator for multi-select answers stored in one string. */
export const MULTI_SEP = '|'

export type Elevation = 'front' | 'rear'
export const ELEVATIONS: { key: Elevation; label: string }[] = [
  { key: 'front', label: 'Front Elevation' },
  { key: 'rear', label: 'Rear Elevation' },
]

/**
 * A work option: what the surveyor taps, and the spec note it writes. `{m}`
 * in the spec is replaced by the chosen material (upper-cased).
 */
export interface ChapWork { label: string; spec: string }

export interface ChapElement {
  id: string
  label: string
  elevation: Elevation
  presenceQ?: string             // asked first ("Is there a rear bump-out?"); "No" skips the rest
  material?: string[]            // asked before the work; feeds {m} in the spec
  work: ChapWork[]
  multi?: boolean                // several work options can apply (each becomes a note)
  /** Typed "Other" work becomes `${otherPrefix} ${text}` in the spec. */
  otherPrefix: string
  extra?: { label: string; showWhen: string }   // numeric follow-up when a work option is picked
}

const w = (label: string, spec: string): ChapWork => ({ label, spec })

// Ordered as the callouts read on the drawings: top of the building down.
export const CHAP_ELEMENTS: ChapElement[] = [
  // ── Front elevation ──────────────────────────────────────────────
  { id: 'cornice', label: 'Cornice', elevation: 'front', otherPrefix: 'CORNICE:',
    work: [
      w('To remain', 'EXISTING CORNICE TO REMAIN'),
      w('To remain, damaged pieces to be replaced', 'EXISTING CORNICE TO REMAIN. DAMAGED PIECES TO BE REPLACED'),
      w('To remain and be repainted', 'EXISTING CORNICE TO REMAIN AND BE REPAINTED'),
      w('New wood cornice', 'NEW WOOD CORNICE'),
    ] },
  { id: 'upperWindows', label: 'Upper floor windows', elevation: 'front', otherPrefix: 'UPPER FLOOR WINDOWS:',
    work: [
      w('New double-hung wood windows with bullnose', 'NEW DOUBLE HUNG WOOD WINDOWS WITH BULLNOSE'),
      w('Existing windows to remain', 'EXISTING WINDOWS TO REMAIN'),
    ] },
  { id: 'lintels', label: 'Window lintels', elevation: 'front', otherPrefix: 'LINTELS:',
    material: ['Brick', 'White marble', 'Formstone', 'Concrete'],
    work: [
      w('To remain and be cleaned', 'EXISTING {m} LINTEL TO REMAIN AND BE CLEANED'),
      w('To remain and be repainted', 'EXISTING {m} LINTEL TO REMAIN AND BE REPAINTED'),
      w('To be repaired', 'EXISTING {m} LINTEL TO BE REPAIRED'),
    ] },
  { id: 'sills', label: 'Window sills', elevation: 'front', otherPrefix: 'WINDOW SILLS:',
    material: ['White marble', 'Concrete', 'Brick', 'Formstone'],
    work: [
      w('To remain and be cleaned', 'EXISTING {m} WINDOW SILLS TO REMAIN AND BE CLEANED'),
      w('To remain and be repainted', 'EXISTING {m} WINDOW SILLS TO REMAIN AND BE REPAINTED'),
      w('To be repaired', 'EXISTING {m} WINDOW SILLS TO BE REPAIRED'),
    ] },
  { id: 'facade', label: 'Facade', elevation: 'front', multi: true, otherPrefix: 'FACADE:',
    material: ['Brick', 'Formstone'],
    work: [
      w('To remain and be cleaned', 'EXISTING {m} FACADE TO REMAIN AND BE CLEANED'),
      w('To remain, be cleaned and painted', 'EXISTING {m} FACADE TO REMAIN, BE CLEANED AND PAINTED'),
      w('To be repointed', 'EXISTING {m} FACADE TO BE REPOINTED'),
      w('To have paint removed and be cleaned', 'EXISTING {m} FACADE TO HAVE PAINT REMOVED AND BE CLEANED'),
      w('Damaged units to be replaced to match', 'DAMAGED {m} UNITS TO BE REPLACED TO MATCH EXISTING'),
    ] },
  { id: 'doorSurround', label: 'Door surround', elevation: 'front', otherPrefix: 'DOOR SURROUND:',
    work: [
      w('To remain and be repaired', 'EXISTING DOOR SURROUND TO REMAIN AND BE REPAIRED'),
      w('To remain and be cleaned', 'EXISTING DOOR SURROUND TO REMAIN AND BE CLEANED'),
      w('To remain and be painted', 'EXISTING DOOR SURROUND TO REMAIN AND BE PAINTED'),
      w('New, to match adjacent profile', 'NEW DOOR SURROUND TO MATCH ADJACENT PROFILE'),
    ] },
  { id: 'transomWindow', label: 'Transom window', elevation: 'front', otherPrefix: 'TRANSOM WINDOW:',
    work: [
      w('Punch glass transom window to remain', 'PUNCH GLASS TRANSOM WINDOW TO REMAIN'),
      w('To be repaired', 'EXISTING TRANSOM WINDOW TO BE REPAIRED'),
      w('New transom window', 'NEW TRANSOM WINDOW'),
    ] },
  { id: 'transomBars', label: 'Transom bars', elevation: 'front', otherPrefix: 'TRANSOM BARS:',
    material: ['Wood', 'Metal'],
    work: [
      w('To remain', '{m} TRANSOM BARS TO REMAIN'),
      w('To be repaired', 'EXISTING {m} TRANSOM BARS TO BE REPAIRED'),
      w('New transom bars', 'NEW {m} TRANSOM BARS'),
    ] },
  { id: 'frontDoor', label: 'Front door', elevation: 'front', otherPrefix: 'FRONT DOOR:',
    work: [
      w('New 6-panel solid wood door', 'NEW 6-PANEL SOLID WOOD DOOR'),
      w('Existing door to remain and be repaired', 'EXISTING DOOR TO REMAIN AND BE REPAIRED'),
    ] },
  { id: 'firstFloorWindows', label: 'First floor windows', elevation: 'front', multi: true, otherPrefix: 'FIRST FLOOR WINDOWS:',
    work: [
      w('New double-hung wood windows with bullnose', 'NEW DOUBLE HUNG WOOD WINDOWS WITH BULLNOSE'),
      w('To revert to original openings', 'FIRST FLOOR WINDOWS TO REVERT TO ORIGINAL OPENINGS'),
      w('Existing windows to remain', 'EXISTING FIRST FLOOR WINDOWS TO REMAIN'),
    ] },
  { id: 'handrail', label: 'Handrail', elevation: 'front', otherPrefix: 'HANDRAIL:',
    material: ['Metal', 'Wood'],
    work: [
      w('To remain', '{m} HANDRAIL TO REMAIN'),
      w('To remain and be painted', '{m} HANDRAIL TO REMAIN AND BE PAINTED'),
      w('New handrail', 'NEW {m} HANDRAIL'),
    ] },
  { id: 'frontStairs', label: 'Front stairs', elevation: 'front', otherPrefix: 'FRONT STAIRS:',
    material: ['White marble', 'Concrete'],
    work: [
      w('To remain, guard per code', 'EXISTING {m} STAIRS TO REMAIN, GUARD PER CODE'),
      w('To remain and be cleaned', 'EXISTING {m} STAIRS TO REMAIN AND BE CLEANED'),
      w('To be repaired', 'EXISTING {m} STAIRS TO BE REPAIRED'),
      w('New stairs', 'NEW {m} STAIRS'),
    ] },
  { id: 'waterTable', label: 'Water table', elevation: 'front', otherPrefix: 'WATER TABLE:',
    presenceQ: 'Is there a water table?',
    material: ['White marble', 'Brick', 'Formstone', 'Concrete'],
    work: [
      w('To remain and be cleaned', 'EXISTING {m} WATER TABLE TO REMAIN AND BE CLEANED'),
      w('To be repaired', 'EXISTING {m} WATER TABLE TO BE REPAIRED'),
    ] },
  { id: 'basementWindows', label: 'Basement windows', elevation: 'front', otherPrefix: 'BASEMENT WINDOWS:',
    presenceQ: 'Are there basement windows?',
    work: [
      w('New fixed-pane wood windows with bullnose', 'NEW FIXED PANE BASEMENT WOOD WINDOWS WITH BULLNOSE'),
      w('Existing windows to remain', 'EXISTING BASEMENT WINDOWS TO REMAIN'),
      w('Openings to be infilled', 'BASEMENT WINDOW OPENINGS TO BE INFILLED'),
    ] },

  // ── Rear elevation ───────────────────────────────────────────────
  { id: 'roofDeck', label: 'Roof deck', elevation: 'rear', otherPrefix: 'ROOF DECK:',
    presenceQ: 'Is there a roof deck?',
    work: [
      w('New roof deck', 'NEW ROOF DECK'),
      w('Existing roof deck to remain', 'EXISTING ROOF DECK TO REMAIN'),
    ] },
  { id: 'roofTerrace', label: '3rd floor roof terrace', elevation: 'rear', multi: true, otherPrefix: 'ROOF TERRACE:',
    presenceQ: 'Is there a 3rd floor roof terrace?',
    work: [
      w('New 3rd floor roof terrace', '3RD FLOOR ROOF TERRACE'),
      w('New stairs and railings', 'NEW STAIRS AND RAILINGS'),
    ] },
  { id: 'rearWindows', label: 'Rear windows', elevation: 'rear', otherPrefix: 'REAR WINDOWS:',
    work: [
      w('New double-hung vinyl windows', 'NEW DOUBLE HUNG VINYL WINDOWS'),
      w('New double-hung wood windows', 'NEW DOUBLE HUNG WOOD WINDOWS'),
      w('Existing windows to remain', 'EXISTING REAR WINDOWS TO REMAIN'),
    ] },
  { id: 'rearDoor', label: 'Rear doors', elevation: 'rear', otherPrefix: 'REAR DOOR:',
    work: [
      w('New 6-panel metal door', 'NEW 6-PANEL METAL DOOR'),
      w('Existing door to remain', 'EXISTING REAR DOOR TO REMAIN'),
    ] },
  { id: 'rearWall', label: 'Rear wall', elevation: 'rear', otherPrefix: 'REAR WALL:',
    material: ['Brick', 'Stucco'],
    work: [
      w('To be rebuilt on existing footprint, Hardie Plank siding',
        'REAR WALL TO BE REBUILT ON EXISTING FOOTPRINT. FINISH EXTERIOR WITH HARDIE PLANK FIBER-CEMENT SIDING'),
      w('To remain and be repointed', 'EXISTING {m} REAR WALL TO REMAIN AND BE REPOINTED'),
      w('To remain, be reworked and refinished', 'EXISTING {m} REAR WALL TO REMAIN, BE REWORKED AND REFINISHED'),
    ] },
  { id: 'rearBumpout', label: 'Rear bump-out', elevation: 'rear', otherPrefix: 'REAR BUMP-OUT:',
    presenceQ: 'Is there a rear bump-out?',
    material: ['Brick', 'Stucco'],
    work: [
      w('To be demolished and rebuilt on existing footprint, Hardie Plank siding',
        'EXISTING REAR WALL BUMP-OUT TO BE DEMOLISHED AND REBUILT ON EXISTING FOOTPRINT. FINISH EXTERIOR WITH HARDIE PLANK CEMENT SIDING'),
      w('To remain and be repointed', 'EXISTING {m} REAR BUMP-OUT TO REMAIN AND BE REPOINTED'),
      w('To be demolished', 'EXISTING REAR BUMP-OUT TO BE DEMOLISHED'),
    ] },
  { id: 'rearSteps', label: 'Rear steps', elevation: 'rear', otherPrefix: 'REAR STEPS:',
    extra: { label: 'Number of steps', showWhen: 'New concrete steps' },
    work: [
      w('New concrete steps', 'NEW CONCRETE STEPS'),
      w('Existing steps to remain', 'EXISTING REAR STEPS TO REMAIN'),
    ] },
]

export const elevationElements = (elev: Elevation) => CHAP_ELEMENTS.filter(el => el.elevation === elev)

// ── Answers ──────────────────────────────────────────────────────────
type Answers = Record<string, string>

/** The picked option(s) for a key (multi-select answers are split). */
export function chapPicks(answers: Answers, key: string): string[] {
  const v = answers[key]
  return v ? v.split(MULTI_SEP) : []
}

/** The element isn't on this property ("Is there a roof deck?" → No). */
export const chapAbsent = (a: Answers, el: ChapElement) => !!el.presenceQ && a[`${el.id}.present`] === 'No'

/** Everything this element asks has an answer (or it isn't there). */
export function chapElementDone(a: Answers, el: ChapElement): boolean {
  if (el.presenceQ && !a[`${el.id}.present`]) return false
  if (chapAbsent(a, el)) return true
  return (!el.material || !!a[`${el.id}.material`]) && !!a[`${el.id}.work`]
}

/** The spec notes this element writes, in callout form. */
export function elementSpecNotes(a: Answers, el: ChapElement): string[] {
  if (chapAbsent(a, el)) return []
  const matPick = a[`${el.id}.material`]
  const mat = (matPick === OTHER ? a[`${el.id}.materialOther`]?.trim() ?? '' : matPick ?? '').toUpperCase()
  const extra = a[`${el.id}.extra`]?.trim()
  return chapPicks(a, `${el.id}.work`).flatMap(pick => {
    if (pick === OTHER) {
      const typed = a[`${el.id}.workOther`]?.trim()
      return typed ? [`${el.otherPrefix} ${typed.toUpperCase()}`] : []
    }
    const opt = el.work.find(o => o.label === pick)
    if (!opt) return []
    let note = opt.spec.replace('{m} ', mat ? `${mat} ` : '').replace(' {m}', mat ? ` ${mat}` : '')
    if (el.extra && extra && pick === el.extra.showWhen) note += ` (${extra})`
    return [note]
  })
}

export interface ChapSpec { elevation: Elevation; element: string; note: string }

/** Every spec note, front elevation first, in drawing order. */
export function chapSpecNotes(answers: Answers | undefined): ChapSpec[] {
  if (!answers) return []
  return CHAP_ELEMENTS.flatMap(el => elementSpecNotes(answers, el).map(note => ({ elevation: el.elevation, element: el.label, note })))
}
