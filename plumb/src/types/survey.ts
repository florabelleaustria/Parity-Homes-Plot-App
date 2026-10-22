import { uid } from '@/lib/utils'
import { pointsToPath, pWallFrontBlockDepth, rearBumpoutRegion } from '@/lib/geometry'

export type Layout = 'flatback' | 'l-wall' | 'p-wall'
export type WallSide = string   // 'front'|'rear'|'left'|'right' + 'step-N' for connectors
export type OpeningType = 'door' | 'window'
export type OpeningSide = 'left' | 'right'

export type FloorKey = 'basement' | 'f1' | 'f2' | 'f3'

export const FLOOR_LABEL: Record<FloorKey, string> = {
  basement: 'Basement',
  f1: '1st Floor',
  f2: '2nd Floor',
  f3: '3rd Floor',
}

export interface FtIn { ft: number; in: number }

export function ftInToInches(v: FtIn): number { return v.ft * 12 + v.in }
export function inchesToFtIn(totalIn: number): FtIn { return { ft: Math.floor(totalIn / 12), in: totalIn % 12 } }
export function ftInLabel(v: FtIn): string {
  if (v.ft === 0 && v.in === 0) return '—'
  if (v.in === 0) return `${v.ft}'`
  if (v.ft === 0) return `${v.in}"`
  return `${v.ft}' ${v.in}"`
}
export function emptyFtIn(): FtIn { return { ft: 0, in: 0 } }

export interface Opening {
  id: string
  wall: WallSide
  type: OpeningType
  offsetFromEdge: FtIn
  width: FtIn
  sillHeight: FtIn
  headerHeight: FtIn
  hingeRight?: boolean   // doors: hinge at the right end of the opening instead of left
  swingOut?: boolean     // doors: leaf swings outward (exterior) instead of inward
}

export interface OutlineDimensions {
  width: FtIn; length: FtIn
  width2: FtIn; length2: FtIn
  width3: FtIn; length3: FtIn
  // L-wall: the other two edges a surveyor may measure instead. Kept in step
  // with the main fields: width = width2 + rearWidth, length = length2 + sideLength.
  rearWidth?: FtIn    // rear wall beside the notch
  sideLength?: FtIn   // side wall from the notch down to the front
  // P-wall: width of the neck between the rear wing and the full-width block
  // (spine wall to the neck wall). Width 3 is the notch height beside it.
  neckWidth?: FtIn
}

// ── Opening dimensions (measured door/window sizes) ────────────────
export interface OpeningDim {
  width: FtIn; height: FtIn
  sill?: FtIn   // windows only: bottom of the window to the finish floor (unset = 3' 0")
}
/** A window's sill in inches (bottom of window → finish floor). */
export function windowSillIn(d: OpeningDim): number {
  return d.sill ? ftInToInches(d.sill) : 36
}
/** Window sizes for one upper floor — unset walls follow the 1st floor. */
export interface UpperWindowDims {
  front?: OpeningDim; rear?: OpeningDim
  /** Width typed for this floor; otherwise (the default) it's the 1st floor's. */
  customWidth?: { front?: boolean; rear?: boolean }
}
export interface OpeningDims {
  frontDoor: OpeningDim
  frontWindow: OpeningDim
  rearDoor: OpeningDim
  rearWindow: OpeningDim
}
export function defaultOpeningDims(): OpeningDims {
  return {
    frontDoor:   { width: { ft: 3, in: 0 }, height: { ft: 6, in: 8 } },
    frontWindow: { width: { ft: 3, in: 6 }, height: { ft: 4, in: 0 } },
    rearDoor:    { width: { ft: 3, in: 0 }, height: { ft: 6, in: 8 } },
    rearWindow:  { width: { ft: 3, in: 0 }, height: { ft: 4, in: 0 } },
  }
}

/** Side windows on the rear bump-out: their size + the gap from each end corner. */
export interface SideWindowDim { width: FtIn; height: FtIn; gap: FtIn }
export function defaultSideWindow(): SideWindowDim {
  return { width: { ft: 3, in: 0 }, height: { ft: 4, in: 0 }, gap: { ft: 0, in: 0 } }
}

/**
 * A window or door on a side wall of the rear bump-out. Placed by its gap from
 * the previous opening on the same wall (or from the wall's start corner for
 * the first one), so the surveyor enters exactly what they measure.
 */
/** A full side wall of the plan (as drawn, street at the bottom). */

