import type { Opening, OpeningSide, OpeningDims, Survey, VestibuleData, FloorData, FloorKey, SideWindowDim, WallSide } from '@/types/survey'
import { ftInToInches, inchesToFtIn, defaultOpeningDims, defaultSideWindow, defaultBasementWindow, floorKeysFor } from '@/types/survey'
import { getShapePoints } from '@/lib/geometry'
import { buildWalls, type WallSeg } from '@/lib/planUtils'

// Single source of truth for the standard front/rear opening presets so the
// store action and the step-4/5 preview thumbnails always draw the same thing.

const toFI = inchesToFtIn
const mkId = () => crypto.randomUUID()

export const DEFAULT_VEST_W = 48   // vestibule width along the front wall (in) — wide enough that the entry door clears the side wall
export const DEFAULT_VEST_D = 48   // vestibule depth inward (in)

const GAP = 12
const WIN_SILL = 36                // window sill height off the floor (in)

/** Plan interior width in inches (min 11ft so presets never collapse). */
export function planWidthIn(survey: Survey): number {
  return Math.max(ftInToInches(survey.outline.width), 132)
}

/** Vestibule width in inches as currently stored on F1 (falls back to the default). */
export function vestWidthIn(survey: Survey): number {
  const v = survey.interiorFeatures?.f1?.vestibule
  return v ? ftInToInches(v.width) : DEFAULT_VEST_W
}

function dimsOf(survey: Survey): OpeningDims {
  return survey.openingDims ?? defaultOpeningDims()
}
export { dimsOf as openingDimsOf }

/**
 * Front wall preset: an entry door centred inside the vestibule (swinging
 * inward) plus two windows spread evenly across the rest of the wall.
 * Doors only on F1.
 */
/**
 * Front entry door width (inches), clamped to the vestibule's footprint.
 * Single source of truth — also used to size the vestibule's interior door
 * symbol so both doors read as the exact same size.
 */
export function frontDoorWidthIn(dims: OpeningDims, vestW: number): number {
  return Math.min(ftInToInches(dims.frontDoor.width), vestW - 12)
}

export function frontOpenings(W: number, side: OpeningSide, includeDoor: boolean, dims: OpeningDims, vestW = DEFAULT_VEST_W): Opening[] {
  const winW  = ftInToInches(dims.frontWindow.width)
  const doorH = ftInToInches(dims.frontDoor.height)
  const winH  = ftInToInches(dims.frontWindow.height)
  // Keep at least a 6in wall stub on each side so the door never jams the corner.
  const doorW = frontDoorWidthIn(dims, vestW)

  // Door centred in the vestibule so it keeps a clean stub of wall in the corner.
  const doorOff = side === 'left'
    ? (vestW - doorW) / 2
    : W - vestW + (vestW - doorW) / 2

  // Two windows spread evenly across the front wall NOT taken by the vestibule.
  const regionStart = side === 'left' ? vestW : 0
  const regionEnd   = side === 'left' ? W : W - vestW
  const span = regionEnd - regionStart
  // Clamp the window width so two windows + three even gaps always fit the
  // available span — keeps them from clustering or overflowing a narrow wall.
  const winWEff = Math.max(18, Math.min(winW, (span - 3 * GAP) / 2))
  const winGap = (span - 2 * winWEff) / 3
  const win1Off = regionStart + winGap
  const win2Off = regionStart + 2 * winGap + winWEff

  const mkWin = (off: number): Opening => ({
    id: mkId(), wall: 'front', type: 'window',
    offsetFromEdge: toFI(off), width: toFI(winWEff),
    sillHeight: toFI(WIN_SILL), headerHeight: toFI(WIN_SILL + winH),
  })
  const win1 = mkWin(win1Off), win2 = mkWin(win2Off)

  if (!includeDoor) return [win1, win2]

  const door: Opening = {
    id: mkId(), wall: 'front', type: 'door',
    offsetFromEdge: toFI(doorOff), width: toFI(doorW),
    sillHeight: toFI(0), headerHeight: toFI(doorH),
    hingeRight: side === 'right', swingOut: false,
  }
  return [door, win1, win2]
}

