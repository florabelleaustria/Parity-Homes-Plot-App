// CHAP Site Verification — answers that write the spec callouts for the front
// and rear elevation drawings (e.g. "EXISTING BRICK FACADE TO REMAIN AND BE
// CLEANED"). Each element asks, in order: is it there (some only), its
// material (some only), its existing condition, then the work — and every
// picked work option becomes one spec note.
//
// Answers live in `survey.chapAnswers`, keyed by element id:
//   `${id}.present`  'Yes' | 'No'          (elements with presenceQ)
//   `${id}.material` option | OTHER        (+ `${id}.materialOther` typed)
//   `${id}.existing` option | OTHER        (+ `${id}.existingOther` typed)
//   `${id}.work`     option(s) | OTHER     (several joined by MULTI_SEP on multi elements; + `${id}.workOther`)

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
  presentNote?: string           // presence-only element: "Yes" writes this note and nothing else is asked
  material?: string[]            // asked before the work; feeds {m} in the spec
  existing: string[]             // existing condition, asked after the material
  work: ChapWork[]
  multi?: boolean                // several work options can apply (each becomes a note)
  /** Typed "Other" work becomes `${otherPrefix} ${text}` in the spec. */
  otherPrefix: string
}

/**
 * The same four work options on every element. `noun` is how the callout
 * names it ("WINDOW SILLS"); the material, when asked, goes in front of it.
 */
const work = (label: string, noun: string): ChapWork[] => [
  { label: 'To remain and be cleaned', spec: `EXISTING {m} ${noun} TO REMAIN AND BE CLEANED` },
  { label: 'To remain, be cleaned and painted', spec: `EXISTING {m} ${noun} TO REMAIN, BE CLEANED AND PAINTED` },
  { label: `To install new ${label.toLowerCase()}`, spec: `NEW {m} ${noun} TO BE INSTALLED` },
  { label: 'To be repaired', spec: `EXISTING {m} ${noun} TO BE REPAIRED` },
]

/** The four options minus painting (steps aren't painted). */
const unpainted = (label: string, noun: string) => work(label, noun).filter(o => !o.label.includes('painted'))

/** Rear wall and bump-out: remain, rebuilt with Hardie Plank, or reworked. */
const rearWallWork = (noun: string): ChapWork[] => [
  ...work('', noun).filter(o => o.label.startsWith('To remain')),
  { label: 'To be rebuilt with Hardie Plank siding', spec: `EXISTING {m} ${noun} TO BE REBUILT WITH HARDIE PLANK CEMENT SIDING` },
  { label: 'To be reworked and refinished', spec: `EXISTING {m} ${noun} TO BE REWORKED AND REFINISHED` },
]

/** Existing-condition options — walls get their own. */
const CONDITION = ['Good condition', 'Damaged — repairable', 'Damaged — beyond repair', 'Missing']
const WALL_CONDITION = ['Good condition', 'Deteriorated mortar joints', 'Cracked or damaged', 'Collapsed or structurally unsound']

/** One element whose label, callout noun and "Other" prefix all follow from `label`/`noun`. */
const el = (id: string, label: string, elevation: Elevation, noun: string, rest: Partial<ChapElement> = {}): ChapElement =>
  ({ id, label, elevation, otherPrefix: `${noun}:`, work: work(label, noun), existing: CONDITION, ...rest })