export interface SideOpeningItem {
  id: string
  wall: WallSide
  type: OpeningType
  width: FtIn
  height: FtIn
  gap: FtIn
}

/** Basement window size (the front/rear basement window openings). */
export interface BasementWindowDim { width: FtIn; height: FtIn }
export function defaultBasementWindow(): BasementWindowDim {
  return { width: { ft: 3, in: 0 }, height: { ft: 2, in: 0 } }
}
/**
 * Basement front / rear window sizes: each width is the 1st floor's window
 * width on that wall unless the surveyor typed one; the heights are typed.
 */
export function basementWindowsFor(survey: Survey): { front: BasementWindowDim; rear: BasementWindowDim } {
  const d = survey.openingDims ?? defaultOpeningDims()
  const f = survey.basementWindow ?? defaultBasementWindow()
  const r = survey.basementRearWindow ?? f
  const custom = survey.basementCustomWidth ?? {}
  return {
    front: { ...f, width: custom.front ? f.width : d.frontWindow.width },
    rear: { ...r, width: custom.rear ? r.width : d.rearWindow.width },
  }
}

/** Optional basement back door — on the rear wall, left or right. */
export interface BasementRearDoor { side: 'left' | 'right'; width: FtIn; height?: FtIn }

export function emptyOutline(): OutlineDimensions {
  return {
    width: emptyFtIn(), length: emptyFtIn(),
    width2: emptyFtIn(), length2: emptyFtIn(),
    width3: emptyFtIn(), length3: emptyFtIn(),
  }
}

// ── Interior features (per floor) ──────────────────────────────────

export interface ChimneyData {
  id: string
  xPct: number     // center x as fraction of plan width (0–1)
  yPct: number     // center y as fraction of plan height (0–1)
  length: FtIn     // vertical dimension
  thickness: FtIn  // horizontal dimension
  rotation?: 0 | 90 | 180 | 270
  gapAbove?: FtIn  // annotation: gap above chimney (not to scale)
  gapBelow?: FtIn  // annotation: gap below chimney (not to scale)
  action?: 'retain' | 'demolish'   // what happens to this existing chimney (feeds the demolition plan)
  photoUrl?: string     // legacy single photo — read via photoList()
  photoUrls?: string[]  // on-site photos of the chimney
}

/** A chimney's two end gaps: above/below while it runs front-to-back, left/right once turned sideways. */
export function chimneyGapNames(rotation?: number): [string, string] {
  return rotation === 90 || rotation === 270 ? ['Gap left', 'Gap right'] : ['Gap above', 'Gap below']
}

export interface VestibuleData {
  side?: 'left' | 'right'  // which front corner (default 'left')
  width: FtIn    // along the front wall
  depth: FtIn    // how far it extends inward
}

export type StaircaseType = 'straight' | 'l-shaped' | 'u-shaped'

export interface StaircaseData {
  id: string
  type: StaircaseType
  xPct: number              // center x as fraction (0–1)
  yPct: number              // center y as fraction (0–1)
  rotation: 0 | 90 | 180 | 270
  width: FtIn
  length: FtIn              // L-shape: length of the first (vertical) leg
  length2?: FtIn            // L-shape only: length of the second (horizontal) leg
  flipped?: boolean         // mirror the shape horizontally
  gapAbove?: FtIn
  gapBelow?: FtIn
  photoUrl?: string         // legacy single photo — read via photoList()
  photoUrls?: string[]      // on-site photos of the staircase
}

/** An interior partition wall — an axis-aligned segment of a measured length,
 *  positioned by its centre and dragged into place. */
export interface PartitionData {
  id: string
  orientation: 'h' | 'v'   // horizontal or vertical run
  length: FtIn             // measured length (drawn to scale)
  xPct: number             // centre x as a fraction of plan width
  yPct: number             // centre y as a fraction of plan height
  fullSpan?: boolean       // runs wall-to-wall — re-fits its length when moved
}

export interface FloorInteriorFeatures {
  chimneys: ChimneyData[]
  vestibule?: VestibuleData
  staircase?: StaircaseData   // legacy (v4 data) — read-only; new data uses staircases[]
  staircases?: StaircaseData[]
  partitions?: PartitionData[]
  noStaircases?: boolean      // user explicitly confirmed no staircase on this floor
  noChimneys?: boolean        // user explicitly confirmed no chimneys on this floor
  noPartitions?: boolean      // user explicitly confirmed no interior partitions on this floor
}