/** Default vestibule on the door corner; keeps user-set dimensions if present. */
export function frontVestibule(side: OpeningSide, prev?: VestibuleData): VestibuleData {
  return {
    side,
    width: prev?.width ?? toFI(DEFAULT_VEST_W),
    depth: prev?.depth ?? toFI(DEFAULT_VEST_D),
  }
}

/** A basement door opening (sill 0, 6'8" header). */
function bDoorOpening(wall: WallSide, offIn: number, widthIn: number, hingeRight: boolean): Opening {
  return {
    id: mkId(), wall, type: 'door',
    offsetFromEdge: toFI(offIn), width: toFI(widthIn),
    sillHeight: toFI(0), headerHeight: toFI(80),
    hingeRight, swingOut: false,
  }
}

/**
 * Basement openings:
 *  · Front — two windows aligned to F1; if there's a front door it replaces the
 *    left/middle window (door swings left), leaving one window on the right.
 *  · Rear — optional two aligned windows; an optional back door (left/right),
 *    placed clear of those windows and clear of the corners.
 * Window size comes from the basement window dims.
 */
function basementOpenings(
  survey: Survey, _dims: OpeningDims, W: number, bFront: Opening[], bRear: Opening[],
): Opening[] {
  const bw = survey.basementWindow ?? defaultBasementWindow()
  const winW = ftInToInches(bw.width), winH = ftInToInches(bw.height)
  const walls = buildWalls(getShapePoints(survey.layout, survey.mirrored, survey.outline))
  const rearLen = walls.find(w => w.side === 'rear')?.len ?? W
  const centerOf = (o: Opening) => ftInToInches(o.offsetFromEdge) + ftInToInches(o.width) / 2
  const mkWin = (wall: WallSide, center: number, w: number): Opening => ({
    id: mkId(), wall, type: 'window',
    offsetFromEdge: toFI(Math.max(0, center - w / 2)), width: toFI(w),
    sillHeight: toFI(WIN_SILL), headerHeight: toFI(WIN_SILL + winH),
  })

  const out: Opening[] = []

  // FRONT — an English basement always has a front door (+ one window on the
  // right); a Standard basement has two windows. Door width is configurable.
  const frontDoorW = survey.basementType === 'english'
    ? ftInToInches(survey.basementFrontDoor ?? { ft: 3, in: 0 })
    : survey.basementFrontDoor ? ftInToInches(survey.basementFrontDoor) : 0
  const frontCenters = bFront.map(centerOf).sort((a, b) => a - b)
  if (frontDoorW > 0) {
    const leftCenter  = frontCenters[0] ?? W * 0.35
    const rightCenter = frontCenters[frontCenters.length - 1] ?? W * 0.7
    out.push(bDoorOpening('front', Math.max(0, leftCenter - frontDoorW / 2), frontDoorW, false))  // door (left), swings to the right
    out.push(mkWin('front', rightCenter, winW))                                   // one window on the right
  } else {
    for (const c of frontCenters) out.push(mkWin('front', c, winW))              // two windows aligned
  }

  // REAR — windows aligned to F1 (incl. the indent/step-wall window); a back
  // door replaces the rear-wall window on its side, or sits clear of the corner.
  const rearWallWins = bRear.filter(o => o.wall === 'rear')
  const indentWins   = bRear.filter(o => o.wall !== 'rear')   // step-wall (indent) windows
  const rearCenters = rearWallWins.map(centerOf).sort((a, b) => a - b)
  const rd = survey.basementRearDoor
  if (rd) {
    const dW = ftInToInches(rd.width)
    if (rearCenters.length >= 2) {
      const leftC = rearCenters[0], rightC = rearCenters[rearCenters.length - 1]
      if (rd.side === 'left') {
        out.push(bDoorOpening('rear', Math.max(6, leftC - dW / 2), dW, false))   // back-left
        out.push(mkWin('rear', rightC, winW))                                    // window stays right
      } else {
        out.push(bDoorOpening('rear', Math.min(rearLen - dW - 6, rightC - dW / 2), dW, true))  // back-right swings the other way
        out.push(mkWin('rear', leftC, winW))                                     // window stays left
      }
    } else {
      const off = rd.side === 'left' ? 6 : Math.max(0, rearLen - dW - 6)         // corner margin, no overlap
      out.push(bDoorOpening('rear', off, dW, rd.side === 'right'))
    }
  } else {
    for (const c of rearCenters) out.push(mkWin('rear', c, winW))
  }
  // The indent (step) wall mirrors F1's indent window when rear windows are kept.
  for (const iw of indentWins) out.push(mkWin(iw.wall, centerOf(iw), winW))
  return out
}