// Ordered as the callouts read on the drawings: top of the building down.
export const CHAP_ELEMENTS: ChapElement[] = [
  // ── Front elevation ──────────────────────────────────────────────
  el('cornice', 'Cornice', 'front', 'CORNICE', { work: [
    { label: 'To remain and be cleaned', spec: 'EXISTING CORNICE TO REMAIN AND BE CLEANED' },
    { label: 'To remain and be cleaned, damaged pieces to be replaced', spec: 'EXISTING CORNICE TO REMAIN AND BE CLEANED. DAMAGED PIECES TO BE REPLACED' },
    { label: 'To remain, be cleaned and painted', spec: 'EXISTING CORNICE TO REMAIN, BE CLEANED AND PAINTED' },
    { label: 'To install new cornice', spec: 'NEW CORNICE TO BE INSTALLED' },
  ] }),
  el('lintels', 'Window lintels', 'front', 'LINTELS', { material: ['Brick', 'Marble', 'Formstone', 'Concrete'] }),
  el('sills', 'Window sills', 'front', 'WINDOW SILLS', { material: ['Marble', 'Concrete', 'Brick', 'Formstone'] }),
  el('facade', 'Facade', 'front', 'FACADE', { multi: true, material: ['Brick', 'Formstone'], existing: WALL_CONDITION }),
  el('doorSurround', 'Door surround', 'front', 'DOOR SURROUND', { material: ['Brick', 'Formstone', 'Wood'] }),
  el('transomBar', 'Transom bar', 'front', 'TRANSOM BAR', { work: [
    { label: 'Decorative transom bar to be retained and cleaned', spec: 'THE DECORATIVE TRANSOM BAR WILL BE RETAINED AND CLEANED' },
    { label: 'Decorative transom bar to remain, be cleaned and painted', spec: 'EXISTING DECORATIVE TRANSOM BAR TO REMAIN, BE CLEANED AND PAINTED' },
    { label: 'Decorative transom bar to be repaired and painted', spec: 'EXISTING DECORATIVE TRANSOM BAR TO BE REPAIRED AND PAINTED' },
    { label: 'To install new decorative transom bar', spec: 'NEW DECORATIVE TRANSOM BAR TO BE INSTALLED' },
  ] }),
  // Same four as the transom bar, as punched glass (not always arched).
  el('transomWindow', 'Transom window', 'front', 'TRANSOM WINDOW', { work: [
    { label: 'Punched glass transom to be retained and cleaned', spec: 'THE PUNCHED GLASS TRANSOM WILL BE RETAINED AND CLEANED' },
    { label: 'Punched glass transom to remain, be cleaned and painted', spec: 'EXISTING PUNCHED GLASS TRANSOM TO REMAIN, BE CLEANED AND PAINTED' },
    { label: 'Punched glass transom to be repaired and painted', spec: 'EXISTING PUNCHED GLASS TRANSOM TO BE REPAIRED AND PAINTED' },
    { label: 'Punched glass transom to be installed above the transom bar', spec: 'A PUNCHED GLASS TRANSOM WILL BE INSTALLED ABOVE THE TRANSOM BAR' },
  ] }),
  // The door isn't cleaned: new, or the existing one repaired and repainted.
  el('frontDoor', 'Front door', 'front', 'FRONT DOOR', { work: [
    { label: 'To install new 6-panel solid wood door', spec: 'NEW 6-PANEL SOLID WOOD DOOR TO BE INSTALLED' },
    { label: 'To be repaired and repainted', spec: 'EXISTING FRONT DOOR TO BE REPAIRED AND REPAINTED' },
  ] }),
  el('handrail', 'Handrail', 'front', 'HANDRAIL', { material: ['Metal', 'Wood'], work: [
    { label: 'To remain and be cleaned', spec: 'EXISTING {m} HANDRAIL TO REMAIN AND BE CLEANED' },
    { label: 'To remain and be painted', spec: 'EXISTING {m} HANDRAIL TO REMAIN AND BE PAINTED' },
    { label: 'To install new handrail', spec: 'NEW {m} HANDRAIL TO BE INSTALLED' },
    { label: 'To be repaired and repainted', spec: 'EXISTING {m} HANDRAIL TO BE REPAIRED AND REPAINTED' },
  ] }),
  el('frontStairs', 'Front steps', 'front', 'FRONT STEPS', { material: ['Concrete', 'Marble'], work: unpainted('Front steps', 'FRONT STEPS') }),
  el('waterTable', 'Water table', 'front', 'WATER TABLE', { material: ['Marble', 'Brick', 'Formstone', 'Concrete'], work: [
    ...work('Water table', 'WATER TABLE').filter(o => !o.label.startsWith('To install')),
    { label: 'To be repaired and painted', spec: 'EXISTING {m} WATER TABLE TO BE REPAIRED AND PAINTED' },
  ] }),

  // ── Rear elevation ───────────────────────────────────────────────
  el('rearWall', 'Rear wall', 'rear', 'REAR WALL', { material: ['Brick', 'Stucco'], existing: WALL_CONDITION, work: rearWallWork('REAR WALL') }),
  el('rearBumpout', 'Rear bump-out', 'rear', 'REAR BUMP-OUT',
    { presenceQ: 'Is there a rear bump-out?', material: ['Brick', 'Stucco'], existing: WALL_CONDITION, work: rearWallWork('REAR BUMP-OUT') }),
  el('fireEscape', 'Fire escape stairs', 'rear', 'FIRE ESCAPE STAIRS',
    { presenceQ: 'Is there an existing fire escape stair?', presentNote: 'EXISTING FIRE ESCAPE STAIRS TO BE REMOVED' }),
  el('rearDoor', 'Rear door', 'rear', 'REAR DOOR', { work: [
    { label: 'To install new 6-panel metal door', spec: 'NEW 6-PANEL METAL DOOR TO BE INSTALLED' },
    { label: 'To be repaired and painted', spec: 'EXISTING REAR DOOR TO BE REPAIRED AND PAINTED' },
  ] }),
  el('rearSteps', 'Rear steps', 'rear', 'REAR STEPS', { work: unpainted('Rear steps', 'REAR STEPS').map(o => o.label.startsWith('To install')
    ? { ...o, spec: 'NEW {m} REAR STEPS TO BE INSTALLED AS REQUIRED PER REAR ELEVATION' } : o) }),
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
  if (chapAbsent(a, el) || el.presentNote) return true
  return (!el.material || !!a[`${el.id}.material`]) && !!a[`${el.id}.existing`] && !!a[`${el.id}.work`]
}