export function emptyInteriorFeatures(): FloorInteriorFeatures {
  return { chimneys: [], staircases: [] }
}

/** Normalised list — merges legacy single staircase with new array. */
export function getStaircases(f: FloorInteriorFeatures): StaircaseData[] {
  const arr = f.staircases ?? []
  if (f.staircase && !arr.find(s => s.id === (f.staircase as StaircaseData).id)) {
    const legacy = f.staircase as StaircaseData
    return [{ ...legacy, id: legacy.id ?? 'legacy' }, ...arr]
  }
  return arr
}

// ── FloorData (passed to drawing components) ──────────────────────

export interface FloorData {
  layout: Layout
  mirrored: boolean
  outline: OutlineDimensions
  frontOpeningSide: OpeningSide
  rearOpeningConfig: string
  openings: Opening[]
  interiorFeatures: FloorInteriorFeatures
  /** Annotated wall-segment gaps (window-to-window, window-to-corner) keyed
   *  by a stable segment id — see OpeningGapPlan. Not to scale. */
  gapAnnotations?: Record<string, FtIn>
  /** A faint "roof" region drawn ABOVE this floor's rear wall (negative y) — the
   *  bump-out that stops at the floor below. An explicit polygon so the solid
   *  floor stays a clean rectangle and the roof reads as a separate box behind
   *  it. `minY` (negative) is how far above the rear wall it reaches, so the
   *  view can include it. */
  ghost?: { path: string; labelX: number; labelY: number; minY: number }
}

// ── Step notes ────────────────────────────────────────────────────

export interface StepNote {
  note: string
  photoUrl?: string      // legacy single photo — read via photoList()
  photoUrls?: string[]   // multiple on-site photos
}

/** Normalizes the "one or many photos" fields on any feature/step that carries
 *  photos. Reads the new photoUrls array, falling back to the legacy single
 *  photoUrl so older saved surveys keep their photo. */
export function photoList(o: { photoUrls?: string[]; photoUrl?: string } | undefined | null): string[] {
  if (!o) return []
  if (o.photoUrls && o.photoUrls.length) return o.photoUrls
  return o.photoUrl ? [o.photoUrl] : []
}

// ── Survey ────────────────────────────────────────────────────────

/** Transom windows over doors — captured as flags (drawn in elevation only,
 *  so they live in the schedule/notes, not the top-down plan). */
export interface TransomFlags {
  frontDoor?: boolean
  vestibuleDoor?: boolean
  rearDoor?: boolean
}

export type TransomKey = 'frontDoor' | 'vestibuleDoor' | 'rearDoor'
/** Measured size of a transom window (when one is present). */
export type TransomDims = Partial<Record<TransomKey, OpeningDim>>
export function defaultTransomDim(): OpeningDim {
  return { width: { ft: 3, in: 0 }, height: { ft: 1, in: 0 } }
}

/**
 * How a floor's height was measured — asked before the height is entered.
 * 'no-flooring' (key kept for saved surveys) is shown as "Not applicable":
 * no floor-to-floor or floor-to-ceiling height can be measured, and the
 * surveyor types what will be done / what to reference instead (heightNotes).
 */
export type HeightMode = 'floor-to-floor' | 'floor-to-ceiling' | 'no-flooring'
export const HEIGHT_MODE_LABEL: Record<HeightMode, string> = {
  'floor-to-floor':   'Floor to floor',
  'floor-to-ceiling': 'Floor to ceiling',
  'no-flooring':      'Not applicable',
}

/** Basement type: English (full-height, street-facing) or a standard basement. */
export type BasementType = 'english' | 'standard'

/** Upper-floor footprint choice for the 3rd floor. */
export type ThirdFloorFootprint = 'same' | 'flat'