/**
 * Convert door openings to windows at the same position. Upper floors and the
 * basement get a window wherever the first floor has a door, so openings line
 * up vertically in elevation. Fresh ids so floors never share identities.
 */
function toWindows(openings: Opening[]): Opening[] {
  return openings.map(o => o.type === 'door'
    ? { ...o, id: mkId(), type: 'window' as const, sillHeight: toFI(WIN_SILL) }
    : { ...o, id: mkId() })
}

/**
 * Re-space a wall's windows so the bare-wall gaps between them (and out to each
 * corner) are equal. Upper floors use this so the row of windows reads as evenly
 * spaced instead of inheriting the ground floor's door position near a corner.
 */
function evenSpaced(windows: Opening[], wallLen: number): Opening[] {
  const n = windows.length
  if (!n) return windows
  const sorted = [...windows].sort((a, b) => ftInToInches(a.offsetFromEdge) - ftInToInches(b.offsetFromEdge))
  const widths = sorted.map(o => Math.min(ftInToInches(o.width), wallLen))
  const gap = (wallLen - widths.reduce((a, b) => a + b, 0)) / (n + 1)
  if (gap <= 0) return sorted   // too tight to redistribute — leave as drawn
  let pos = gap
  return sorted.map((o, i) => {
    const placed = { ...o, offsetFromEdge: toFI(pos) }
    pos += widths[i] + gap
    return placed
  })
}

/** N evenly-spaced windows across a wall of the given length (used for the flat
 *  3rd-floor footprint, whose rear wall has no carried-up openings to mirror). */
function evenWindows(wall: WallSide, count: number, widthIn: number, heightIn: number, wallLen: number): Opening[] {
  const w = Math.max(18, Math.min(widthIn, (wallLen - (count + 1) * GAP) / count))
  const gap = (wallLen - count * w) / (count + 1)
  const out: Opening[] = []
  for (let i = 0; i < count; i++) {
    out.push({
      id: mkId(), wall, type: 'window',
      offsetFromEdge: toFI(gap * (i + 1) + w * i), width: toFI(w),
      sillHeight: toFI(WIN_SILL), headerHeight: toFI(WIN_SILL + heightIn),
    })
  }
  return out
}

/**
 * Upper-floor windows (F2/F3): the F1 openings carried up as windows, but with
 * the front and rear walls re-spaced to equal gaps (the side/step-wall windows
 * keep their configured spacing). `includeSide` carries the bump-out side
 * windows up to the 2nd floor only.
 */
function upperFloorOpenings(
  f1Front: Opening[], f1Rear: Opening[], f1Side: Opening[], walls: WallSeg[], includeSide: boolean,
): Opening[] {
  const frontLen = walls.find(w => w.side === 'front')?.len
  const rearLen  = walls.filter(w => w.side === 'rear').sort((a, b) => b.len - a.len)[0]?.len

  const front = frontLen ? evenSpaced(toWindows(f1Front), frontLen) : toWindows(f1Front)
  const rearWins = toWindows(f1Rear)
  const rearMain = rearWins.filter(o => o.wall === 'rear')
  const rearStep = rearWins.filter(o => o.wall !== 'rear')   // indent (step-wall) window — leave it
  const rear = rearLen ? [...evenSpaced(rearMain, rearLen), ...rearStep] : rearWins

  return includeSide ? [...front, ...rear, ...toWindows(f1Side)] : [...front, ...rear]
}

/**
 * Openings for every floor, derived so they align in elevation:
 *  · F1        — doors + windows as drawn.
 *  · F2 / F3   — every F1 opening as a window, but the front/rear walls re-spaced
 *               to equal gaps (no door, so the row reads evenly distributed).
 *  · Basement  — only the front openings, as windows.
 */