/** The existing condition as it should read ("Other" → the typed text). */
export function chapExisting(a: Answers, el: ChapElement): string {
  const pick = a[`${el.id}.existing`]
  return pick === OTHER ? a[`${el.id}.existingOther`]?.trim() ?? '' : pick ?? ''
}

/** The spec notes this element writes, in callout form. */
export function elementSpecNotes(a: Answers, el: ChapElement): string[] {
  if (chapAbsent(a, el)) return []
  if (el.presentNote) return a[`${el.id}.present`] === 'Yes' ? [el.presentNote] : []
  const matPick = a[`${el.id}.material`]
  const mat = (matPick === OTHER ? a[`${el.id}.materialOther`]?.trim() ?? '' : matPick ?? '').toUpperCase()
  return chapPicks(a, `${el.id}.work`).flatMap(pick => {
    if (pick === OTHER) {
      const typed = a[`${el.id}.workOther`]?.trim()
      return typed ? [`${el.otherPrefix} ${typed.toUpperCase()}`] : []
    }
    const opt = el.work.find(o => o.label === pick)
    if (!opt) return []
    return [opt.spec.replace('{m} ', mat ? `${mat} ` : '').replace(' {m}', mat ? ` ${mat}` : '')]
  })
}

export interface ChapSpec { elevation: Elevation; element: string; existing: string; note: string }

/** Every spec note (with the element's existing condition), front elevation first, in drawing order. */
export function chapSpecNotes(answers: Answers | undefined): ChapSpec[] {
  if (!answers) return []
  return CHAP_ELEMENTS.flatMap(el => {
    const existing = chapExisting(answers, el)
    return elementSpecNotes(answers, el).map(note => ({ elevation: el.elevation, element: el.label, existing, note }))
  })
}