export interface Survey {
  id: string
  address: string
  surveyorName?: string           // who is doing the survey (asked first; no login)
  createdAt: string
  updatedAt: string
  layout: Layout
  mirrored: boolean
  outline: OutlineDimensions
  frontOpeningSide: OpeningSide
  rearOpeningConfig: string
  frontDoorSet?: boolean          // the front door step has been reached — only then are front openings generated
  rearDoorSet?: boolean           // the rear door step has been reached — only then are rear openings generated
  rearWallStable?: boolean        // rear wall step: true = structurally stable as is, false = needs rebuild (unset = unanswered)
  rebuildWalls?: WallSide[]       // when rearWallStable === false: the walls tapped as "to be rebuilt"
  upperWindowDims?: Partial<Record<'f2' | 'f3', UpperWindowDims>>  // 2nd/3rd floor window sizes when they differ from the 1st
  transoms?: TransomFlags         // transom windows over the front/vestibule/rear doors
  transomDims?: TransomDims       // measured sizes of those transoms
  basementType?: BasementType     // when hasBasement: English vs standard
  thirdFloorFootprint?: ThirdFloorFootprint  // 3rd floor: same L/P footprint as 2nd, or a flat rectangle
  thirdFloorRoofDeck?: boolean    // (flat 3rd floor only) a rooftop deck over the rear
  sideOpenings?: boolean          // the rear bump-out keeps its side openings
  sideWindow?: SideWindowDim      // (legacy) the two auto-placed side windows' size + corner gap
  // Side openings tapped onto the bump-out's side walls, in order along each
  // wall. Once set (even empty) these replace the legacy two auto windows.
  sideOpeningItems?: SideOpeningItem[]
  // 2nd / 3rd floor side openings — asked on each floor, never carried up from
  // the 1st (the 1st floor uses sideOpenings / sideOpeningItems above).
  floorSideOpenings?: Partial<Record<FloorKey, boolean>>
  floorSideOpeningItems?: Partial<Record<FloorKey, SideOpeningItem[]>>
  basementRearWindows?: boolean       // two rear windows on the basement (aligned to F1)
  basementFrontDoor?: FtIn            // front door (its width); replaces the middle front window
  basementFrontDoorHeight?: FtIn      // front door height (English basement)
  basementRearDoor?: BasementRearDoor // back door, left or right
  basementWindow?: BasementWindowDim  // basement FRONT window size
  basementRearWindow?: BasementWindowDim  // basement rear window size (when it has rear windows)
  // Basement window widths follow the 1st floor's front / rear windows unless typed.
  basementCustomWidth?: { front?: boolean; rear?: boolean }
  floorCount: 2 | 3
  hasBasement: boolean
  openings: Record<FloorKey, Opening[]>
  openingDims?: OpeningDims
  interiorFeatures: Record<FloorKey, FloorInteriorFeatures>
  notes?: string
  completedAt?: string            // set when "Finish Survey" is pressed
  floorLocked?: Partial<Record<FloorKey, boolean>>   // a floor marked "finished" — read-only until Edit
  stepNotes?: Record<string, StepNote>
  ceilingHeights?: Partial<Record<FloorKey, FtIn>>   // each floor's measured height (see heightModes for what it spans)
  heightModes?: Partial<Record<FloorKey, HeightMode>> // unset on older surveys = floor to floor
  heightNotes?: Partial<Record<FloorKey, string>>     // "Not applicable" height: what will be done / the reference used
  floorPhotos?: Partial<Record<FloorKey, string[]>>  // general photos of each floor, taken before finishing it
  exteriorPhotos?: { facade?: string; rear?: string; side?: string }  // legacy single photos — read via wallPhotoList()
  wallPhotos?: { front?: string[]; rear?: string[] }   // Front / Rear Wall screen photos (up to 5 each)
  attachments?: string[]          // optional extra photos/attachments added on the final step
  finalComments?: string          // free-text further comments on the final step
  chapAnswers?: Record<string, string>  // CHAP Site Verification answers (see lib/chap.ts for keys)
  gapAnnotations?: Partial<Record<FloorKey, Record<string, FtIn>>>
}

/** A wall screen's photos, falling back to the old single facade/rear photo. */
export function wallPhotoList(survey: Survey, wall: 'front' | 'rear'): string[] {
  const list = survey.wallPhotos?.[wall]
  if (list) return list
  const legacy = survey.exteriorPhotos?.[wall === 'front' ? 'facade' : 'rear']
  return legacy ? [legacy] : []
}

export const SURVEY_VERSION = 4

export function createSurvey(address: string = ''): Survey {
  return {
    id: uid(),
    address,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    layout: 'flatback',
    mirrored: false,
    outline: emptyOutline(),
    frontOpeningSide: 'left',
    rearOpeningConfig: 'left',
    floorCount: 3,
    hasBasement: false,
    openings: { basement: [], f1: [], f2: [], f3: [] },
    openingDims: defaultOpeningDims(),
    interiorFeatures: {
      basement: emptyInteriorFeatures(),
      f1: emptyInteriorFeatures(),
      f2: emptyInteriorFeatures(),
      f3: emptyInteriorFeatures(),
    },
  }
}