export function buildAllFloorOpenings(survey: Survey, dims: OpeningDims): Record<FloorKey, Opening[]> {
  const W = planWidthIn(survey)
  const vestW = vestWidthIn(survey)
  const frontSide = survey.frontOpeningSide
  const rearSide = (survey.rearOpeningConfig as OpeningSide) ?? 'left'
  const geom = { layout: survey.layout, mirrored: survey.mirrored, outline: survey.outline }
  const walls = buildWalls(getShapePoints(survey.layout, survey.mirrored, survey.outline))
  // Rear openings are only generated once the rear-door step has been reached, so
  // the front-door step never shows openings on the back wall. Older surveys that
  // already have rear openings on F1 keep them.
  const rearSet = survey.rearDoorSet ?? (survey.openings?.f1 ?? []).some(o => o.wall === 'rear')
  const f1Front = frontOpenings(W, frontSide, true, dims, vestW)
  const f1Rear  = rearSet ? rearOpenings(geom, rearSide, true, dims) : []
  const f1Side  = survey.sideOpenings ? sideOpeningWindows(geom, survey.sideWindow ?? defaultSideWindow()) : []
  // Basement only mirrors the two front windows (never the front door position);
  // optionally two rear windows aligned to the F1 rear openings.
  const bFront  = f1Front.filter(o => o.type === 'window')
  // Rear windows mirror F1's rear-wall windows AND the indent (step-wall) window.
  const bRear   = survey.basementRearWindows ? f1Rear.filter(o => o.type === 'window') : []
  const basementOps = basementOpenings(survey, dims, W, bFront, bRear)

  const result: Record<FloorKey, Opening[]> = { basement: [], f1: [], f2: [], f3: [] }
  for (const key of floorKeysFor(survey)) {
    if (key === 'f1')            result[key] = [...f1Front, ...f1Rear, ...f1Side]
    else if (key === 'basement') result[key] = basementOps
    // Side openings sit on the rear bump-out (a 2-storey ell) — carry them to
    // the 2nd floor only, not the 3rd.
    else if (key === 'f2')       result[key] = upperFloorOpenings(f1Front, f1Rear, f1Side, walls, true)
    else if (survey.thirdFloorFootprint === 'flat')
      // Flat 3rd floor: a plain rectangle (full width). Front windows carry up;
      // the rear is a fresh pair of evenly-spaced windows (no ell to mirror).
      result[key] = [
        ...evenSpaced(toWindows(f1Front), W),
        ...evenWindows('rear', 2, ftInToInches(dims.rearWindow.width), ftInToInches(dims.rearWindow.height), W),
      ]
    else                         result[key] = upperFloorOpenings(f1Front, f1Rear, f1Side, walls, false)
  }
  return result
}

/**
 * Side wall of the rear bump-out — the vertical step wall that touches the rear
 * (the outer side of the rear wing on a p-/l-wall plan). Two evenly-spaced
 * windows live here when the survey keeps its side openings.
 */
function bumpoutSideWall(walls: WallSeg[]): WallSeg | undefined {
  return walls
    .filter(w => w.side.startsWith('step') && Math.abs(w.ux) < 0.05)   // vertical step wall
    .filter(w => Math.min(w.y1, w.y2) < 1)                             // touches the rear
    .sort((a, b) => b.len - a.len)[0]
}

/** The wall id (side) carrying the rear bump-out's side windows, if any. */
export function sideOpeningWallSide(fd: Pick<FloorData, 'layout' | 'mirrored' | 'outline'>): string | undefined {
  return bumpoutSideWall(buildWalls(getShapePoints(fd.layout, fd.mirrored, fd.outline)))?.side
}