export function floorKeysFor(survey: Survey): FloorKey[] {
  // Order: 1st floor, then basement (it mirrors F1), then upper floors.
  const keys: FloorKey[] = ['f1']
  if (survey.hasBasement) keys.push('basement')
  keys.push('f2')
  if (survey.floorCount === 3) keys.push('f3')
  return keys
}

/**
 * How deep the rear bump-out reaches from the rear wall — i.e. where the
 * full-width front block begins. L-wall: the notch depth (Length 2). P-wall:
 * the wing + neck down to where the full width resumes.
 */
function bumpoutDepthIn(survey: Survey): number {
  const L = ftInToInches(survey.outline.length) || 440
  if (survey.layout === 'p-wall') return L - pWallFrontBlockDepth(survey.outline)
  if (survey.layout === 'l-wall') return ftInToInches(survey.outline.length2) || L * 0.3
  return 0
}

/**
 * 3rd-floor "flat" footprint (bump-out ends at the 2nd floor): a full-width
 * rectangle only as deep as the FRONT BLOCK — the building length up to the
 * edge where the ell/bump-out begins (Length − bump-out depth, e.g. 42' −
 * 17' 10" = 24' 2"). The bump-out behind it is roof at this level (see
 * flatRoofGhost).
 */
export function thirdFloorFlatOutline(survey: Survey): OutlineDimensions {
  const L = ftInToInches(survey.outline.length)
  const depth = L > 0 ? Math.max(L - bumpoutDepthIn(survey), 1) : 0
  return { ...emptyOutline(), width: survey.outline.width, length: depth > 0 ? inchesToFtIn(Math.round(depth)) : survey.outline.length }
}

/**
 * The roof drawn ABOVE a flat 3rd floor's rear wall — the exact bump-out
 * shape that stopped at the 2nd floor, attached behind the front block. In the
 * flat floor's own coords (y=0 is its rear wall; the roof sits at negative y).
 */
export function flatRoofGhost(survey: Survey): FloorData['ghost'] {
  const region = rearBumpoutRegion(survey.layout, survey.mirrored, survey.outline)
  if (!region) return undefined
  const cut = bumpoutDepthIn(survey)
  const pts = region.map(p => ({ x: p.x, y: p.y - cut }))
  const minY = Math.min(...pts.map(p => p.y))
  // Label in the rearmost part (the P-wall wing), centred under the rear edge.
  const rearXs = pts.filter(p => Math.abs(p.y - minY) < 0.5).map(p => p.x)
  return { path: pointsToPath(pts), labelX: (Math.min(...rearXs) + Math.max(...rearXs)) / 2, labelY: minY * 0.72, minY }
}

/** True when the 3rd floor is configured as a flat (rectangular) footprint. */
export function isFlatThirdFloor(survey: Survey, key: FloorKey): boolean {
  return key === 'f3' && survey.thirdFloorFootprint === 'flat'
}

/** This floor's side-openings answer (undefined = not asked yet). */
export function sideOpeningsAnswer(survey: Survey, key: FloorKey): boolean | undefined {
  return key === 'f1' ? survey.sideOpenings : survey.floorSideOpenings?.[key]
}

/** The side openings placed on this floor. */
export function sideItemsFor(survey: Survey, key: FloorKey): SideOpeningItem[] {
  return (key === 'f1' ? survey.sideOpeningItems : survey.floorSideOpeningItems?.[key]) ?? []
}

export function floorData(survey: Survey, key: FloorKey): FloorData {
  // Floors share the building footprint (incl. the rear bump-out) so the
  // openings line up in elevation — except a 3rd floor set to a flat footprint,
  // which is drawn as a plain rectangle over the front block.
  const flat = isFlatThirdFloor(survey, key)
  const outline = flat ? thirdFloorFlatOutline(survey) : survey.outline
  // Flat 3rd floor: the solid floor is a clean full-width front-block rectangle;
  // the bump-out that stopped below is a roof box drawn behind its rear wall.
  const ghost = flat ? flatRoofGhost(survey) : undefined
  return {
    layout: flat ? 'flatback' : survey.layout,
    mirrored: flat ? false : survey.mirrored,
    outline,
    frontOpeningSide: survey.frontOpeningSide,
    rearOpeningConfig: survey.rearOpeningConfig,
    openings: survey.openings[key] ?? [],
    interiorFeatures: survey.interiorFeatures?.[key] ?? emptyInteriorFeatures(),
    gapAnnotations: survey.gapAnnotations?.[key] ?? {},
    ghost,
  }
}