export function sideOpeningWindows(fd: Pick<FloorData, 'layout' | 'mirrored' | 'outline'>, cfg: SideWindowDim): Opening[] {
  const shape = getShapePoints(fd.layout, fd.mirrored, fd.outline)
  const wall = bumpoutSideWall(buildWalls(shape))
  if (!wall) return []
  const L = wall.len
  const winH = ftInToInches(cfg.height)
  // Window width clamped so two always fit; if a corner gap is given, anchor the
  // windows that far from each end, otherwise spread them evenly.
  const w = Math.max(12, Math.min(ftInToInches(cfg.width), (L - 3 * GAP) / 2))
  if (w < 12 || L < 2 * w) return []
  const gap = ftInToInches(cfg.gap)
  let off1: number, off2: number
  if (gap > 0 && 2 * gap + 2 * w <= L) { off1 = gap; off2 = L - gap - w }
  else { const g = (L - 2 * w) / 3; off1 = g; off2 = 2 * g + w }
  const mk = (off: number): Opening => ({
    id: mkId(), wall: wall.side, type: 'window',
    offsetFromEdge: toFI(off), width: toFI(w),
    sillHeight: toFI(WIN_SILL), headerHeight: toFI(WIN_SILL + winH),
  })
  return [mk(off1), mk(off2)]
}

/** The horizontal indent (step) wall in the rear half of a p-/l-wall plan, if any. */
function rearIndentWall(walls: WallSeg[], H: number): WallSeg | undefined {
  return walls
    .filter(w => w.side.startsWith('step') && Math.abs(w.uy) < 0.05)   // horizontal step
    .filter(w => (w.y1 + w.y2) / 2 < H * 0.6)                           // toward the rear
    .sort((a, b) => b.len - a.len)[0]
}

/**
 * Rear wall preset: a door on the chosen side with one window beside it, plus —
 * for p-/l-wall plans — a window on the indented (step) wall. No vestibule.
 * Doors only on F1.
 */
export function rearOpenings(fd: Pick<FloorData, 'layout' | 'mirrored' | 'outline'>, side: OpeningSide, includeDoor: boolean, dims: OpeningDims): Opening[] {
  const shape = getShapePoints(fd.layout, fd.mirrored, fd.outline)
  const walls = buildWalls(shape)
  const rearWall = walls.filter(w => w.side === 'rear').sort((a, b) => b.len - a.len)[0]
  if (!rearWall) return []

  const doorW = ftInToInches(dims.rearDoor.width)
  const winW  = ftInToInches(dims.rearWindow.width)
  const winH  = ftInToInches(dims.rearWindow.height)
  const doorH = ftInToInches(dims.rearDoor.height)
  const L = rearWall.len
  const margin = 8

  const out: Opening[] = []

  // Window on the rear wall, opposite the door.
  const ww = Math.min(winW, Math.max(L * 0.3, 24))
  const dw = Math.min(doorW, L - ww - margin * 2)

  // Centre the window in the leftover wall space beside the door (not flush to the far edge).
  let doorOff: number, winOff: number
  if (side === 'left') {
    doorOff = margin
    const remainStart = doorOff + dw + GAP
    const remainEnd = L - margin
    winOff = remainStart + (remainEnd - remainStart - ww) / 2
  } else {
    doorOff = L - margin - dw
    const remainStart = margin
    const remainEnd = doorOff - GAP
    winOff = remainStart + (remainEnd - remainStart - ww) / 2
  }

  out.push({
    id: mkId(), wall: 'rear', type: 'window',
    offsetFromEdge: toFI(winOff), width: toFI(ww),
    sillHeight: toFI(WIN_SILL), headerHeight: toFI(WIN_SILL + winH),
  })

  if (includeDoor) {
    out.push({
      id: mkId(), wall: 'rear', type: 'door',
      offsetFromEdge: toFI(doorOff), width: toFI(dw),
      sillHeight: toFI(0), headerHeight: toFI(doorH),
      hingeRight: side === 'right', swingOut: false,
    })
  }

  // Window centred on the indented step wall (p-/l-wall only).
  const indent = rearIndentWall(walls, shape.height)
  if (indent) {
    const iw = Math.min(winW, indent.len * 0.6)
    if (iw >= 18) {
      out.push({
        id: mkId(), wall: indent.side, type: 'window',
        offsetFromEdge: toFI((indent.len - iw) / 2), width: toFI(iw),
        sillHeight: toFI(WIN_SILL), headerHeight: toFI(WIN_SILL + winH),
      })
    }
  }

  return out
}
